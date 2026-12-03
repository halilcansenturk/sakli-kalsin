import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/server/admin/route-helpers";
import { authorizeAdminMedia } from "@/lib/server/admin/ops";
import { AppError } from "@/lib/server/errors";
import { mediaResponse } from "@/lib/server/media-response";

/** GET /api/admin/media/:id?report= — yalnız gerekçeyle görüntülenmiş şikâyetin dosyası. */
export function GET(req: NextRequest, rc: RouteContext<"/api/admin/media/[id]">) {
  return adminRoute("moderator", async (ctx, admin) => {
    const { id } = await rc.params;
    const file = await authorizeAdminMedia(ctx, admin, req.nextUrl.searchParams.get("report"), id);
    const data = await ctx.storage.get(file.path);
    if (!data) throw new AppError("not_found");
    return mediaResponse(req, data, file.mime);
  })(req);
}
