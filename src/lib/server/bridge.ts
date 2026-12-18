import "server-only";
import type { Ctx } from "./context";
import { decrypt, encrypt, hmac, looksLikeToken } from "./crypto";
import { AppError } from "./errors";
import { isValidSlug } from "./slug";

/**
 * Alan adı köprüsü (9 Aralık 2026 taşıması).
 *
 * Site sakli-kalsin.vercel.app'ten saklikalsin.com.tr'ye taşındı. Tarayıcı çerezleri adrese bağlı olduğu
 * için eski adreste kutu oluşturan ya da hatıra bırakan kişiyi yeni adres tanımıyordu. Kişi "Beni tanı"ya
 * bastığında eski adresteki /api/bridge/out kendi çerezlerini okur, geçerli oturumları kısa ömürlü ve
 * şifreli bir pakete koyar ve kişiyi yeni adrese URL fragment'ıyla (#) geri gönderir. Fragment sunucuya,
 * günlüklere ya da Referer'a gitmez; yeni adresteki sayfa onu POST ile /api/bridge/in'e verir ve aynı
 * oturumlar yeni adreste çerez olarak yazılır. Yeni oturum ya da yetki üretilmez; yalnız var olan,
 * süresi dolmamış oturum aynen taşınır. Veritabanına yazılmaz.
 */
export const LEGACY_HOST = "sakli-kalsin.vercel.app";
/** Bu tarihten sonra oluşturulan kutularda eski adreste çerez olamaz; düğme gösterilmez. */
export const LEGACY_CUTOVER = new Date("2026-12-10T00:00:00+03:00");
export const BRIDGE_TTL_MS = 5 * 60_000;
const PURPOSE = "domain-bridge-v1";

export type BridgeTarget = "h" | "box";
export const isBridgeTarget = (v: unknown): v is BridgeTarget => v === "h" || v === "box";

type Payload = { p: typeof PURPOSE; slug: string; exp: number; s?: string; o?: string };
export type BridgedSession = { token: string; expiresAt: string };

async function senderExpiry(ctx: Ctx, slug: string, token: string): Promise<Date | null> {
  const [r] = await ctx.db.query<{ expires_at: Date }>(
    `select s.expires_at from sender_sessions s
       join memories m on m.id = s.memory_id
       join boxes b on b.id = m.box_id
      where s.session_hash = $1 and s.revoked_at is null and s.expires_at > $2 and b.public_slug = $3`,
    [hmac(ctx.secrets.sessionSecret, `sender:${token}`), ctx.now, slug],
  );
  return r ? new Date(r.expires_at) : null;
}

async function ownerExpiry(ctx: Ctx, slug: string, token: string): Promise<Date | null> {
  const [r] = await ctx.db.query<{ expires_at: Date }>(
    `select s.expires_at from owner_sessions s
       join boxes b on b.id = s.box_id
      where s.session_hash = $1 and s.revoked_at is null and s.expires_at > $2 and b.public_slug = $3`,
    [hmac(ctx.secrets.sessionSecret, `owner:${token}`), ctx.now, slug],
  );
  return r ? new Date(r.expires_at) : null;
}

/** Eski adreste: geçerli oturumlar varsa şifreli paket, yoksa null. */
export async function bridgeOut(
  ctx: Ctx,
  slug: string,
  senderToken: string | undefined,
  ownerToken: string | undefined,
): Promise<string | null> {
  if (!isValidSlug(slug)) return null;
  const p: Payload = { p: PURPOSE, slug, exp: ctx.now.getTime() + BRIDGE_TTL_MS };
  if (looksLikeToken(senderToken) && (await senderExpiry(ctx, slug, senderToken))) p.s = senderToken;
  if (looksLikeToken(ownerToken) && (await ownerExpiry(ctx, slug, ownerToken))) p.o = ownerToken;
  if (!p.s && !p.o) return null;
  return encrypt(ctx.secrets.sessionSecret, JSON.stringify(p));
}

/** Yeni adreste: paketi açar, oturumların hâlâ geçerli olduğunu yeniden doğrular. */
export async function bridgeIn(
  ctx: Ctx,
  slug: unknown,
  blob: unknown,
): Promise<{ slug: string; sender: BridgedSession | null; owner: BridgedSession | null }> {
  if (typeof slug !== "string" || !isValidSlug(slug) || typeof blob !== "string" || blob.length > 2048) {
    throw new AppError("unauthorized");
  }
  let p: Payload;
  try {
    p = JSON.parse(decrypt(ctx.secrets.sessionSecret, blob)) as Payload;
  } catch {
    throw new AppError("unauthorized");
  }
  if (!p || p.p !== PURPOSE || p.slug !== slug || typeof p.exp !== "number" || p.exp <= ctx.now.getTime()) {
    throw new AppError("unauthorized");
  }
  const sExp = looksLikeToken(p.s) ? await senderExpiry(ctx, slug, p.s) : null;
  const oExp = looksLikeToken(p.o) ? await ownerExpiry(ctx, slug, p.o) : null;
  if (!sExp && !oExp) throw new AppError("unauthorized");
  return {
    slug,
    sender: sExp ? { token: p.s as string, expiresAt: sExp.toISOString() } : null,
    owner: oExp ? { token: p.o as string, expiresAt: oExp.toISOString() } : null,
  };
}

/** Düğme yalnız taşımadan önce oluşturulmuş kutularda anlamlı. */
export async function isLegacyBox(ctx: Ctx, slug: string): Promise<boolean> {
  if (!isValidSlug(slug)) return false;
  const [r] = await ctx.db.query<{ created_at: Date }>("select created_at from boxes where public_slug = $1", [slug]);
  return !!r && new Date(r.created_at) < LEGACY_CUTOVER;
}

/** "Beni tanı" bağlantısı: production'da eski alan adına, geliştirmede aynı sunucuya gider. */
export function bridgeOutUrl(slug: string, to: BridgeTarget): string {
  const base = process.env.NODE_ENV === "production" ? `https://${LEGACY_HOST}` : "";
  return `${base}/api/bridge/out?slug=${encodeURIComponent(slug)}&to=${to}`;
}
