import "server-only";
import { countEvent } from "./events";
import { hasAnyContent, validateMemory, type MemoryData } from "@/lib/validation/memory";
import { accepting, type Ctx } from "./context";
import type { Queryable } from "./db";
import { hmac, looksLikeToken, randomToken } from "./crypto";
import { AppError } from "./errors";
import { assertNotPaused } from "./settings";
import { flagMemory } from "./moderation";
import { idemLookup, idemStore, isUniqueViolation, type IdemKey } from "./idempotency";
import { isValidSlug } from "./slug";
import { abandonPrepared, commitMedia, dropAssets, flushDeletions, prepareMedia, type PreparedMedia } from "./uploads";

export const MAX_EDITS = 5;
const VISITOR_DAYS = 400;
const SENDER_SESSION_DAYS = 120;

type BoxLite = { id: string; status: string; accepting_memories: boolean };

async function boxBySlug(q: Queryable, slug: string): Promise<BoxLite | null> {
  if (!isValidSlug(slug)) return null;
  const [b] = await q.query<BoxLite>("select id, status, accepting_memories from boxes where public_slug = $1", [slug]);
  return b ?? null;
}

/**
 * Kutu başına üst sınırlar (Bölüm 11; ortamdan ayarlanabilir, ürün sahibinin onayına tabi):
 * 100 hatıra, 20 ses kaydı, 20 fotoğraf. Sayım, kutu satırı kilitlenerek transaction içinde
 * yapılır; eşzamanlı gönderimler sınırı aşamaz.
 */
const envInt = (name: string, d: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : d;
};
export const BOX_LIMITS = {
  memories: envInt("BOX_MAX_MEMORIES", 100),
  audio: envInt("BOX_MAX_AUDIO", 20),
  photo: envInt("BOX_MAX_PHOTOS", 20),
};

async function assertCapacity(q: Queryable, boxId: string, add: { memory: boolean; audio: boolean; photo: boolean }, exceptMemoryId?: string) {
  if (!add.memory && !add.audio && !add.photo) return;
  await q.query("select id from boxes where id = $1 for update", [boxId]);
  const [c] = await q.query<{ n: number; audio: number; photo: number }>(
    `select count(*)::int as n,
            count(audio_asset_id)::int as audio,
            count(photo_asset_id)::int as photo
       from memories where box_id = $1 and status = 'active' and id <> coalesce($2::uuid, '00000000-0000-0000-0000-000000000000')`,
    [boxId, exceptMemoryId ?? null],
  );
  if (add.memory && c.n >= BOX_LIMITS.memories) throw new AppError("box_full");
  const full: Record<string, string> = {};
  if (add.audio && c.audio >= BOX_LIMITS.audio) full.audio = "boxMediaFull";
  if (add.photo && c.photo >= BOX_LIMITS.photo) full.photo = "boxMediaFull";
  if (Object.keys(full).length) throw new AppError("invalid_input", full);
}

function assertOpen(ctx: Ctx, box: BoxLite | null): asserts box is BoxLite {
  if (!box) throw new AppError("not_found");
  if (!accepting(ctx)) throw new AppError("campaign_closed");
  if (box.status !== "active" || !box.accepting_memories) throw new AppError("box_closed");
}

/* ------------------------------------------------------------------ */
/* Hesapsız ziyaretçi kimliği                                           */
/* ------------------------------------------------------------------ */

async function visitorId(ctx: Ctx, token: string | undefined, q: Queryable): Promise<string | null> {
  if (!looksLikeToken(token)) return null;
  const [v] = await q.query<{ id: string }>(
    "select id from visitors where session_hash = $1 and expires_at > $2",
    [hmac(ctx.secrets.sessionSecret, `visitor:${token}`), ctx.now],
  );
  return v?.id ?? null;
}

async function createVisitor(ctx: Ctx, q: Queryable): Promise<{ id: string; token: string; expiresAt: Date }> {
  const token = randomToken();
  const expiresAt = new Date(ctx.now.getTime() + VISITOR_DAYS * 86400_000);
  const [v] = await q.query<{ id: string }>(
    "insert into visitors (session_hash, created_at, expires_at) values ($1, $2, $3) returning id",
    [hmac(ctx.secrets.sessionSecret, `visitor:${token}`), ctx.now, expiresAt],
  );
  return { id: v.id, token, expiresAt };
}

