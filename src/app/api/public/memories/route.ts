import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requestContext } from "@/lib/server/context";
import { getPublicMemories } from "@/lib/server/public-box";
import { handle } from "@/lib/server/http";

/** GET /api/public/memories?slug=&cursor= — herkese açık kutunun izinli hatıraları (sayfalama). */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const sp = req.nextUrl.searchParams;
    const view = await getPublicMemories(await requestContext(), sp.get("slug") ?? "", sp.get("cursor"));
    // Gizlenince anında kapanması için önbelleğe alınmaz.
    return NextResponse.json(view, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  });
}
