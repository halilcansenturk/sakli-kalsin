/**
 * Kampanya zaman kurallarının TEK kaynağı.
 *
 * Bileşenler tarih kopyalamaz; her şey buradan okunur. Faz 2'de aynı değerler
 * `campaigns` tablosuna taşınacak ve sunucu kilidi oradan uygulanacak.
 * Production'da tarihi URL/sorgu parametresiyle değiştirmenin hiçbir yolu yoktur.
 */

export type Campaign = {
  key: string;
  /** IANA saat dilimi (gösterim için). */
  timeZone: string;
  /** Hatıraların açıldığı an (UTC ISO). */
  unlockAt: string;
  /** Yeni hatıra / düzenleme / yeni kutu kapanış anı (UTC ISO). */
  submissionsCloseAt: string;
};

const CAMPAIGNS: Record<string, Campaign> = {
  "new-year-2027": {
    key: "new-year-2027",
    timeZone: "Europe/Istanbul",
    // 1 Ocak 2027 00.00 TSİ
    unlockAt: "2026-12-31T21:00:00.000Z",
    submissionsCloseAt: "2026-12-31T21:00:00.000Z",
  },
};

/**
 * Yalnızca geliştirme/test ortamında kullanılabilen yakın tarihli kampanya.
 * Production build'de seçilemez.
 */
const DEV_CAMPAIGN_KEY = "dev-test";

export const DEFAULT_CAMPAIGN_KEY = "new-year-2027";

export function resolveCampaign(
  key: string | undefined = process.env.CAMPAIGN_KEY,
  env: string | undefined = process.env.NODE_ENV,
  devUnlockAt: string | undefined = process.env.DEV_CAMPAIGN_UNLOCK_AT,
): Campaign {
  const k = key || DEFAULT_CAMPAIGN_KEY;
  if (k === DEV_CAMPAIGN_KEY) {
    if (env === "production") {
      throw new Error("dev-test kampanyası production ortamında kullanılamaz.");
    }
    if (!devUnlockAt || Number.isNaN(Date.parse(devUnlockAt))) {
      throw new Error("dev-test kampanyası için DEV_CAMPAIGN_UNLOCK_AT (ISO tarih) gerekli.");
    }
    const unlock = new Date(devUnlockAt).toISOString();
    return {
      key: DEV_CAMPAIGN_KEY,
      timeZone: "Europe/Istanbul",
      unlockAt: unlock,
      submissionsCloseAt: unlock,
    };
  }
  const c = CAMPAIGNS[k];
  if (!c) throw new Error(`Bilinmeyen kampanya anahtarı: ${k}`);
  return c;
}

/** Sunucu saatine göre kilit açık mı? Eşit an dahil açıktır (T07). */
export function isUnlocked(campaign: Campaign, nowMs: number): boolean {
  return nowMs >= Date.parse(campaign.unlockAt);
}

/** Yeni hatıra / düzenleme / yeni kutu hâlâ kabul ediliyor mu? */
export function isAcceptingSubmissions(campaign: Campaign, nowMs: number): boolean {
  return nowMs < Date.parse(campaign.submissionsCloseAt);
}

export type CountdownParts = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  done: boolean;
};

export function countdownParts(targetMs: number, nowMs: number): CountdownParts {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    done: diff === 0,
  };
}
