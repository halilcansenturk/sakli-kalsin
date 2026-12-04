import "server-only";
import { countEvent } from "./events";
import type { Locale } from "@/lib/i18n/config";
import { validateCreateBox, type CreateBoxInput } from "@/lib/validation/create-box";
import { accepting, campaignId, unlocked, type Ctx } from "./context";
import type { Queryable } from "./db";
import { hmac, looksLikeToken, newPublicSlug, randomToken } from "./crypto";
import { AppError } from "./errors";
import { assertNotPaused } from "./settings";
import { isValidSlug } from "./slug";
import { enqueueDeletion, flushDeletions } from "./uploads";
import { tombstoneMemory } from "./memories";
import { attachEmailOnCreate } from "./email-queue";
import { idemLookup, idemStore, isUniqueViolation, type IdemKey } from "./idempotency";

export const OWNER_SESSION_DAYS = 180;

type BoxRow = {
  id: string;
  public_slug: string;
  display_name: string;
  status: "active" | "suspended";
  accepting_memories: boolean;
  locale: Locale;
};

export { isValidSlug };

async function findBox(ctx: Ctx, slug: string, q: Queryable = ctx.db): Promise<BoxRow | null> {
  if (!isValidSlug(slug)) return null;
  const cid = await campaignId(ctx, q);
  const [row] = await q.query<BoxRow>(
    `select id, public_slug, display_name, status, accepting_memories, locale
       from boxes where public_slug = $1 and campaign_id = $2`,
    [slug, cid],
  );
  return row ?? null;
}

/* ------------------------------------------------------------------ */
/* Kutu oluşturma                                                      */
/* ------------------------------------------------------------------ */

export type CreatedBox = {
  slug: string;
  ownerToken: string;
  ownerSessionToken: string;
  sessionExpiresAt: string;
};

