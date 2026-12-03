import { NextResponse, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { handle, ownerCookie, readCookie, senderCookie } from "@/lib/server/http";
import { authorizeMedia } from "@/lib/server/media-access";

/**
 * GET /api/media/:id?slug=… — özel medya. Yetki ve TARİH KİLİDİ her istekte sunucuda
 * kontrol edilir; yanıt önbelleğe girmez, başka siteye gömülemez, MIME tahmin edilmez.
 * Safari ses oynatımı için Range (206) desteklenir.
 */
export async function GET(req: NextRequest, rc: RouteContext<"/api/media/[id]">) {
  return handle(async () => {
    const { id } = await rc.params;
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    const file = await authorizeMedia(ctx, slug, id, await readCookie(ownerCookie(slug)), await readCookie(senderCookie(slug)));
    const data = await ctx.storage.get(file.path);
    if (!data) throw new AppError("not_found");

    const headers: Record<string, string> = {
      "Content-Type": file.mime,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Disposition": "inline",
      "Accept-Ranges": "bytes",
    };
    const range = req.headers.get("range");
    const m = range?.match(/^bytes=(\d*)-(\d*)$/);
    if (m && (m[1] || m[2])) {
      const size = data.length;
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(size - 1, end);
      if (start > end || start >= size) {
        return new NextResponse(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
      }
      return new NextResponse(new Uint8Array(data.subarray(start, end + 1)), {
        status: 206,
        headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
      });
    }
    return new NextResponse(new Uint8Array(data), { status: 200, headers: { ...headers, "Content-Length": String(data.length) } });
  });
}
