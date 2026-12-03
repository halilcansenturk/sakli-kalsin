import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { handle, ownerCookie, readCookie, senderCookie } from "@/lib/server/http";
import { authorizeMedia } from "@/lib/server/media-access";
import { mediaResponse } from "@/lib/server/media-response";

/**
 * GET /api/media/:id?slug=… — özel medya. Yetki ve TARİH KİLİDİ her istekte sunucuda
 * kontrol edilir (bkz. media-access.ts).
 */
export async function GET(req: NextRequest, rc: RouteContext<"/api/media/[id]">) {
  return handle(async () => {
    const { id } = await rc.params;
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    const file = await authorizeMedia(ctx, slug, id, await readCookie(ownerCookie(slug)), await readCookie(senderCookie(slug)));
    const data = await ctx.storage.get(file.path);
    if (!data) throw new AppError("not_found");
    return mediaResponse(req, data, file.mime);
  });
}
