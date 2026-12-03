import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requestContext } from "@/lib/server/context";
import { openExport } from "@/lib/server/export";
import { handle, ownerCookie, readCookie } from "@/lib/server/http";

/** GET /api/owner/export?slug= — açılıştan sonra sahibin tüm hatıraları, akış halinde ZIP. */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    const { stream, filename } = await openExport(ctx, slug, await readCookie(ownerCookie(slug)));
    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
