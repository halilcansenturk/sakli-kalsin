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
  /**
   * Saklama sonu (UTC ISO): bu andan sonra kutular, hatıralar ve medya kalıcı olarak silinir.
   * Ürün kararı: açılıştan sonra 90 gün (gizlilik metninde aynı tarih yazar).
   */
  deleteAt: string;
};

/** Açılıştan sonra kutuların sitede kalacağı gün sayısı. */
export const RETENTION_DAYS = 90;
/** Silinmeden kaç gün önce (doğrulanmış ve hatırlatma izni olan adreslere) uyarı gönderilir. */
export const DELETION_WARNING_DAYS = 14;

const plusDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86400_000).toISOString();

const CAMPAIGNS: Record<string, Campaign> = {
  "new-year-2027": {
    key: "new-year-2027",
    timeZone: "Europe/Istanbul",
    // 1 Ocak 2027 00.00 TSİ
    unlockAt: "2026-12-31T21:00:00.000Z",
    submissionsCloseAt: "2026-12-31T21:00:00.000Z",
    // 1 Nisan 2027 00.00 TSİ = açılış + 90 gün
    deleteAt: "2027-03-31T21:00:00.000Z",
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
  devDeleteAt: string | undefined = process.env.DEV_CAMPAIGN_DELETE_AT,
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
    const del = devDeleteAt && !Number.isNaN(Date.parse(devDeleteAt)) ? new Date(devDeleteAt).toISOString() : plusDays(unlock, RETENTION_DAYS);
    if (Date.parse(del) <= Date.parse(unlock)) throw new Error("DEV_CAMPAIGN_DELETE_AT açılıştan sonra olmalı.");
    return {
      key: DEV_CAMPAIGN_KEY,
      timeZone: "Europe/Istanbul",
      unlockAt: unlock,
      submissionsCloseAt: unlock,
      deleteAt: del,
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

/** Saklama süresi doldu mu? (Bu andan sonra kutular silinir.) */
export function isPastRetention(campaign: Campaign, nowMs: number): boolean {
  return nowMs >= Date.parse(campaign.deleteAt);
}

/** Yeni hatıra / düzenleme / yeni kutu hâlâ kabul ediliyor mu? */
export function isAcceptingSubmissions(campaign: Campaign, nowMs: number): boolean {
  return nowMs < Date.parse(campaign.submissionsCloseAt);
}

/**
 * Kampanyanın sunucu saatine göre aşaması:
 * - collecting: kutu oluşturma ve hatıra bırakma açık (açılışa kadar)
 * - opened: kutular açık; yeni kutu/hatıra yok (saklama sonuna kadar)
 * - ended: saklama süresi doldu; kutular silindi
 */
export type CampaignPhase = "collecting" | "opened" | "ended";

export function campaignPhase(campaign: Campaign, nowMs: number): CampaignPhase {
  if (isPastRetention(campaign, nowMs)) return "ended";
  return isAcceptingSubmissions(campaign, nowMs) ? "collecting" : "opened";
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
