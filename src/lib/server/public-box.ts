import "server-only";
import { requireOwner } from "./boxes";
import { unlocked, type Ctx } from "./context";
import { AppError } from "./errors";
import { hmac } from "./crypto";
import { isValidSlug } from "./slug";

/**
 * Kutuyu herkese açma (Bölüm 8.1).
 * - Varsayılan gizli. Yalnız açılıştan SONRA ve sahibin açık onayıyla herkese açılır.
 * - Herkese açık görünüm yalnız: aktif + göndericisi paylaşım izni vermiş + şikâyetli
 *   (inceleme bekleyen/kaldırılmış) olmayan hatıraları döndürür.
 * - Tekrar gizlenince sayfa ve medya erişimi ANINDA kesilir (önbellek yok, her istekte kontrol).
 * - E-posta, token, ziyaretçi kimliği, düzenleme sayısı, izin bayrağı veya hatıra kimliği dönmez
 *   (şikâyet için yalnız opak, HMAC'li `ref`).
 */

/** Herkese açık görünebilecek hatıra koşulu (m = memories). */
export const PUBLIC_MEMORY_SQL = `m.status = 'active' and m.public_consent
  and not exists (select 1 from reports r where r.memory_id = m.id and r.status in ('open', 'reviewing', 'resolved'))`;

export type Sharing = { visibility: "private" | "public"; consentCount: number };

export async function getOwnerSharing(ctx: Ctx, slug: string, sessionToken: string | undefined): Promise<Sharing> {
  const box = await requireOwner(ctx, slug, sessionToken);
  if (!unlocked(ctx)) throw new AppError("locked");
  const [r] = await ctx.db.query<{ visibility: "private" | "public"; n: number }>(
    `select b.visibility, (select count(*)::int from memories m where m.box_id = b.id and ${PUBLIC_MEMORY_SQL}) as n
       from boxes b where b.id = $1`,
    [box.id],
  );
  return { visibility: r.visibility, consentCount: r.n };
}

export async function setVisibility(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  value: unknown,
  confirmed: unknown,
): Promise<Sharing> {
  if (value !== "public" && value !== "private") throw new AppError("invalid_input", { visibility: "invalid" });
  const box = await requireOwner(ctx, slug, sessionToken);
  if (value === "public") {
    // 1 Ocak öncesi her koşulda kapalı; açık onay zorunlu.
    if (!unlocked(ctx)) throw new AppError("locked");
    if (confirmed !== true) throw new AppError("invalid_input", { confirm: "required" });
  }
  await ctx.db.query("update boxes set visibility = $1 where id = $2", [value, box.id]);
  if (value === "private" && !unlocked(ctx)) return { visibility: "private", consentCount: 0 };
  return getOwnerSharing(ctx, slug, sessionToken);
}

/** Herkese açık hatıranın opak referansı (şikâyet için); gerçek kimliği ifşa etmez. */
export function publicRef(ctx: Ctx, memoryId: string): string {
  return hmac(ctx.secrets.sessionSecret, `pubref:${memoryId}`).slice(0, 24);
}

export type PublicMemory = {
  ref: string;
  senderName: string | null;
  message: string | null;
  songUrl: string | null;
  songTitle: string | null;
  artistName: string | null;
  songNote: string | null;
  audio: { id: string; durationMs: number } | null;
  photo: { id: string; width: number; height: number } | null;
  createdAt: string;
};

export type PublicView =
  | { state: "hidden" }
  | { state: "public"; displayName: string; memories: PublicMemory[]; nextCursor: string | null };

const PAGE = 50;

export async function getPublicMemories(ctx: Ctx, slug: string, cursor?: string | null): Promise<PublicView> {
  if (!isValidSlug(slug) || !unlocked(ctx)) return { state: "hidden" };
  const [box] = await ctx.db.query<{ id: string; display_name: string }>(
    "select id, display_name from boxes where public_slug = $1 and status = 'active' and visibility = 'public'",
    [slug],
  );
  if (!box) return { state: "hidden" };
  const offset = cursor && /^\d{1,6}$/.test(cursor) ? Number(cursor) : 0;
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
    created_at: Date;
  }>(
    `select m.id, m.sender_name, m.message, m.song_url, m.song_title, m.artist_name, m.song_note,
            m.audio_asset_id, a.duration_ms as audio_duration_ms,
            m.photo_asset_id, p.width as photo_width, p.height as photo_height, m.created_at
       from memories m
       left join media_assets a on a.id = m.audio_asset_id
       left join media_assets p on p.id = m.photo_asset_id
      where m.box_id = $1 and ${PUBLIC_MEMORY_SQL}
      order by m.created_at, m.id
      offset $2 limit ${PAGE + 1}`,
    [box.id, offset],
  );
  const page = rows.slice(0, PAGE);
  return {
    state: "public",
    displayName: box.display_name,
    memories: page.map((r) => ({
      ref: publicRef(ctx, r.id),
      senderName: r.sender_name,
      message: r.message,
      songUrl: r.song_url,
      songTitle: r.song_title,
      artistName: r.artist_name,
      songNote: r.song_note,
      audio: r.audio_asset_id ? { id: r.audio_asset_id, durationMs: r.audio_duration_ms ?? 0 } : null,
      photo: r.photo_asset_id ? { id: r.photo_asset_id, width: r.photo_width ?? 0, height: r.photo_height ?? 0 } : null,
      createdAt: new Date(r.created_at).toISOString(),
    })),
    // Hatıra kimliği dışarı verilmez; imleç yalnız sıra kaydırmasıdır.
    nextCursor: rows.length > PAGE ? String(offset + PAGE) : null,
  };
}

/** Açılıştan sonra kutu herkese açık mı? (/h/[slug] sayfasındaki bağlantı için) */
export async function isBoxPublic(ctx: Ctx, slug: string): Promise<boolean> {
  if (!isValidSlug(slug) || !unlocked(ctx)) return false;
  const rows = await ctx.db.query("select 1 from boxes where public_slug = $1 and status = 'active' and visibility = 'public'", [slug]);
  return rows.length > 0;
}
