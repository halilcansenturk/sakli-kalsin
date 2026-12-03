import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { AppError } from "./errors";

export const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

const isProd = () => process.env.NODE_ENV === "production";

/** Üretimde `__Host-` öneki: yalnız Secure, Path=/ ve alan adı belirtilmeden ayarlanabilir. */
export function cookieName(base: string): string {
  return isProd() ? `__Host-${base}` : base;
}

export const ownerCookie = (slug: string) => cookieName(`sk_o_${slug}`);
export const senderCookie = (slug: string) => cookieName(`sk_e_${slug}`);
export const visitorCookie = () => cookieName("sk_v");
export const humanCookie = () => cookieName("sk_h");
export const adminCookie = () => cookieName("sk_adm");

/** Yönetici oturumu: SameSite=Strict (başka siteden gelen hiçbir istekte gönderilmez). */
export function setAdminCookie(res: NextResponse, value: string, expires: Date) {
  res.cookies.set(adminCookie(), value, { httpOnly: true, secure: isProd(), sameSite: "strict", path: "/", expires });
}

export async function readCookie(name: string): Promise<string | undefined> {
  return (await cookies()).get(name)?.value;
}

export function setSecureCookie(res: NextResponse, name: string, value: string, expires: Date | string) {
  res.cookies.set(name, value, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
}

/** __Host- önekli çerezler yalnız Secure + Path=/ ile silinebilir. */
export function clearSecureCookie(res: NextResponse, name: string) {
  res.cookies.set(name, "", { httpOnly: true, secure: isProd(), sameSite: "lax", path: "/", maxAge: 0 });
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

/**
 * Durum değiştiren isteklerde CSRF koruması: Origin başlığı sitenin kendisi olmalı
 * ve gövde JSON olmalı (basit form gönderimleriyle tetiklenemez).
 */
export function assertSameOrigin(req: NextRequest, requireJson = true) {
  const origin = req.headers.get("origin");
  const allowed = new Set([new URL(req.url).origin]);
  if (process.env.NEXT_PUBLIC_SITE_URL) allowed.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).origin);
  if (!origin || !allowed.has(origin)) throw new AppError("forbidden_origin");
  if (requireJson && !(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    throw new AppError("unsupported_media_type");
  }
}

export async function readJson(req: NextRequest, maxBytes = 16 * 1024): Promise<Record<string, unknown>> {
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes * 4) throw new AppError("invalid_input", { body: "too_large" });
  let text: string;
  try {
    // Bozuk kodlanmış (UTF-8 olmayan) gövde sessizce "�" ile kaydedilmez, reddedilir.
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    throw new AppError("invalid_input", { body: "invalid_encoding" });
  }
  if (text.length > maxBytes) throw new AppError("invalid_input", { body: "too_large" });
  try {
    const v = JSON.parse(text || "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new AppError("invalid_input", { body: "invalid_json" });
  }
}

/** Hataları koda çevirir; beklenmeyen hatalarda iç ayrıntı veya kişisel veri sızdırmaz. */
export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (e) {
    // Next'in iç sinyalleri (prerender ertelemesi, yönlendirme vb.) hata değildir; geri fırlatılır.
    unstable_rethrow(e);
    if (e instanceof AppError) {
      return json({ error: e.code, ...(e.details ? { fields: e.details } : {}) }, e.status);
    }
    // Üretimde yalnız hata türü loglanır (istek gövdesi, token veya içerik asla).
    if (isProd()) console.error("[api] beklenmeyen hata:", e instanceof Error ? e.name : "unknown");
    else console.error("[api] beklenmeyen hata:", e);
    return json({ error: "internal" }, 500);
  }
}
