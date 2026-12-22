import type { NextConfig } from "next";
import { ADS_CSP, adsConfig } from "./src/lib/ads/config";

const isDev = process.env.NODE_ENV !== "production";
const origin = (u?: string) => {
  try {
    return u ? new URL(u).origin : "";
  } catch {
    return "";
  }
};
const TURNSTILE = "https://challenges.cloudflare.com";
// Özel medya deposu (R2 ya da Supabase Storage): tarayıcı imzalı adreslerle doğrudan yükler ve
// kutu sahibi fotoğraf/sesi oradan alır (/api/media yönlendirmesi). CSP yönlendirme hedefini de
// denetlediği için depo kökeni img/media/connect kaynaklarına eklenir.
const r2Account = process.env.R2_ACCOUNT_ID?.trim();
const storageOrigin =
  r2Account && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY
    ? `https://${r2Account}.r2.cloudflarestorage.com`
    : origin(process.env.SUPABASE_URL);
const st = storageOrigin ? ` ${storageOrigin}` : "";

/**
 * İçerik Güvenliği Politikası. Nonce'suz sürüm: Partial Prerendering/Cache Components ile
 * uyumludur (nonce her isteği dinamik yapardı). Next'in satır içi önyükleme betikleri için
 * 'unsafe-inline' gerekir; yine de dış betikler yalnız izinli kaynaklardan yüklenebilir,
 * sayfa başka sitelerde çerçevelenemez, eklenti/obje ve form yönlendirmesi kapalıdır.
 * AdSense gerçek modda açıksa yalnız ana sayfa için genişletilir (buildCsp(true)).
 */
function buildCsp(ads: boolean) {
  const a = (k: keyof typeof ADS_CSP) => (ads ? ` ${ADS_CSP[k]}` : "");
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${TURNSTILE}${a("script")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${st}${a("img")}`,
    `media-src 'self' blob:${st}`,
    "font-src 'self'",
    `connect-src 'self' ${TURNSTILE}${st}${isDev ? " ws:" : ""}${a("connect")}`,
    // Arka plan müziği (♪ düğmesi) youtube-nocookie gömülü oynatıcısıyla çalar.
    `frame-src ${TURNSTILE} https://www.youtube-nocookie.com${a("frame")}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
const csp = buildCsp(false);
// Reklam yalnız ana sayfada; CSP yalnız gerçek reklam açıkken ve yalnız orada genişler.
const adsLive = adsConfig().mode === "live";

/** Temel güvenlik başlıkları; HSTS production'da barındırma katmanında da doğrulanmalı. */
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

/** Özel sayfalar: önbelleğe girmez, indekslenmez, referrer sızdırmaz. */
const privateHeaders = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  // Anı Defteri PDF'ine gömülen yazı tipleri dosyadan okunur; dağıtım paketine dahil edilmeli.
  outputFileTracingIncludes: {
    "/api/owner/memory-book": ["./assets/fonts/*.ttf"],
    "/api/owner/export": ["./assets/fonts/*.ttf"],
  },
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // /teslime: public/teslime/index.html olarak duran tek sayfalık doğum günü hediyesi.
  async rewrites() {
    return { beforeFiles: [{ source: "/teslime", destination: "/teslime/index.html" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...(adsLive ? [{ source: "/", headers: [{ key: "Content-Security-Policy", value: buildCsp(true) }] }] : []),
      ...["/box/:path*", "/access/:path*", "/edit/:path*", "/h/:path*", "/dev/:path*", "/admin", "/admin/:path*", "/api/admin/:path*"].map((source) => ({
        source,
        headers: privateHeaders,
      })),
      { source: "/teslime/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/teslime", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
