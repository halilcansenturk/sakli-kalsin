import "server-only";
import type { NextRequest } from "next/server";
import type { Ctx } from "./context";
import { hmac } from "./crypto";
import { AppError } from "./errors";

/**
 * Kalıcı (veritabanında, tüm sunucu örnekleri arasında ortak) hız sınırı — Bölüm 11.
 * - Sabit pencere, tek atomik `insert … on conflict` ile sayılır (yarış durumu yok).
 * - Anahtar ham IP değildir: `HMAC(SESSION_SECRET, "rl:<kova>:<konu>")` kısaltması.
 * - Sınırlar NAT arkasındaki gerçek kullanıcıları (okul, işyeri, mobil operatör) gereksiz
 *   engellemeyecek kadar geniştir; asıl koruma bot doğrulaması + kutu başı sınırlardır.
 * Sayılar başlangıç önerisidir ve ürün sahibinin onayıyla ayarlanabilir.
 */
export type Limit = { bucket: string; max: number; windowMs: number };

const H = 3600_000;
const M = 60_000;

export const LIMITS = {
  /** Kutu oluşturma: ağ adresi başına saatte 10. */
  createBox: { bucket: "box_create", max: 10, windowMs: H },
  /** Hatıra bırakma: ağ adresi başına saatte 30 (aynı Wi-Fi'deki arkadaş grubu sığar). */
  submitIp: { bucket: "mem_ip", max: 30, windowMs: H },
  /** Tek kutuya hatıra yağmuru: kutu başına 10 dakikada 40. */
  submitBox: { bucket: "mem_box", max: 40, windowMs: 10 * M },
  /** Yükleme yetkisi (maliyet oluşturur): ağ adresi başına saatte 40. */
  upload: { bucket: "upload_ip", max: 40, windowMs: H },
  /** Düzenleme: ağ adresi başına saatte 60. */
  edit: { bucket: "edit_ip", max: 60, windowMs: H },
  /** Gizli bağlantıyı oturuma çevirme (tahmin denemelerine karşı): 10 dakikada 30. */
  tokenExchange: { bucket: "token_ip", max: 30, windowMs: 10 * M },
  /** Erişim kurtarma isteği (e-posta gönderir): ağ adresi başına saatte 5. */
  recovery: { bucket: "recovery_ip", max: 5, windowMs: H },
  /** E-posta değiştirme/yeniden doğrulama (e-posta gönderir): saatte 10. */
  emailChange: { bucket: "email_ip", max: 10, windowMs: H },
  /** Şikâyet: ağ adresi başına saatte 20. */
  report: { bucket: "report_ip", max: 20, windowMs: H },
  /** Bot doğrulaması: ağ adresi başına 10 dakikada 30. */
  human: { bucket: "human_ip", max: 30, windowMs: 10 * M },
  /** Şarkı arama: ağ adresi başına 10 dakikada 30 (ortak günlük kota ayrıca vardır). */
  event: { bucket: "event_ip", max: 60, windowMs: 10 * M },
  /** Yönetici girişi: ağ adresi başına 10 dakikada 10, e-posta başına saatte 20. */
  adminLoginIp: { bucket: "adm_login_ip", max: 10, windowMs: 10 * M },
  adminLoginEmail: { bucket: "adm_login_mail", max: 20, windowMs: H },
  /** Yönetici kurulum/davet jetonu denemeleri. */
  adminSetup: { bucket: "adm_setup_ip", max: 20, windowMs: H },
  /** Oturumlu yönetici işlemleri: yönetici başına 10 dakikada 300. */
  adminApi: { bucket: "adm_api", max: 300, windowMs: 10 * M },
  /** ZIP: kutu başına 10 dakikada 3. */
  exportBox: { bucket: "export_box", max: 3, windowMs: 10 * M },
  /** Anı Defteri (PDF): kutu başına 10 dakikada 5 (bellekte üretilir). */
  memoryBook: { bucket: "memory_book", max: 5, windowMs: 10 * M },
} as const satisfies Record<string, Limit>;

export function limitKey(ctx: Ctx, bucket: string, subject: string): string {
  return hmac(ctx.secrets.sessionSecret, `rl:${bucket}:${subject}`).slice(0, 32);
}

/** Sayar; sınır aşılırsa `too_many_requests` (429) fırlatır. */
export async function rateLimit(ctx: Ctx, limit: Limit, subject: string): Promise<void> {
  const t = ctx.now.getTime();
  const windowStart = new Date(t - (t % limit.windowMs));
  const [row] = await ctx.db.query<{ count: number }>(
    `insert into rate_limits (bucket, key, window_start, count) values ($1, $2, $3, 1)
     on conflict (bucket, key) do update
       set count = case when rate_limits.window_start = excluded.window_start then rate_limits.count + 1 else 1 end,
           window_start = excluded.window_start
     returning count`,
    [limit.bucket, limitKey(ctx, limit.bucket, subject), windowStart],
  );
  if (row.count > limit.max) throw new AppError("too_many_requests");
}

/** Biten pencereleri siler (temizlik işi). En uzun pencere 1 saat; 1 gün güvenli pay. */
export async function cleanupRateLimits(ctx: Ctx): Promise<number> {
  const rows = await ctx.db.query("delete from rate_limits where window_start < $1 returning 1", [new Date(ctx.now.getTime() - 86400_000)]);
  return rows.length;
}

/**
 * İstemcinin ağ adresi. Vercel'de `x-forwarded-for` platform tarafından yazılır (istemci
 * sahteleyemez); başka bir barındırmada güvenilir proxy yapılandırması doğrulanmalıdır.
 * Yalnız hız sınırı/bot doğrulaması için kullanılır, saklanmaz ve loglanmaz.
 */
export function clientIp(req: NextRequest): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || "unknown";
}
