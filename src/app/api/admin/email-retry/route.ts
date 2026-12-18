import { after } from "next/server";
import { adminRoute } from "@/lib/server/admin/route-helpers";
import { adminRetryFailedEmails } from "@/lib/server/admin/ops";
import { processOutbox } from "@/lib/server/email";
import { json, readJson } from "@/lib/server/http";

/** POST { reason } — başarısız e-postaları yeniden kuyruğa alır ve hemen göndermeye başlar (yalnız super_admin). */
export const POST = adminRoute("super_admin", async (ctx, admin, req) => {
  const b = await readJson(req, 2048);
  const r = await adminRetryFailedEmails(ctx, admin, b.reason);
  if (r.requeued) after(() => processOutbox(ctx, 100).catch(() => {}));
  return json(r);
});
