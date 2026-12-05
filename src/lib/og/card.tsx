import { ImageResponse } from "next/og";
import { brand } from "@/lib/brand";
import type { Locale } from "@/lib/i18n/config";

/** Paylaşım görseli (OG / X kartı): 1200×630, marka, slogan ve kampanya tarihi. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

const C = { night: "#121c24", surface: "#1d2b35", line: "#43515a", cream: "#fff5e6", muted: "#c2ccd0", accent: "#feda75" };

const DATE: Record<Locale, string> = { tr: "1 Ocak 2027 · 00.00", en: "1 January 2027 · 00:00" };

/** Görünen isim kullanıcı girdisidir: kontrol karakterleri atılır, uzunluk sınırlanır. */
export function ogSafeName(name: string): string {
  const clean = name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
  return [...clean].slice(0, 40).join("");
}

export function ogCard({ locale, heading, sub }: { locale: Locale; heading: string; sub: string }): ImageResponse {
  const word = brand.wordmark.replace(/\.$/, "");
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: `radial-gradient(circle at 80% 15%, #2a3d4a 0%, ${C.night} 55%)`,
          color: C.cream,
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", fontSize: 44, fontWeight: 600 }}>
          {word}
          <span style={{ color: C.accent }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: heading.length > 34 ? 64 : 80, lineHeight: 1.1, fontWeight: 600, maxWidth: 1000 }}>
            {heading}
          </div>
          <div style={{ display: "flex", fontSize: 34, color: C.muted, maxWidth: 1000 }}>{sub}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "14px 26px",
              borderRadius: 999,
              border: `2px solid ${C.line}`,
              background: C.surface,
              fontSize: 30,
            }}
          >
            <div style={{ width: 14, height: 14, borderRadius: 999, background: C.accent }} />
            {DATE[locale]}
          </div>
          <div style={{ display: "flex", fontSize: 28, color: C.muted }}>{brand.tagline[locale]}</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}

/** Instagram hikâyesi görseli: 1080×1920 (9:16). Bağlantı Instagram'ın "bağlantı" çıkartmasıyla eklenir. */
export const STORY_SIZE = { width: 1080, height: 1920 };

export function storyCard({ locale, heading, sub, cta }: { locale: Locale; heading: string; sub: string; cta: string }): ImageResponse {
  const word = brand.wordmark.replace(/\.$/, "");
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          textAlign: "center",
          // Üst ve alt boşluklar Instagram'ın profil çubuğu ve yanıt alanının altında kalmasın diye geniş.
          padding: "220px 90px 300px",
          background: `radial-gradient(circle at 50% 30%, #2a3d4a 0%, ${C.night} 60%)`,
          color: C.cream,
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", fontSize: 64, fontWeight: 600 }}>
          {word}
          <span style={{ color: C.accent }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 36 }}>
          <div style={{ display: "flex", fontSize: heading.length > 26 ? 84 : 104, lineHeight: 1.1, fontWeight: 600, maxWidth: 900, justifyContent: "center" }}>
            {heading}
          </div>
          <div style={{ display: "flex", fontSize: 46, lineHeight: 1.3, color: C.muted, maxWidth: 860, justifyContent: "center" }}>{sub}</div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              marginTop: 24,
              padding: "20px 36px",
              borderRadius: 999,
              border: `3px solid ${C.line}`,
              background: C.surface,
              fontSize: 40,
            }}
          >
            <div style={{ width: 18, height: 18, borderRadius: 999, background: C.accent }} />
            {DATE[locale]}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 44, color: C.accent, maxWidth: 860, justifyContent: "center" }}>{cta}</div>
      </div>
    ),
    STORY_SIZE,
  );
}
