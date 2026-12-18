/**
 * Arama motoru ayarları. Yalnız herkese açık tanıtım sayfaları listelenir; bireysel kutular,
 * gizli bağlantılar, yönetim ve doğrulama sayfaları listelenmez.
 *
 * DİKKAT: /h/ (kutuya hatıra bırakma sayfası) robots.txt ile ENGELLENMEZ: X/WhatsApp önizleme botları
 * robots.txt'ye uyar ve kartı okuyamazdı. Bu sayfalar `noindex` başlığıyla arama dışında tutulur.
 */
export const PUBLIC_PAGES = ["/", "/create", "/privacy", "/terms", "/community-guidelines", "/contact"] as const;

export const DISALLOW = ["/api/", "/box/", "/access/", "/bridge/", "/edit/", "/admin", "/dev/", "/recover", "/verify-email", "/unsubscribe"];

/** Yapılandırılmış site adresi (sondaki / olmadan); yoksa null — uydurma alan adı yazılmaz. */
export function siteOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.hostname === "localhost" ? u.origin : null;
  } catch {
    return null;
  }
}