/** Bu tarayıcının bu kutuya daha önce hatıra bırakıp bırakmadığı (içerik dönmez). */
export async function visitorState(
  ctx: Ctx,
  slug: string,
  visitorToken: string | undefined,
  senderSessionToken: string | undefined,
): Promise<{ hasMemory: boolean; canEdit: boolean }> {
  const box = await boxBySlug(ctx.db, slug);
  if (!box) return { hasMemory: false, canEdit: false };
  const vid = await visitorId(ctx, visitorToken, ctx.db);
  let hasMemory = false;
  if (vid) {
    const [m] = await ctx.db.query("select 1 from memories where box_id = $1 and visitor_id = $2", [box.id, vid]);
    hasMemory = !!m;
  }
  const session = await senderSession(ctx, slug, senderSessionToken, ctx.db);
  return { hasMemory: hasMemory || !!session, canEdit: !!session && session.status !== "deleted" };
}

/* ------------------------------------------------------------------ */
/* İlk gönderim                                                         */
/* ------------------------------------------------------------------ */

export type SubmittedMemory = {
  memoryId: string;
  editToken: string;
  senderSessionToken: string;
  senderSessionExpiresAt: string;
  visitorToken: string | null;
  visitorExpiresAt: string | null;
  editsRemaining: number;
};

export async function submitMemory(
  ctx: Ctx,
  slug: string,
  visitorToken: string | undefined,
  input: unknown,
  idemKey: string | null,
): Promise<SubmittedMemory> {
  const v = validateMemory(input);
  if (!v.ok) throw new AppError("invalid_input", v.errors as Record<string, string>);
  if (!hasAnyContent(v.data)) throw new AppError("invalid_input", { message: "atLeastOne" });

  const idem: IdemKey = idemKey
    ? { scope: `memory:${slug}`, key: idemKey, request: { ...v.data, v: visitorToken ? hmac(ctx.secrets.sessionSecret, visitorToken) : null } }
    : null;
  const prior = await idemLookup<SubmittedMemory>(ctx, idem);
  if (prior) return prior;

  // Yavaş medya işini transaction'dan önce yap; kutu kapalıysa hiç başlama.
  const pre = await boxBySlug(ctx.db, slug);
  assertOpen(ctx, pre);
  await assertNotPaused(ctx, "submissions_paused");
  if (await visitorHasMemory(ctx, pre.id, visitorToken)) throw new AppError("already_submitted");
  const prepared: (PreparedMedia | null)[] = [];
  try {
    prepared.push(await prepareMedia(ctx, pre.id, "audio", v.data.audio));
    prepared.push(await prepareMedia(ctx, pre.id, "photo", v.data.photo));
  } catch (e) {
    await abandonPrepared(ctx, prepared);
    throw e;
  }
  const [audio, photo] = [prepared[0] ?? null, prepared[1] ?? null];

  try {
    const result = await ctx.db.tx(async (q) => {
      const box = await boxBySlug(q, slug);
      // Kapanış sınırı: kontrol, kaydı yazan transaction'ın içinde yapılır.
      assertOpen(ctx, box);
      let vid = await visitorId(ctx, visitorToken, q);
      let newVisitor: Awaited<ReturnType<typeof createVisitor>> | null = null;
      if (!vid) {
        newVisitor = await createVisitor(ctx, q);
        vid = newVisitor.id;
      }
      const d = v.data;
      if (box.id !== pre.id) throw new AppError("not_found");
      await assertCapacity(q, box.id, { memory: true, audio: !!audio, photo: !!photo });
      if (audio) await commitMedia(ctx, q, box.id, audio);
      if (photo) await commitMedia(ctx, q, box.id, photo);
      const inserted = await q.query<{ id: string }>(
        `insert into memories (box_id, visitor_id, sender_name, message, song_url, song_title, artist_name, song_note,
                               audio_asset_id, photo_asset_id, public_consent, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
         on conflict (box_id, visitor_id) do nothing
         returning id`,
        [box.id, vid, d.senderName, d.message, d.songUrl, d.songTitle, d.artistName, d.songNote,
         audio?.assetId ?? null, photo?.assetId ?? null, d.publicConsent, ctx.now],
      );
      if (!inserted.length) throw new AppError("already_submitted");
      const memoryId = inserted[0].id;
      await flagMemory(ctx, q, box.id, memoryId, [d.senderName, d.message, d.songNote]);
      const editToken = randomToken();
      await q.query("insert into sender_credentials (memory_id, token_hash, created_at) values ($1, $2, $3)", [
        memoryId,
        hmac(ctx.secrets.senderTokenPepper, editToken),
        ctx.now,
      ]);
      const s = await createSenderSession(ctx, memoryId, q);
      const result: SubmittedMemory = {
        memoryId,
        editToken,
        senderSessionToken: s.token,
        senderSessionExpiresAt: s.expiresAt.toISOString(),
        visitorToken: newVisitor?.token ?? null,
        visitorExpiresAt: newVisitor?.expiresAt.toISOString() ?? null,
        editsRemaining: MAX_EDITS,
      };
      await idemStore(ctx, idem, result, q);
      await countEvent(ctx, "memory_submitted", "", q);
      return result;
    });
    await flushDeletions(ctx, [audio?.stagingPath, photo?.stagingPath].filter((x): x is string => !!x));
    return result;
  } catch (e) {
    await abandonPrepared(ctx, [audio, photo]);
    if (idem && isUniqueViolation(e, "mutation_idempotency")) {
      const again = await idemLookup<SubmittedMemory>(ctx, idem);
      if (again) return again;
    }
    // Aynı ziyaretçinin eşzamanlı iki POST'u: biri kazanır, diğeri "already_submitted".
    if (isUniqueViolation(e, "memories_box_id_visitor_id")) throw new AppError("already_submitted");
    throw e;
  }
}

