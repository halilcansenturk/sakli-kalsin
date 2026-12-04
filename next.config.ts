import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const origin = (u?: string) => {
  try {
    return u ? new URL(u).origin : "";
  } catch {
    return "";
  }
};
const TURNSTILE = "https://challenges.cloudflare.com";
// Supabase Storage'a doğrudan (imzalı URL ile) yükleme yapılır.
const storageOrigin = origin(process.env.SUPABASE_URL);

/**
 * İçerik Güvenliği Politikası. Nonce'suz sürüm: Partial Prerendering/Cache Components ile
 * uyumludur (nonce her isteği dinamik yapardı). Next'in satır içi önyükleme betikleri için
 * 'unsafe-inline' gerekir; yine de dış betikler yalnız izinli kaynaklardan yüklenebilir,
 * sayfa başka sitelerde çerçevelenemez, eklenti/obje ve form yönlendirmesi kapalıdır.
 * AdSense etkinleşince (Faz 6, onay sonrası) yalnız izinli sayfalar için genişletilir.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self' ${TURNSTILE}${storageOrigin ? ` ${storageOrigin}` : ""}${isDev ? " ws:" : ""}`,
  // Arka plan müziği (♪ düğmesi) youtube-nocookie gömülü oynatıcısıyla çalar.
  `frame-src ${TURNSTILE} https://www.youtube-nocookie.com`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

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
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...["/box/:path*", "/access/:path*", "/edit/:path*", "/h/:path*", "/dev/:path*", "/admin", "/admin/:path*", "/api/admin/:path*"].map((source) => ({
        source,
        headers: privateHeaders,
      })),
    ];
  },
};

export default nextConfig;
