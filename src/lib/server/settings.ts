import "server-only";
import type { Ctx } from "./context";
import type { Queryable } from "./db";
import { AppError } from "./errors";

/**
 * Global işletme anahtarları (yönetici paneli → Kampanya). Varsayılan: hepsi kapalı (normal çalışma).
 * Kota/maliyet sınırı veya saldırı anında yeni kabul durdurulur; mevcut kutular okunmaya devam eder.
 * Açılış/kapanış tarihi buradan DEĞİŞTİRİLEMEZ (kampanya yapılandırması koddadır).
 */
export const SETTING_KEYS = ["creation_paused", "submissions_paused", "uploads_paused"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export type Settings = Record<SettingKey, boolean>;

export async function getSettings(q: Queryable): Promise<Settings> {
  const rows = await q.query<{ key: SettingKey; value: boolean }>("select key, value from site_settings");
  const out = Object.fromEntries(SETTING_KEYS.map((k) => [k, false])) as Settings;
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function assertNotPaused(ctx: Ctx, key: SettingKey, q: Queryable = ctx.db) {
  const [r] = await q.query<{ value: boolean }>("select value from site_settings where key = $1", [key]);
  if (r?.value) throw new AppError("paused");
}
