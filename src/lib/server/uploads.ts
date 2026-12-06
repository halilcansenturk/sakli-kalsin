import "server-only";
import { randomUUID } from "node:crypto";
import type { MediaRef } from "@/lib/validation/memory";
import { accepting, type Ctx } from "./context";
import type { Queryable } from "./db";
import { hmac, looksLikeToken, randomToken } from "./crypto";
import { AppError } from "./errors";
import { assertNotPaused } from "./settings";
import { AUDIO_MIMES, MEDIA_LIMITS, MediaError, PHOTO_INPUT_MIMES, processAudio, processPhoto } from "./media";
import { isValidSlug } from "./slug";
import { isInProcessStorage, type UploadTarget } from "./storage";

/**
 * Yükleme akışı (Vercel istek gövdesi sınırına takılmadan):
 * 1) POST /api/uploads → kısa ömürlü, tek kullanımlık, tek nesneye yetkili yükleme hedefi.
 * 2) Tarayıcı dosyayı doğrudan özel staging alanına yükler.
 * 3) Hatıra gönderimi/düzenlemesi yükleme kimliği + token'ı referans verir; sunucu dosyayı
 *    okur, doğrular, (fotoğrafta) yeniden encode eder ve kalıcı özel yola yazar.
 * 4) Transaction içinde yetki "kullanıldı" olur ve medya kaydı hatıraya bağlanır.
 *    Staging ve eski dosyalar silme kuyruğuna girer; başarısız silmeler yeniden denenir.
 */

export type MediaKind = "audio" | "photo";
const INTENT_MINUTES = 30;
const MAX_PENDING_PER_BOX_HOUR = 60;

export type UploadIntent = { uploadId: string; uploadToken: string; maxBytes: number; upload: UploadTarget };

const baseMime = (m: unknown) => (typeof m === "string" ? m.split(";")[0].trim().toLowerCase() : "");
const DECLARED: Record<MediaKind, readonly string[]> = {
  // Tarayıcılar kayıt türünü farklı bildirir; asıl karar sunucudaki imza kontrolündedir.
  audio: [...AUDIO_MIMES, "audio/x-m4a", "audio/aac", "video/webm", "video/mp4"],
  photo: PHOTO_INPUT_MIMES,
};

const tokenHash = (ctx: Ctx, token: string) => hmac(ctx.secrets.sessionSecret, `upload:${token}`);

