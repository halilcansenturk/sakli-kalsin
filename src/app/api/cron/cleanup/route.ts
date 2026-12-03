import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { assertCron } from "@/lib/server/cron";
import { cleanupEmail, heartbeat } from "@/lib/server/email";
import { handle, json } from "@/lib/server/http";
import { sweepStorage } from "@/lib/server/uploads";

/** Süresi dolan yükleme yetkileri, sahipsiz medya, silme kuyruğu, eski token/oturum ve e-posta işleri. */
async function run(req: NextRequest) {
  return handle(async () => {
    assertCron(req);
    const ctx = await requestContext();
    const storage = await sweepStorage(ctx);
    const email = await cleanupEmail(ctx);
    const old = new Date(ctx.now.getTime() - 7 * 86400_000);
    const s = await ctx.db.query("delete from owner_sessions where expires_at < $1 or revoked_at < $1 returning id", [old]);
    const ss = await ctx.db.query("delete from sender_sessions where expires_at < $1 or revoked_at < $1 returning id", [old]);
    const r = { storageRemaining: storage.remaining, ...email, ownerSessions: s.length, senderSessions: ss.length };
    await heartbeat(ctx, "cleanup", JSON.stringify(r));
    return json(r);
  });
}
export const GET = run;
export const POST = run;
