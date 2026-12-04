import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { assertCron } from "@/lib/server/cron";
import { cleanupEmail, heartbeat } from "@/lib/server/email";
import { handle, json } from "@/lib/server/http";
import { sweepStorage } from "@/lib/server/uploads";
import { cleanupRateLimits } from "@/lib/server/rate-limit";
import { cleanupAdmin } from "@/lib/server/admin/auth";
import { purgeExpiredBoxes } from "@/lib/server/retention";
import { cleanupErrors } from "@/lib/server/monitoring";

/** Saklama süresi dolan kutular, süresi dolan yükleme yetkileri, sahipsiz medya, silme kuyruğu, eski token/oturum ve e-posta işleri. */
async function run(req: NextRequest) {
  return handle(async () => {
    assertCron(req);
    const ctx = await requestContext();
    const retention = await purgeExpiredBoxes(ctx);
    const storage = await sweepStorage(ctx);
    const email = await cleanupEmail(ctx);
    const old = new Date(ctx.now.getTime() - 7 * 86400_000);
    const s = await ctx.db.query("delete from owner_sessions where expires_at < $1 or revoked_at < $1 returning id", [old]);
    const ss = await ctx.db.query("delete from sender_sessions where expires_at < $1 or revoked_at < $1 returning id", [old]);
    const rateLimits = await cleanupRateLimits(ctx);
    await cleanupAdmin(ctx);
    const errors = await cleanupErrors(ctx.db, ctx.now);
    const r = { boxesDeleted: retention.deleted, boxesRemaining: retention.remaining, storageRemaining: storage.remaining, ...email, ownerSessions: s.length, senderSessions: ss.length, rateLimits, errors };
    await heartbeat(ctx, "cleanup", JSON.stringify(r));
    return json(r);
  });
}
export const GET = run;
export const POST = run;

/** 100 e-posta sırayla ~15 sn sürebilir (Faz 7 kapasite ölçümü); platform varsayılanı daha kısa olabilir. */
export const maxDuration = 60;
