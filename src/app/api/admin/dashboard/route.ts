import { adminRoute } from "@/lib/server/admin/route-helpers";
import { getDashboard } from "@/lib/server/admin/ops";
import { json } from "@/lib/server/http";

export const GET = adminRoute("viewer", async (ctx, admin) => json(await getDashboard(ctx, admin)));
