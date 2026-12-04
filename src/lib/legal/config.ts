import { adsConfig } from "@/lib/ads/config";

/**
 * Yasal sayfaların değişken bilgileri. Veri sorumlusunun kimliği ve destek adresi koda yazılmaz;
 * yayın öncesi ortam değişkeniyle verilir. Boşsa sayfalar bunu açıkça "henüz belirlenmedi" diye gösterir
 * (uydurma ad/adres yazılmaz).
 */
export type LegalInfo = {
  /** Veri sorumlusu (gerçek kişi ya da şirket unvanı). */
  controller: string | null;
  /** Destek ve veri talepleri için e-posta. */
  email: string | null;
  /** Ana sayfada gerçek reklam (AdSense) açık mı? Açıksa gizlilik metni reklam bölümünü içerir. */
  ads: boolean;
};

/** Metinlerin son güncellenme tarihi (içerik değişince güncelle). */
export const LEGAL_UPDATED = "2026-12-04";

export function legalInfo(env: Record<string, string | undefined> = process.env): LegalInfo {
  const ads = adsConfig(env).mode === "live";
  const controller = env.LEGAL_CONTROLLER_NAME?.trim() || null;
  const email = env.SUPPORT_EMAIL?.trim() || null;
  return {
    controller: controller && controller.length <= 120 ? controller : null,
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
    ads,
  };
}