async function visitorHasMemory(ctx: Ctx, boxId: string, visitorToken: string | undefined) {
  const vid = await visitorId(ctx, visitorToken, ctx.db);
  if (!vid) return false;
  const [m] = await ctx.db.query("select 1 from memories where box_id = $1 and visitor_id = $2", [boxId, vid]);
  return !!m;
}


/* ------------------------------------------------------------------ */
/* Gönderici (düzenleme) oturumu                                        */
/* ------------------------------------------------------------------ */

async function createSenderSession(ctx: Ctx, memoryId: string, q: Queryable) {
  const token = randomToken();
  const expiresAt = new Date(ctx.now.getTime() + SENDER_SESSION_DAYS * 86400_000);
  await q.query(
    "insert into sender_sessions (memory_id, session_hash, created_at, expires_at) values ($1, $2, $3, $4)",
    [memoryId, hmac(ctx.secrets.sessionSecret, `sender:${token}`), ctx.now, expiresAt],
  );
  return { token, expiresAt };
}

export async function exchangeSenderToken(
  ctx: Ctx,
  slug: string,
  token: unknown,
): Promise<{ sessionToken: string; expiresAt: string }> {
  if (!isValidSlug(slug) || !looksLikeToken(token)) throw new AppError("unauthorized");
  const [row] = await ctx.db.query<{ memory_id: string; public_slug: string; status: string }>(
    `select c.memory_id, b.public_slug, m.status
       from sender_credentials c
       join memories m on m.id = c.memory_id
       join boxes b on b.id = m.box_id
      where c.token_hash = $1 and c.revoked_at is null`,
    [hmac(ctx.secrets.senderTokenPepper, token)],
  );
  // Başka kutunun slug'ıyla kullanılan geçerli token da reddedilir (T29).
  if (!row || row.public_slug !== slug || row.status === "deleted") throw new AppError("unauthorized");
  const s = await createSenderSession(ctx, row.memory_id, ctx.db);
  return { sessionToken: s.token, expiresAt: s.expiresAt.toISOString() };
}

