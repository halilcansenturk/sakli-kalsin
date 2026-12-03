import { adminRoute } from "@/lib/server/admin/route-helpers";
import { listAudit } from "@/lib/server/admin/ops";
import { json } from "@/lib/server/http";

export const GET = adminRoute("super_admin", async (ctx, admin, req) => json(await listAudit(ctx, admin, req.nextUrl.searchParams.get("cursor"))));
