import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { assertCron } from "@/lib/server/cron";
import { heartbeat, processOutbox } from "@/lib/server/email";
import { handle, json } from "@/lib/server/http";
import { scheduleDeletionWarnings } from "@/lib/server/retention";

/** E-posta kuyruğunu işler (doğrulama, kurtarma, açılış hatırlatması, silme uyarısı). Tekrar çağrı güvenlidir. */
async function run(req: NextRequest) {
  return handle(async () => {
    assertCron(req);
    const ctx = await requestContext();
    const deletionWarnings = await scheduleDeletionWarnings(ctx);
    const r = { deletionWarnings, ...(await processOutbox(ctx, 100)) };
    await heartbeat(ctx, "reminders", JSON.stringify(r));
    return json(r);
  });
}
export const GET = run;
export const POST = run;

/** 100 e-posta sırayla ~15 sn sürebilir (Faz 7 kapasite ölçümü); platform varsayılanı daha kısa olabilir. */
export const maxDuration = 60;
