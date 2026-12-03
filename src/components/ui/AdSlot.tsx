/**
 * Reklam alanı (Bölüm 12). Yalnızca "home" ve "success" konumlarına izin verilir.
 * ADS_ENABLED=true, client/slot ID ve consent entegrasyonu (Faz 6) olmadan
 * hiçbir şey render etmez — yer tutucu veya gerçek reklam isteği yoktur.
 */
export function AdSlot({ placement }: { placement: "home" | "success" }) {
  const enabled = process.env.ADS_ENABLED === "true";
  if (!enabled) return null;
  // Faz 6: consent + AdSense script yüklemesi burada bağlanacak.
  void placement;
  return null;
}
