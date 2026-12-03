import "server-only";
import { validateMemory, type MemoryData } from "@/lib/validation/memory";
import { accepting, type Ctx } from "./context";
import type { Queryable } from "./db";
import { hmac, looksLikeToken, randomToken } from "./crypto";
import { AppError } from "./errors";
import { idemLookup, idemStore, isUniqueViolation, type IdemKey } from "./idempotency";
import { isValidSlug } from "./boxes";

export const MAX_EDITS = 5;
const VISITOR_DAYS = 400;
const SENDER_SESSION_DAYS = 120;

type BoxLite = { id: string; status: string; accepting_memories: boolean };

async function boxBySlug(q: Queryable, slug: string): Promise<BoxLite | null> {
  if (!isValidSlug(slug)) return null;
  const [b] = await q.query<BoxLite>("select id, status, accepting_memories from boxes where public_slug = $1", [slug]);
  return b ?? null;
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

  const idem: IdemKey = idemKey
    ? { scope: `memory:${slug}`, key: idemKey, request: { ...v.data, v: visitorToken ? hmac(ctx.secrets.sessionSecret, visitorToken) : null } }
    : null;
  const prior = await idemLookup<SubmittedMemory>(ctx, idem);
  if (prior) return prior;

  try {
    return await ctx.db.tx(async (q) => {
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
      const inserted = await q.query<{ id: string }>(
        `insert into memories (box_id, visitor_id, sender_name, message, song_url, public_consent, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $7)
         on conflict (box_id, visitor_id) do nothing
         returning id`,
        [box.id, vid, d.senderName, d.message, d.songUrl, d.publicConsent, ctx.now],
      );
      if (!inserted.length) throw new AppError("already_submitted");
      const memoryId = inserted[0].id;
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
      return result;
    });
  } catch (e) {
    if (idem && isUniqueViolation(e, "mutation_idempotency")) {
      const again = await idemLookup<SubmittedMemory>(ctx, idem);
      if (again) return again;
    }
    // Aynı ziyaretçinin eşzamanlı iki POST'u: biri kazanır, diğeri "already_submitted".
    if (isUniqueViolation(e, "memories_box_id_visitor_id")) throw new AppError("already_submitted");
    throw e;
  }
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
  public_consent: boolean;
  edit_count: number;
  version: number;
};

/** Oturum yalnız kendi hatırasına ve yalnız bu slug'daki kutuya yetkilidir. */
async function senderSession(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  q: Queryable,
  forUpdate = false,
): Promise<SessionMemory | null> {
  if (!isValidSlug(slug) || !looksLikeToken(sessionToken)) return null;
  const [row] = await q.query<SessionMemory>(
    `select m.id as memory_id, m.box_id, b.status as box_status, b.accepting_memories as box_accepting,
            m.status, m.sender_name, m.message, m.song_url, m.public_consent, m.edit_count, m.version
       from sender_sessions s
       join memories m on m.id = s.memory_id
       join boxes b on b.id = m.box_id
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
    publicConsent: m.public_consent,
    editsUsed: m.edit_count,
    editsRemaining: remaining,
    version: m.version,
  };
}

export type EditResult = { changed: boolean; editsRemaining: number; version: number };

function sameContent(m: SessionMemory, d: MemoryData) {
  return (
    m.sender_name === d.senderName &&
    m.message === d.message &&
    m.song_url === d.songUrl &&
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

  try {
    return await ctx.db.tx(async (q) => {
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
      const rows = await q.query<{ edit_count: number; version: number }>(
        `update memories
            set sender_name = $1, message = $2, song_url = $3, public_consent = $4,
                edit_count = edit_count + 1, version = version + 1, updated_at = $5
          where id = $6 and version = $7 and edit_count < ${MAX_EDITS} and status = 'active'
          returning edit_count, version`,
        [d.senderName, d.message, d.songUrl, d.publicConsent, ctx.now, m.memory_id, expected],
      );
      if (!rows.length) throw new AppError("version_conflict");
      const result: EditResult = { changed: true, editsRemaining: MAX_EDITS - rows[0].edit_count, version: rows[0].version };
      await idemStore(ctx, idem, result, q);
      return result;
    });
  } catch (e) {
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
  await ctx.db.tx(async (q) => {
    const m = await senderSession(ctx, slug, sessionToken, q, true);
    if (!m) throw new AppError("unauthorized");
    await q.query(
      `update memories set status = 'deleted', deleted_at = $2, updated_at = $2,
              sender_name = null, message = null, song_url = null, song_title = null, artist_name = null, song_note = null,
              public_consent = false
        where id = $1 and status <> 'deleted'`,
      [m.memory_id, ctx.now],
    );
  });
}

/** Paylaşım iznini geri çekme: her zaman mümkün, hak tüketmez. */
export async function withdrawConsent(ctx: Ctx, slug: string, sessionToken: string | undefined) {
  const m = await senderSession(ctx, slug, sessionToken, ctx.db);
  if (!m) throw new AppError("unauthorized");
  await ctx.db.query("update memories set public_consent = false, updated_at = $2 where id = $1", [m.memory_id, ctx.now]);
}
