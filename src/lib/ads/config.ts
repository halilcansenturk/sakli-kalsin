/**
 * Reklam (Google AdSense) yapılandırması — Bölüm 12.
 * - Varsayılan KAPALI (`ADS_ENABLED` yalnız "true" ise açılır).
 * - Yalnız iki konum: ana sayfa (`home`) ve içeriksiz ayrı başarı sayfası (`success`; sayfa onay sonrası eklenecek).
 * - Gerçek reklam ("live") yalnız production'da, geçerli yayıncı ve slot kimliğiyle yüklenir.
 *   Geliştirme/testte bayrak açılırsa bile gerçek istek yapılmaz; "Reklam" etiketli yer tutucu gösterilir.
 * - Rıza (consent): AdSense "Gizlilik ve mesajlaşma" (Google sertifikalı CMP) panelden yapılandırılır;
 *   reklam betiği bunu kendisi gösterir. Reddedilirse/yüklenmezse slot kendini gizler.
 */
export type AdPlacement = "home" | "success";
export type AdMode = "off" | "placeholder" | "live";
export type AdsConfig = { mode: AdMode; client: string | null; slots: Record<AdPlacement, string | null> };

const CLIENT_RE = /^ca-pub-\d{10,20}$/;
const SLOT_RE = /^\d{6,20}$/;

export function adsConfig(env: Record<string, string | undefined> = process.env): AdsConfig {
  const enabled = env.ADS_ENABLED === "true";
  const client = env.NEXT_PUBLIC_ADSENSE_CLIENT_ID && CLIENT_RE.test(env.NEXT_PUBLIC_ADSENSE_CLIENT_ID) ? env.NEXT_PUBLIC_ADSENSE_CLIENT_ID : null;
  const slot = (v: string | undefined) => (v && SLOT_RE.test(v) ? v : null);
  const slots = { home: slot(env.NEXT_PUBLIC_ADSENSE_HOME_SLOT), success: slot(env.NEXT_PUBLIC_ADSENSE_SUCCESS_SLOT) };
  if (!enabled) return { mode: "off", client: null, slots: { home: null, success: null } };
  if (env.NODE_ENV !== "production" || !client) return { mode: "placeholder", client, slots };
  return { mode: "live", client, slots };
}

/** Reklam betiğinin ihtiyaç duyduğu CSP kaynakları (yalnız live modda, yalnız izinli sayfalarda). */
export const ADS_CSP = {
  script: "https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://fundingchoicesmessages.google.com",
  frame: "https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com https://fundingchoicesmessages.google.com",
  img: "https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://www.google.com https://*.g.doubleclick.net https://*.googlesyndication.com",
  connect: "https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://fundingchoicesmessages.google.com https://*.google.com",
};

/** ads.txt satırı: yalnız yayıncı kimliği varsa ve reklam açıksa. */
export function adsTxt(cfg: AdsConfig): string | null {
  if (cfg.mode === "off" || !cfg.client) return null;
  return `google.com, ${cfg.client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`;
}