type SessionMemory = {
  memory_id: string;
  box_id: string;
  box_status: string;
  box_accepting: boolean;
  status: string;
  sender_name: string | null;
  message: string | null;
  song_url: string | null;
  song_title: string | null;
  artist_name: string | null;
  song_note: string | null;
  audio_asset_id: string | null;
  photo_asset_id: string | null;
  audio_duration_ms: number | null;
  photo_width: number | null;
  photo_height: number | null;
  public_consent: boolean;
  edit_count: number;
  version: number;
};

/** Oturum yalnız kendi hatırasına ve yalnız bu slug'daki kutuya yetkilidir. */
export async function senderSession(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  q: Queryable,
  forUpdate = false,
): Promise<SessionMemory | null> {
  if (!isValidSlug(slug) || !looksLikeToken(sessionToken)) return null;
  const [row] = await q.query<SessionMemory>(
    `select m.id as memory_id, m.box_id, b.status as box_status, b.accepting_memories as box_accepting,
            m.status, m.sender_name, m.message, m.song_url, m.song_title, m.artist_name, m.song_note,
            m.audio_asset_id, m.photo_asset_id, a.duration_ms as audio_duration_ms,
            p.width as photo_width, p.height as photo_height,
            m.public_consent, m.edit_count, m.version
       from sender_sessions s
       join memories m on m.id = s.memory_id
       join boxes b on b.id = m.box_id
       left join media_assets a on a.id = m.audio_asset_id
       left join media_assets p on p.id = m.photo_asset_id
      where s.session_hash = $1 and s.revoked_at is null and s.expires_at > $2 and b.public_slug = $3
      ${forUpdate ? "for update of m" : ""}`,
    [hmac(ctx.secrets.sessionSecret, `sender:${sessionToken}`), ctx.now, slug],
  );
  return row ?? null;
}

export type SenderView =
  | {
      state: "editable";
      senderName: string | null;
      message: string | null;
      songUrl: string | null;
      songTitle: string | null;
      artistName: string | null;
      songNote: string | null;
      audio: { id: string; durationMs: number } | null;
      photo: { id: string; width: number; height: number } | null;
      publicConsent: boolean;
      editsUsed: number;
      editsRemaining: number;
      version: number;
    }
  | { state: "closed"; editsRemaining: number; publicConsent: boolean }
  | { state: "deleted" };

/**
 * canReadOwnDraftForEdit = geçerli gönderici oturumu AND kutu aktif AND kendi hatırası
 * AND serverNow < submissionsCloseAt. Kapanıştan sonra içerik dönmez.
 */
export async function getSenderView(ctx: Ctx, slug: string, sessionToken: string | undefined): Promise<SenderView> {
  const m = await senderSession(ctx, slug, sessionToken, ctx.db);
  if (!m) throw new AppError("unauthorized");
  if (m.status === "deleted") return { state: "deleted" };
  const remaining = MAX_EDITS - m.edit_count;
  if (!accepting(ctx) || m.box_status !== "active" || m.status !== "active") {
    return { state: "closed", editsRemaining: remaining, publicConsent: m.public_consent };
  }
  return {
    state: "editable",
    senderName: m.sender_name,
    message: m.message,
    songUrl: m.song_url,
    songTitle: m.song_title,
    artistName: m.artist_name,
    songNote: m.song_note,
    audio: m.audio_asset_id ? { id: m.audio_asset_id, durationMs: m.audio_duration_ms ?? 0 } : null,
    photo: m.photo_asset_id ? { id: m.photo_asset_id, width: m.photo_width ?? 0, height: m.photo_height ?? 0 } : null,
    publicConsent: m.public_consent,
    editsUsed: m.edit_count,
    editsRemaining: remaining,
    version: m.version,
  };
}

export type EditResult = { changed: boolean; editsRemaining: number; version: number };

const sameMedia = (current: string | null, ref: MemoryData["audio"]) =>
  ref === "keep" || (ref === null && current === null);

function sameContent(m: SessionMemory, d: MemoryData) {
  return (
    m.sender_name === d.senderName &&
    m.message === d.message &&
    m.song_url === d.songUrl &&
    m.song_title === d.songTitle &&
    m.artist_name === d.artistName &&
    m.song_note === d.songNote &&
    sameMedia(m.audio_asset_id, d.audio) &&
    sameMedia(m.photo_asset_id, d.photo) &&
    m.public_consent === d.publicConsent
  );
}

