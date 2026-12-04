import "server-only";
import { DELETION_WARNING_DAYS, isPastRetention } from "@/lib/campaign";
import { purgeBox } from "./boxes";
import { campaignId, type Ctx } from "./context";
import { flushDeletions } from "./uploads";

/**
 * Saklama süresi (ürün kararı: açılıştan sonra 90 gün, `campaign.deleteAt`).
 * - Silinmeden DELETION_WARNING_DAYS gün önce, doğrulanmış ve hatırlatma izni olan adreslere
 *   tek bir uyarı e-postası kuyruğa alınır (kutu başına bir kez).
 * - `deleteAt` geçince kutular, hatıralar, oturumlar, e-posta kayıtları ve medya kalıcı olarak silinir
 *   (sahibin "kutumu sil" işlemiyle aynı yol). Parça parça yapılır; cron tekrar çağırdıkça biter.
 */

export async function scheduleDeletionWarnings(ctx: Ctx): Promise<number> {
  const now = ctx.now.getTime();
  const del = Date.parse(ctx.campaign.deleteAt);
  if (now < del - DELETION_WARNING_DAYS * 86400_000 || now >= del) return 0;
  const cid = await campaignId(ctx);
  const rows = await ctx.db.query(
    `insert into email_outbox (box_id, kind, dedupe_key, email_version, scheduled_at, next_attempt_at, created_at)
     select b.id, 'deletion_warning', 'delwarn:' || $2 || ':' || b.id, e.email_version, $3, $3, $3
       from boxes b join box_emails e on e.box_id = b.id
      where b.campaign_id = $1 and b.status = 'active' and e.verified_at is not null and e.reminder_opt_in
     on conflict (dedupe_key) do nothing
     returning id`,
    [cid, ctx.campaign.key, ctx.now],
  );
  return rows.length;
}

export async function purgeExpiredBoxes(ctx: Ctx, limit = 100): Promise<{ deleted: number; remaining: boolean }> {
  if (!isPastRetention(ctx.campaign, ctx.now.getTime())) return { deleted: 0, remaining: false };
  const cid = await campaignId(ctx);
  const ids = await ctx.db.query<{ id: string }>("select id from boxes where campaign_id = $1 order by created_at limit $2", [cid, limit + 1]);
  const batch = ids.slice(0, limit);
  const paths: string[] = [];
  for (const { id } of batch) paths.push(...(await ctx.db.tx((q) => purgeBox(q, id))));
  await flushDeletions(ctx, paths);
  return { deleted: batch.length, remaining: ids.length > limit };
}