export async function createBox(
  ctx: Ctx,
  input: CreateBoxInput & { locale?: Locale },
  idemKey: string | null,
): Promise<CreatedBox> {
  if (!accepting(ctx)) throw new AppError("campaign_closed");
  await assertNotPaused(ctx, "creation_paused");
  const v = validateCreateBox(input);
  if (!v.ok) throw new AppError("invalid_input", v.errors as Record<string, string>);
  const locale: Locale = input.locale === "en" ? "en" : "tr";

  const idem: IdemKey = idemKey ? { scope: "create_box", key: idemKey, request: { ...v.data, locale } } : null;
  const prior = await idemLookup<CreatedBox>(ctx, idem);
  if (prior) return prior;

  const run = async (): Promise<CreatedBox> =>
    ctx.db.tx(async (q) => {
      const cid = await campaignId(ctx, q);
      const slug = newPublicSlug();
      const ownerToken = randomToken();
      const ownerSessionToken = randomToken();
      const expires = new Date(ctx.now.getTime() + OWNER_SESSION_DAYS * 86400_000);
      const [box] = await q.query<{ id: string }>(
        `insert into boxes (campaign_id, public_slug, display_name, locale, created_at)
         values ($1, $2, $3, $4, $5) returning id`,
        [cid, slug, v.data.displayName, locale, ctx.now],
      );
      await q.query("insert into box_owner_credentials (box_id, token_hash, created_at) values ($1, $2, $3)", [
        box.id,
        hmac(ctx.secrets.ownerTokenPepper, ownerToken),
        ctx.now,
      ]);
      await q.query(
        "insert into owner_sessions (box_id, session_hash, created_at, expires_at) values ($1, $2, $3, $4)",
        [box.id, hmac(ctx.secrets.sessionSecret, `owner:${ownerSessionToken}`), ctx.now, expires],
      );
      if (v.data.email) {
        // Doğrulama e-postası kuyruğa alınır (gönderim cron/after ile); doğrulanmamış adrese hatırlatma gitmez.
        await attachEmailOnCreate(ctx, q, box.id, v.data.email);
      }
      const result: CreatedBox = { slug, ownerToken, ownerSessionToken, sessionExpiresAt: expires.toISOString() };
      await idemStore(ctx, idem, result, q);
      await countEvent(ctx, "box_created", "", q);
      return result;
    });

  try {
    return await run();
  } catch (e) {
    // Aynı anahtarla eşzamanlı ikinci istek: ilk işlemin sonucunu döndür.
    if (idem && isUniqueViolation(e, "mutation_idempotency")) {
      const again = await idemLookup<CreatedBox>(ctx, idem);
      if (again) return again;
    }
    // Slug çakışması (128 bit; pratikte olmaz) → bir kez yeniden dene.
    if (isUniqueViolation(e, "public_slug")) return run();
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* Sahip erişimi                                                       */
/* ------------------------------------------------------------------ */

/** Gizli sahip tokenını yeni bir sahip oturumuna dönüştürür. */
export async function exchangeOwnerToken(
  ctx: Ctx,
  slug: string,
  token: unknown,
): Promise<{ sessionToken: string; expiresAt: string }> {
  if (!isValidSlug(slug) || !looksLikeToken(token)) throw new AppError("unauthorized");
  const box = await findBox(ctx, slug);
  if (!box) throw new AppError("unauthorized");
  const [cred] = await ctx.db.query<{ box_id: string }>(
    "select box_id from box_owner_credentials where token_hash = $1 and revoked_at is null",
    [hmac(ctx.secrets.ownerTokenPepper, token)],
  );
  // Token başka bir kutuya aitse de aynı yanıt: hangi kısmın yanlış olduğu sızdırılmaz.
  if (!cred || cred.box_id !== box.id) throw new AppError("unauthorized");
  const sessionToken = randomToken();
  const expires = new Date(ctx.now.getTime() + OWNER_SESSION_DAYS * 86400_000);
  await ctx.db.query(
    "insert into owner_sessions (box_id, session_hash, created_at, expires_at) values ($1, $2, $3, $4)",
    [box.id, hmac(ctx.secrets.sessionSecret, `owner:${sessionToken}`), ctx.now, expires],
  );
  return { sessionToken, expiresAt: expires.toISOString() };
}

/** Oturum bu kutuya ait ve geçerliyse kutuyu döner; aksi halde null. */
export async function ownerBox(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  q: Queryable = ctx.db,
): Promise<BoxRow | null> {
  if (!isValidSlug(slug) || !looksLikeToken(sessionToken)) return null;
  const box = await findBox(ctx, slug, q);
  if (!box) return null;
  const [s] = await q.query<{ id: string }>(
    `select id from owner_sessions
      where session_hash = $1 and box_id = $2 and revoked_at is null and expires_at > $3`,
    [hmac(ctx.secrets.sessionSecret, `owner:${sessionToken}`), box.id, ctx.now],
  );
  return s ? box : null;
}

export async function requireOwner(ctx: Ctx, slug: string, sessionToken: string | undefined, q: Queryable = ctx.db) {
  const box = await ownerBox(ctx, slug, sessionToken, q);
  if (!box) throw new AppError("unauthorized");
  return box;
}

/* ------------------------------------------------------------------ */
/* Herkese açık kutu bilgisi                                           */
/* ------------------------------------------------------------------ */

export type PublicBox = {
  slug: string;
  displayName: string;
  acceptingMemories: boolean;
  closedReason: null | "campaign" | "owner" | "suspended";
  unlockAt: string;
};

/** Yalnız görünen isim, kampanya ve gönderime açık mı — başka hiçbir alan dönmez. */
export async function getPublicBox(ctx: Ctx, slug: string): Promise<PublicBox | null> {
  const box = await findBox(ctx, slug);
  if (!box) return null;
  const closedReason =
    box.status === "suspended" ? "suspended" : !accepting(ctx) ? "campaign" : !box.accepting_memories ? "owner" : null;
  return {
    slug: box.public_slug,
    displayName: box.display_name,
    acceptingMemories: closedReason === null,
    closedReason,
    unlockAt: ctx.campaign.unlockAt,
  };
}

/* ------------------------------------------------------------------ */
/* Sahip paneli — TARİH KİLİDİ                                         */
/* ------------------------------------------------------------------ */

export type TypeCounts = { total: number; message: number; song: number; audio: number; photo: number };

export type OwnerMemory = {
  id: string;
  senderName: string | null;
  message: string | null;
  songUrl: string | null;
  songTitle: string | null;
  artistName: string | null;
  songNote: string | null;
  audio: { id: string; durationMs: number } | null;
  photo: { id: string; width: number; height: number } | null;
  publicConsent: boolean;
  createdAt: string;
};

export type OwnerView =
  | {
      state: "locked";
      displayName: string;
      acceptingMemories: boolean;
      counts: TypeCounts;
      unlockAt: string;
    }
  | {
      state: "open";
      displayName: string;
      acceptingMemories: boolean;
      counts: TypeCounts;
      memories: OwnerMemory[];
      nextCursor: string | null;
    };

export async function countMemories(ctx: Ctx, boxId: string, q: Queryable = ctx.db): Promise<TypeCounts> {
  const [c] = await q.query<TypeCounts>(
    `select count(*)::int as total,
            count(message)::int as message,
            count(song_url)::int as song,
            count(audio_asset_id)::int as audio,
            count(photo_asset_id)::int as photo
       from memories where box_id = $1 and status = 'active'`,
    [boxId],
  );
  return { total: c.total, message: c.message, song: c.song, audio: c.audio, photo: c.photo };
}

const PAGE = 50;

/**
 * canReadRecipientMemory = boxIsActive AND serverNow >= unlockAt AND geçerli sahip oturumu.
 * Kilit kalkmadan içerik satırları SORGULANMAZ bile; yalnız tür adetleri döner.
 */
export async function getOwnerView(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  cursor?: string | null,
): Promise<OwnerView> {
  const box = await requireOwner(ctx, slug, sessionToken);
  const counts = await countMemories(ctx, box.id);
  const base = { displayName: box.display_name, acceptingMemories: box.accepting_memories && accepting(ctx), counts };
  if (box.status !== "active" || !unlocked(ctx)) {
    return { state: "locked", ...base, unlockAt: ctx.campaign.unlockAt };
  }
  if (!cursor) {
    // Açılıştan sonra sahibin kutuyu İLK açışı (toplam sayaç; kim/hangi kutu saklanmaz).
    const first = await ctx.db.query("update boxes set first_opened_at = $2 where id = $1 and first_opened_at is null returning 1", [box.id, ctx.now]);
    if (first.length) await countEvent(ctx, "box_opened");
  }
  let after: { t: string; id: string } | null = null;
  if (cursor) {
    const [t, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    if (t && id && !Number.isNaN(Date.parse(t))) after = { t, id };
  }
  const rows = await ctx.db.query<{
    id: string;
    sender_name: string | null;
    message: string | null;
    song_url: string | null;
    song_title: string | null;
    artist_name: string | null;
    song_note: string | null;
    audio_asset_id: string | null;
    audio_duration_ms: number | null;
    photo_asset_id: string | null;
    photo_width: number | null;
    photo_height: number | null;
    public_consent: boolean;
    created_at: Date;
  }>(
    `select m.id, m.sender_name, m.message, m.song_url, m.song_title, m.artist_name, m.song_note,
            m.audio_asset_id, a.duration_ms as audio_duration_ms,
            m.photo_asset_id, p.width as photo_width, p.height as photo_height,
            m.public_consent, m.created_at
       from memories m
       left join media_assets a on a.id = m.audio_asset_id
       left join media_assets p on p.id = m.photo_asset_id
      where m.box_id = $1 and m.status = 'active'
        and ($2::timestamptz is null or (m.created_at, m.id) > ($2::timestamptz, $3::uuid))
      order by m.created_at, m.id
      limit ${PAGE + 1}`,
    [box.id, after?.t ?? null, after?.id ?? null],
  );
  const page = rows.slice(0, PAGE);
  const last = page[page.length - 1];
  return {
    state: "open",
    ...base,
    memories: page.map((r) => ({
      id: r.id,
      senderName: r.sender_name,
      message: r.message,
      songUrl: r.song_url,
      songTitle: r.song_title,
      artistName: r.artist_name,
      songNote: r.song_note,
      audio: r.audio_asset_id ? { id: r.audio_asset_id, durationMs: r.audio_duration_ms ?? 0 } : null,
      photo: r.photo_asset_id ? { id: r.photo_asset_id, width: r.photo_width ?? 0, height: r.photo_height ?? 0 } : null,
      publicConsent: r.public_consent,
      createdAt: new Date(r.created_at).toISOString(),
    })),
    nextCursor:
      rows.length > PAGE && last
        ? Buffer.from(`${new Date(last.created_at).toISOString()}|${last.id}`).toString("base64url")
        : null,
  };
}

/* ------------------------------------------------------------------ */
/* Sahip işlemleri                                                      */
/* ------------------------------------------------------------------ */

export async function setAcceptingMemories(ctx: Ctx, slug: string, sessionToken: string | undefined, value: boolean) {
  const box = await requireOwner(ctx, slug, sessionToken);
  await ctx.db.query("update boxes set accepting_memories = $1 where id = $2", [value, box.id]);
}

/**
 * Kutuyu kalıcı olarak siler: hatıralar, oturumlar, kimlik bilgileri, e-posta ve medya
 * kayıtları (cascade). Dosya yolları AYNI transaction'da silme kuyruğuna girer, sonra silinir.
 */
export async function deleteBox(ctx: Ctx, slug: string, sessionToken: string | undefined, confirmSlug: unknown) {
  if (confirmSlug !== slug) throw new AppError("invalid_input", { confirm: "mismatch" });
  const paths = await ctx.db.tx(async (q) => {
    const box = await requireOwner(ctx, slug, sessionToken, q);
    return purgeBox(q, box.id);
  });
  await flushDeletions(ctx, paths);
}

/** Kutuyu ve tüm verisini siler; dosyalar silme kuyruğuna girer (transaction içinde çağrılır). */
export async function purgeBox(q: Queryable, boxId: string): Promise<string[]> {
  const files = await q.query<{ p: string }>(
    `select storage_path as p from media_assets where box_id = $1
     union all select object_path as p from upload_intents where box_id = $1`,
    [boxId],
  );
  const list = files.map((r) => r.p);
  await enqueueDeletion(q, list);
  await q.query("delete from boxes where id = $1", [boxId]);
  return list;
}

/** Açılıştan sonra sahibin tek hatırayı silmesi. İçerik silinir, tombstone kalır. */
export async function deleteMemoryAsOwner(ctx: Ctx, slug: string, sessionToken: string | undefined, memoryId: unknown) {
  if (typeof memoryId !== "string" || !/^[0-9a-f-]{36}$/i.test(memoryId)) throw new AppError("not_found");
  const box = await requireOwner(ctx, slug, sessionToken);
  if (!unlocked(ctx)) throw new AppError("locked");
  const removed = await ctx.db.tx((q) => tombstoneMemory(ctx, q, memoryId, box.id));
  if (!removed) throw new AppError("not_found");
  await flushDeletions(ctx, removed);
}