/**
 * Atomik düzenleme: yetki + kampanya açık + kutu aktif/gönderime açık + edit_count < 5
 * + beklenen version + geçerli alanlar. Başarısız doğrulama, aynı içerik ve tekrar
 * eden istek (idempotency) hak tüketmez.
 */
export async function editMemory(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  body: { expectedVersion?: unknown; memory?: unknown },
  idemKey: string | null,
): Promise<EditResult> {
  const expected = Number(body.expectedVersion);
  if (!Number.isInteger(expected) || expected < 1) throw new AppError("invalid_input", { expectedVersion: "invalid" });
  const v = validateMemory(body.memory);
  if (!v.ok) throw new AppError("invalid_input", v.errors as Record<string, string>);

  const idem: IdemKey = idemKey
    ? { scope: `edit:${slug}`, key: idemKey, request: { s: hmac(ctx.secrets.sessionSecret, String(sessionToken)), expected, d: v.data } }
    : null;
  const prior = await idemLookup<EditResult>(ctx, idem);
  if (prior) return prior;

  // Ön kontrol (transaction dışında): yetki, açık kampanya ve hak — yavaş medya işinden önce.
  const pre = await senderSession(ctx, slug, sessionToken, ctx.db);
  if (!pre) throw new AppError("unauthorized");
  if (pre.status === "deleted") throw new AppError("not_found");
  if (!accepting(ctx)) throw new AppError("campaign_closed");
  if (pre.box_status !== "active" || !pre.box_accepting || pre.status !== "active") throw new AppError("box_closed");
  if (pre.version !== expected) throw new AppError("version_conflict");
  await assertNotPaused(ctx, "submissions_paused");
  if (!hasAnyContent(v.data, { audio: !!pre.audio_asset_id, photo: !!pre.photo_asset_id })) {
    throw new AppError("invalid_input", { message: "atLeastOne" });
  }
  if (sameContent(pre, v.data)) return { changed: false, editsRemaining: MAX_EDITS - pre.edit_count, version: pre.version };
  if (pre.edit_count >= MAX_EDITS) throw new AppError("no_edits_left");

  const prepared: (PreparedMedia | null)[] = [];
  try {
    prepared.push(await prepareMedia(ctx, pre.box_id, "audio", v.data.audio));
    prepared.push(await prepareMedia(ctx, pre.box_id, "photo", v.data.photo));
  } catch (e) {
    await abandonPrepared(ctx, prepared);
    throw e;
  }
  const [audio, photo] = [prepared[0] ?? null, prepared[1] ?? null];
  let removed: string[] = [];

  try {
    const result = await ctx.db.tx(async (q) => {
      const m = await senderSession(ctx, slug, sessionToken, q, true);
      if (!m) throw new AppError("unauthorized");
      if (m.status === "deleted") throw new AppError("not_found");
      if (!accepting(ctx)) throw new AppError("campaign_closed");
      if (m.box_status !== "active" || !m.box_accepting || m.status !== "active") throw new AppError("box_closed");
      if (m.version !== expected) throw new AppError("version_conflict");
      if (sameContent(m, v.data)) {
        return { changed: false, editsRemaining: MAX_EDITS - m.edit_count, version: m.version };
      }
      if (m.edit_count >= MAX_EDITS) throw new AppError("no_edits_left");
      const d = v.data;
      // Yalnız YENİ eklenen medya sayılır (mevcut olanı değiştirmek sınırı etkilemez).
      await assertCapacity(q, m.box_id, { memory: false, audio: !!audio && !m.audio_asset_id, photo: !!photo && !m.photo_asset_id }, m.memory_id);
      if (audio) await commitMedia(ctx, q, m.box_id, audio);
      if (photo) await commitMedia(ctx, q, m.box_id, photo);
      const nextAudio = d.audio === "keep" ? m.audio_asset_id : (audio?.assetId ?? null);
      const nextPhoto = d.photo === "keep" ? m.photo_asset_id : (photo?.assetId ?? null);
      const rows = await q.query<{ edit_count: number; version: number }>(
        `update memories
            set sender_name = $1, message = $2, song_url = $3, song_title = $4, artist_name = $5, song_note = $6,
                audio_asset_id = $7, photo_asset_id = $8, public_consent = $9,
                edit_count = edit_count + 1, version = version + 1, updated_at = $10
          where id = $11 and version = $12 and edit_count < ${MAX_EDITS} and status = 'active'
          returning edit_count, version`,
        [d.senderName, d.message, d.songUrl, d.songTitle, d.artistName, d.songNote,
         nextAudio, nextPhoto, d.publicConsent, ctx.now, m.memory_id, expected],
      );
      if (!rows.length) throw new AppError("version_conflict");
      await flagMemory(ctx, q, m.box_id, m.memory_id, [d.senderName, d.message, d.songNote]);
      // Değiştirilen/kaldırılan eski dosyalar: kayıt silinir, dosya silme kuyruğuna girer.
      removed = await dropAssets(q, [
        m.audio_asset_id !== nextAudio ? m.audio_asset_id : null,
        m.photo_asset_id !== nextPhoto ? m.photo_asset_id : null,
      ]);
      const result: EditResult = { changed: true, editsRemaining: MAX_EDITS - rows[0].edit_count, version: rows[0].version };
      await idemStore(ctx, idem, result, q);
      return result;
    });
    await flushDeletions(ctx, [...removed, ...[audio?.stagingPath, photo?.stagingPath].filter((x): x is string => !!x)]);
    if (!result.changed) await abandonPrepared(ctx, [audio, photo]);
    return result;
  } catch (e) {
    await abandonPrepared(ctx, [audio, photo]);
    if (idem && isUniqueViolation(e, "mutation_idempotency")) {
      const again = await idemLookup<EditResult>(ctx, idem);
      if (again) return again;
    }
    throw e;
  }
}

