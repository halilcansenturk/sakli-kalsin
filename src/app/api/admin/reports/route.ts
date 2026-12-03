import { adminRoute } from "@/lib/server/admin/route-helpers";
import { listReports } from "@/lib/server/admin/ops";
import { json } from "@/lib/server/http";

/** GET /api/admin/reports?status=&cursor= — şikâyet kuyruğu (içerik yok, yalnız üst veri). */
export const GET = adminRoute("moderator", async (ctx, admin, req) => {
  const sp = req.nextUrl.searchParams;
  return json(await listReports(ctx, admin, sp.get("status"), sp.get("cursor")));
});
