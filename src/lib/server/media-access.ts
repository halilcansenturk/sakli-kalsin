import "server-only";
import { accepting, unlocked, type Ctx } from "./context";
import { AppError } from "./errors";
import { isValidSlug, ownerBox } from "./boxes";
import { senderSession } from "./memories";

export type MediaFile = { path: string; mime: string; size: number };

/**
 * Bir medya dosyasını kim okuyabilir:
 * - Kutu sahibi: geçerli sahip oturumu AND kutu aktif AND serverNow >= unlockAt (TARİH KİLİDİ).
 * - Gönderici: yalnız KENDİ hatırasının dosyası, düzenleme açıkken (kendi önizlemesi).
 * Diğer her durumda 404 (varlık bilgisi de sızdırılmaz).
 */
export async function authorizeMedia(
  ctx: Ctx,
  slug: unknown,
  assetId: unknown,
  ownerSessionToken: string | undefined,
  senderSessionToken: string | undefined,
): Promise<MediaFile> {
  if (!isValidSlug(slug) || typeof assetId !== "string" || !/^[0-9a-f-]{36}$/i.test(assetId)) throw new AppError("not_found");
  const [row] = await ctx.db.query<{ path: string; mime: string; size: number; memory_id: string; box_status: string }>(
    `select a.storage_path as path, a.mime_type as mime, a.size_bytes as size, m.id as memory_id, b.status as box_status
       from media_assets a
       join memories m on (m.audio_asset_id = a.id or m.photo_asset_id = a.id) and m.status = 'active'
       join boxes b on b.id = m.box_id and b.id = a.box_id
      where a.id = $1 and b.public_slug = $2`,
    [assetId, slug],
  );
  if (!row || row.box_status !== "active") throw new AppError("not_found");

  if (unlocked(ctx) && (await ownerBox(ctx, slug, ownerSessionToken))) {
    return { path: row.path, mime: row.mime, size: row.size };
  }
  const s = await senderSession(ctx, slug, senderSessionToken, ctx.db);
  if (s && s.memory_id === row.memory_id && s.status === "active" && accepting(ctx)) {
    return { path: row.path, mime: row.mime, size: row.size };
  }
  throw new AppError("not_found");
}