/**
 * Göndericinin hatırasını silmesi (gizlilik hakkı): kapanıştan sonra da mümkündür.
 * Düzenleme hakkını sıfırlamaz, yeni gönderim hakkı doğurmaz (tombstone kalır).
 */
export async function deleteOwnMemory(ctx: Ctx, slug: string, sessionToken: string | undefined) {
  const removed = await ctx.db.tx(async (q) => {
    const m = await senderSession(ctx, slug, sessionToken, q, true);
    if (!m) throw new AppError("unauthorized");
    return tombstoneMemory(ctx, q, m.memory_id);
  });
  if (removed) await flushDeletions(ctx, removed);
}

/**
 * İçeriği ve medyayı kaldırır, veri içermeyen tombstone bırakır.
 * Silinecek dosya yollarını döner; hatıra yoksa/zaten silinmişse null.
 */
export async function tombstoneMemory(ctx: Ctx, q: Queryable, memoryId: string, boxId?: string): Promise<string[] | null> {
  const [old] = await q.query<{ audio_asset_id: string | null; photo_asset_id: string | null }>(
    `select audio_asset_id, photo_asset_id from memories
      where id = $1 and status <> 'deleted' ${boxId ? "and box_id = $2" : ""} for update`,
    boxId ? [memoryId, boxId] : [memoryId],
  );
  if (!old) return null;
  await q.query(
    `update memories set status = 'deleted', deleted_at = $2, updated_at = $2,
            sender_name = null, message = null, song_url = null, song_title = null, artist_name = null, song_note = null,
            audio_asset_id = null, photo_asset_id = null, public_consent = false
      where id = $1`,
    [memoryId, ctx.now],
  );
  return dropAssets(q, [old.audio_asset_id, old.photo_asset_id]);
}

/** Paylaşım iznini geri çekme: her zaman mümkün, hak tüketmez. */
export async function withdrawConsent(ctx: Ctx, slug: string, sessionToken: string | undefined) {
  const m = await senderSession(ctx, slug, sessionToken, ctx.db);
  if (!m) throw new AppError("unauthorized");
  await ctx.db.query("update memories set public_consent = false, updated_at = $2 where id = $1", [m.memory_id, ctx.now]);
}
