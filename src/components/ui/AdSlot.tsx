import { adsConfig, type AdPlacement } from "@/lib/ads/config";
import { AdUnit, AdPlaceholder } from "./AdUnit";

/**
 * Reklam alanı (Bölüm 12). Yalnız "home" ve "success" konumları.
 * Kapalıyken HİÇBİR şey render etmez. Gizli bağlantı, hatıra içeriği veya oturum verisi gösteren
 * sayfalarda kullanılmamalıdır (başarı slotu yalnız içeriksiz ayrı bir sayfada).
 */
export function AdSlot({ placement }: { placement: AdPlacement }) {
  const cfg = adsConfig();
  if (cfg.mode === "off") return null;
  const slot = cfg.slots[placement];
  if (cfg.mode === "placeholder") return <AdPlaceholder />;
  if (!cfg.client || !slot) return null;
  return <AdUnit client={cfg.client} slot={slot} />;
}