export async function createUploadIntent(
  ctx: Ctx,
  body: { slug?: unknown; kind?: unknown; size?: unknown; mime?: unknown },
): Promise<UploadIntent> {
  const { slug, kind, size } = body;
  const mime = baseMime(body.mime);
  if (!isValidSlug(slug)) throw new AppError("not_found");
  if (kind !== "audio" && kind !== "photo") throw new AppError("invalid_input", { kind: "invalid" });
  const maxBytes = MEDIA_LIMITS[kind].maxBytes;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1) throw new AppError("invalid_input", { [kind]: "mediaMissing" });
  if (size > maxBytes) throw new AppError("invalid_input", { [kind]: "mediaTooLarge" });
  if (!DECLARED[kind].includes(mime)) {
    throw new AppError("invalid_input", { [kind]: /hei[cf]/.test(mime) ? "photoHeic" : "mediaType" });
  }
  if (!accepting(ctx)) throw new AppError("campaign_closed");
  await assertNotPaused(ctx, "uploads_paused");

  const [box] = await ctx.db.query<{ id: string; status: string; accepting_memories: boolean }>(
    "select id, status, accepting_memories from boxes where public_slug = $1",
    [slug],
  );
  if (!box) throw new AppError("not_found");
  if (box.status !== "active" || !box.accepting_memories) throw new AppError("box_closed");

  const [{ n }] = await ctx.db.query<{ n: number }>(
    "select count(*)::int as n from upload_intents where box_id = $1 and created_at > $2",
    [box.id, new Date(ctx.now.getTime() - 3600_000)],
  );
  if (n >= MAX_PENDING_PER_BOX_HOUR) throw new AppError("too_many_requests");

  const id = randomUUID();
  const token = randomToken();
  const objectPath = `staging/${box.id}/${id}`;
  await ctx.db.query(
    `insert into upload_intents (id, box_id, kind, token_hash, object_path, declared_mime, max_bytes, created_at, expires_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [id, box.id, kind, tokenHash(ctx, token), objectPath, mime, maxBytes, ctx.now, new Date(ctx.now.getTime() + INTENT_MINUTES * 60_000)],
  );
  const upload = await ctx.storage.createUploadTarget(objectPath, mime, id, size);
  return { uploadId: id, uploadToken: token, maxBytes, upload };
}

type IntentRow = { id: string; box_id: string; kind: MediaKind; object_path: string; max_bytes: number; status: string; expires_at: Date; token_hash: string };

async function findIntent(ctx: Ctx, id: string, token: string, q: Queryable = ctx.db): Promise<IntentRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !looksLikeToken(token)) return null;
  const [row] = await q.query<IntentRow>("select * from upload_intents where id = $1", [id]);
  if (!row || row.token_hash !== tokenHash(ctx, token)) return null;
  return row;
}

/** Yalnız yerel/bellek depolamada: tarayıcının PUT ettiği dosyayı staging'e yazar. */
export async function receiveLocalUpload(ctx: Ctx, id: string, token: string | null, data: Buffer) {
  if (!isInProcessStorage(ctx.storage)) throw new AppError("not_found");
  const intent = await findIntent(ctx, id, token ?? "");
  if (!intent || intent.status !== "pending" || new Date(intent.expires_at) <= ctx.now) throw new AppError("unauthorized");
  if (!data.length) throw new AppError("invalid_input", { [intent.kind]: "mediaMissing" });
  if (data.length > intent.max_bytes) throw new AppError("payload_too_large");
  await ctx.storage.put(intent.object_path, data, "application/octet-stream");
}

/* ------------------------------------------------------------------ */
/* Kesinleştirme                                                        */
/* ------------------------------------------------------------------ */

export type PreparedMedia = {
  kind: MediaKind;
  intentId: string;
  stagingPath: string;
  assetId: string;
  path: string;
  mime: string;
  size: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
};

/**
 * Transaction DIŞINDA (yavaş iş): yetkiyi doğrula, dosyayı oku, doğrula/encode et,
 * kalıcı özel yola yaz. Yetki burada henüz "kullanıldı" olmaz; bu `commitMedia`'nın işidir.
 */
export async function prepareMedia(ctx: Ctx, boxId: string, kind: MediaKind, ref: MediaRef): Promise<PreparedMedia | null> {
  if (!ref || ref === "keep") return null;
  const intent = await findIntent(ctx, ref.uploadId, ref.uploadToken);
  if (!intent || intent.box_id !== boxId || intent.kind !== kind || intent.status !== "pending" || new Date(intent.expires_at) <= ctx.now) {
    throw new AppError("invalid_input", { [kind]: "mediaInvalid" });
  }
  const raw = await ctx.storage.get(intent.object_path);
  if (!raw) throw new AppError("invalid_input", { [kind]: "mediaMissing" });
  let out: { data: Buffer; mime: string; ext: string; durationMs?: number; width?: number; height?: number };
  try {
    out = kind === "audio" ? await processAudio(raw) : await processPhoto(raw);
  } catch (e) {
    if (e instanceof MediaError) throw new AppError("invalid_input", { [kind]: e.code });
    throw e;
  }
  const assetId = randomUUID();
  const path = `media/${boxId}/${assetId}.${out.ext}`;
  await ctx.storage.put(path, out.data, out.mime);
  return {
    kind,
    intentId: intent.id,
    stagingPath: intent.object_path,
    assetId,
    path,
    mime: out.mime,
    size: out.data.length,
    durationMs: out.durationMs ?? null,
    width: out.width ?? null,
    height: out.height ?? null,
  };
}

/** Transaction İÇİNDE: yetkiyi atomik olarak tüketir, medya kaydını oluşturur. */
export async function commitMedia(ctx: Ctx, q: Queryable, boxId: string, p: PreparedMedia) {
  const used = await q.query(
    "update upload_intents set status = 'used' where id = $1 and box_id = $2 and status = 'pending' and expires_at > $3 returning id",
    [p.intentId, boxId, ctx.now],
  );
  // Aynı yetkiyle iki eşzamanlı gönderim: yalnız biri kazanır.
  if (!used.length) throw new AppError("invalid_input", { [p.kind]: "mediaInvalid" });
  await q.query(
    `insert into media_assets (id, box_id, kind, storage_path, mime_type, size_bytes, duration_ms, width, height, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [p.assetId, boxId, p.kind, p.path, p.mime, p.size, p.durationMs, p.width, p.height, ctx.now],
  );
  await enqueueDeletion(q, [p.stagingPath]);
}

