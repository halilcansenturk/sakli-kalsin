import "server-only";
import { randomBytes } from "node:crypto";
import type { Ctx } from "./context";
import { hmac, safeEqual } from "./crypto";
import { AppError } from "./errors";

/**
 * Bot koruması: Cloudflare Turnstile (Bölüm 11).
 *
 * Akış: tarayıcı Turnstile jetonunu bir kez `POST /api/human`'a gönderir; sunucu jetonu
 * Cloudflare'de doğrular ve 30 dakikalık, imzalı, HttpOnly bir "insan doğrulandı" çerezi
 * verir. Kutu oluşturma, hatıra bırakma, yükleme, kurtarma ve herkese açık şikâyet bu
 * çerezi ister. Böylece bir formda birden çok istek olsa da kullanıcı tek doğrulama görür.
 *
 * - Yapılandırma: `BOT_CHALLENGE_SECRET` (sunucu) + `NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY` (tarayıcı).
 * - Production'da zorunludur: anahtar yoksa korunan istekler REDDEDİLİR (güvenli varsayılan).
 * - Geliştirme/testte anahtar yoksa kapalıdır (açıkça loglanır); gerçek Cloudflare isteği gitmez.
 * - Jeton ve ağ adresi saklanmaz/loglanmaz.
 */

export const HUMAN_PASS_MS = 30 * 60_000;
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const CHALLENGE_ACTION = "human";

export type BotConfig = { secret: string | null; required: boolean };

export function botConfig(env: Record<string, string | undefined> = process.env): BotConfig {
  const secret = env.BOT_CHALLENGE_SECRET?.trim() || null;
  return { secret, required: !!secret || env.NODE_ENV === "production" };
}

let warned = false;
function warnDisabled() {
  if (warned) return;
  warned = true;
  console.warn("[sakli-kalsin] GELİŞTİRME MODU: BOT_CHALLENGE_SECRET yok, bot doğrulaması kapalı.");
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Turnstile jetonunu doğrular. Ağ/servis hatasında `bot_unavailable` (güvenli tarafta kalır). */
export async function verifyChallenge(cfg: BotConfig, token: unknown, ip: string, fetchImpl: FetchLike = fetch): Promise<void> {
  if (!cfg.secret) throw new AppError("bot_unavailable");
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) throw new AppError("human_required");
  let data: { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
  try {
    const res = await fetchImpl(VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: cfg.secret, response: token, ...(ip !== "unknown" ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    data = (await res.json()) as typeof data;
  } catch {
    throw new AppError("bot_unavailable");
  }
  const ok = data.success === true && (data.action === undefined || data.action === CHALLENGE_ACTION);
  if (!ok) {
    // Jeton/IP loglanmaz; yalnız Cloudflare'in hata kodları ve sonuç alanları (teşhis için).
    console.warn("[sakli-kalsin] Turnstile doğrulaması reddedildi", {
      errors: data["error-codes"] ?? [],
      action: data.action ?? null,
      hostname: data.hostname ?? null,
    });
    throw new AppError("human_required");
  }
}

/** İmzalı geçiş değeri: `<bitiş ms>.<rastgele>.<imza>`; sunucuda durum tutmaz. */
export function issueHumanPass(ctx: Ctx): { value: string; expires: Date } {
  const exp = ctx.now.getTime() + HUMAN_PASS_MS;
  const body = `${exp}.${randomBytes(9).toString("base64url")}`;
  return { value: `${body}.${hmac(ctx.secrets.sessionSecret, `human:${body}`).slice(0, 43)}`, expires: new Date(exp) };
}

export function validHumanPass(ctx: Ctx, value: string | undefined): boolean {
  if (!value || value.length > 120) return false;
  const m = /^(\d{13})\.([A-Za-z0-9_-]{12})\.([0-9a-f]{43})$/.exec(value);
  if (!m) return false;
  const exp = Number(m[1]);
  if (!(exp > ctx.now.getTime()) || exp - ctx.now.getTime() > HUMAN_PASS_MS) return false;
  return safeEqual(m[3], hmac(ctx.secrets.sessionSecret, `human:${m[1]}.${m[2]}`).slice(0, 43));
}

/** Korunan uçlar: geçerli geçiş çerezi yoksa `human_required` (403). */
export function requireHuman(ctx: Ctx, passCookie: string | undefined, cfg: BotConfig = botConfig()): void {
  if (!cfg.required) {
    warnDisabled();
    return;
  }
  if (!cfg.secret) throw new AppError("bot_unavailable");
  if (!validHumanPass(ctx, passCookie)) throw new AppError("human_required");
}
