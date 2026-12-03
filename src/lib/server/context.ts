import "server-only";
import { io } from "next/cache";
import type { Campaign } from "@/lib/campaign";
import { isAcceptingSubmissions, isUnlocked, resolveCampaign } from "@/lib/campaign";
import type { Db, Queryable } from "./db";
import { getDb } from "./db";
import type { Secrets } from "./secrets";
import { getSecrets } from "./secrets";
import type { Storage } from "./storage";
import { getStorage } from "./storage";
import type { Mailer } from "./mail";
import { getMailer, getSiteUrl } from "./mail";

/**
 * Servis bağlamı. Saat (`now`) dışarıdan verilir: production'da sunucu saati,
 * testlerde enjekte edilen sabit saat. Production saatini değiştiren URL/parametre yoktur.
 */
export type Ctx = {
  db: Db;
  now: Date;
  campaign: Campaign;
  secrets: Secrets;
  storage: Storage;
  mailer: Mailer;
  /** E-posta bağlantıları için site kökü; production'da yapılandırılmamışsa null. */
  siteUrl: string | null;
};

export async function requestContext(): Promise<Ctx> {
  // Cache Components: zaman isteğe özgüdür; prerender sırasında askıya alınır (Suspense içinde).
  await io();
  return {
    db: await getDb(),
    now: new Date(),
    campaign: resolveCampaign(),
    secrets: getSecrets(),
    storage: await getStorage(),
    mailer: getMailer(),
    siteUrl: getSiteUrl(),
  };
}

export const unlocked = (ctx: Ctx) => isUnlocked(ctx.campaign, ctx.now.getTime());
export const accepting = (ctx: Ctx) => isAcceptingSubmissions(ctx.campaign, ctx.now.getTime());

const campaignIds = new WeakMap<Db, Map<string, string>>();

/** Koddaki kampanya yapılandırmasını (tek kaynak) veritabanına yansıtır ve id'sini döner. */
export async function campaignId(ctx: Ctx, q: Queryable = ctx.db): Promise<string> {
  let m = campaignIds.get(ctx.db);
  if (!m) campaignIds.set(ctx.db, (m = new Map()));
  const hit = m.get(ctx.campaign.key);
  if (hit) return hit;
  const [row] = await q.query<{ id: string }>(
    `insert into campaigns (key, unlock_at, submissions_close_at) values ($1, $2, $3)
     on conflict (key) do update set unlock_at = excluded.unlock_at, submissions_close_at = excluded.submissions_close_at
     returning id`,
    [ctx.campaign.key, ctx.campaign.unlockAt, ctx.campaign.submissionsCloseAt],
  );
  m.set(ctx.campaign.key, row.id);
  return row.id;
}