/** Transaction başarısız olduysa önceden yazılan kalıcı dosyaları silme kuyruğuna al. */
export async function abandonPrepared(ctx: Ctx, prepared: (PreparedMedia | null)[]) {
  const paths = prepared.filter((p): p is PreparedMedia => !!p).map((p) => p.path);
  if (!paths.length) return;
  await enqueueDeletion(ctx.db, paths).catch(() => {});
  await flushDeletions(ctx, paths);
}

/** Medya kaydını siler (FK'si önceden kaldırılmış olmalı) ve dosyasını kuyruğa alır. */
export async function dropAssets(q: Queryable, assetIds: (string | null)[]): Promise<string[]> {
  const ids = assetIds.filter((x): x is string => !!x);
  if (!ids.length) return [];
  const rows = await q.query<{ storage_path: string }>(
    "delete from media_assets where id = any($1::uuid[]) returning storage_path",
    [ids],
  );
  const paths = rows.map((r) => r.storage_path);
  await enqueueDeletion(q, paths);
  return paths;
}

export async function enqueueDeletion(q: Queryable, paths: string[]) {
  if (!paths.length) return;
  await q.query(
    "insert into storage_deletions (object_path) select unnest($1::text[]) on conflict (object_path) do nothing",
    [paths],
  );
}

/** Commit sonrası: kuyruktaki belirtilen yolları silmeyi dener; başaranları kuyruktan çıkarır. */
export async function flushDeletions(ctx: Ctx, paths: string[]) {
  if (!paths.length) return;
  try {
    await ctx.storage.remove(paths);
    await ctx.db.query("delete from storage_deletions where object_path = any($1::text[])", [paths]);
  } catch {
    await ctx.db
      .query(
        "update storage_deletions set attempts = attempts + 1, last_attempt_at = $2 where object_path = any($1::text[])",
        [paths, ctx.now],
      )
      .catch(() => {});
  }
}

/**
 * Periyodik temizlik (Faz 4'te cron'a bağlanacak): süresi dolan yetkiler, hiçbir hatıraya
 * bağlanmamış eski medya ve silme kuyruğu.
 */
export async function sweepStorage(ctx: Ctx, limit = 200) {
  const hourAgo = new Date(ctx.now.getTime() - 3600_000);
  await ctx.db.tx(async (q) => {
    const expired = await q.query<{ object_path: string }>(
      "delete from upload_intents where (status = 'pending' and expires_at < $1) or (status = 'used' and created_at < $2) returning object_path",
      [ctx.now, new Date(ctx.now.getTime() - 86400_000)],
    );
    await enqueueDeletion(q, expired.map((r) => r.object_path));
    const orphans = await q.query<{ id: string }>(
      `select a.id from media_assets a
        where a.created_at < $1
          and not exists (select 1 from memories m where m.audio_asset_id = a.id or m.photo_asset_id = a.id)`,
      [hourAgo],
    );
    await dropAssets(q, orphans.map((r) => r.id));
  });
  const queued = await ctx.db.query<{ object_path: string }>(
    "select object_path from storage_deletions order by created_at limit $1",
    [limit],
  );
  await flushDeletions(ctx, queued.map((r) => r.object_path));
  const [{ n }] = await ctx.db.query<{ n: number }>("select count(*)::int as n from storage_deletions");
  return { remaining: n };
}
