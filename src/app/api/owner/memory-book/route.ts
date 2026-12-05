import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requestContext } from "@/lib/server/context";
import { openMemoryBook } from "@/lib/server/export";
import { handle, ownerCookie, readCookie } from "@/lib/server/http";

/** GET /api/owner/memory-book?slug= — açılıştan sonra sahibin "Anı Defteri" PDF'i (telefon dostu). */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    const { bytes, filename } = await openMemoryBook(ctx, slug, await readCookie(ownerCookie(slug)));
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
