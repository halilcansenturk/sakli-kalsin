import { NextResponse, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { handle, ownerCookie, readCookie, senderCookie } from "@/lib/server/http";
import { authorizeMedia } from "@/lib/server/media-access";
import { mediaResponse } from "@/lib/server/media-response";

/** Doğrudan depo adresinin ömrü: yavaş mobil bağlantıda indirmeye yeter, paylaşılırsa kısa sürede ölür. */
const SIGNED_READ_SECONDS = 120;

/**
 * GET /api/media/:id?slug=… — özel medya. Yetki ve TARİH KİLİDİ her istekte sunucuda
 * kontrol edilir (bkz. media-access.ts).
 * - Kutu sahibi: kontrolden sonra dosyanın kısa ömürlü imzalı depo adresine yönlendirilir (302).
 *   Açılış gecesi dosya trafiği uygulama sunucusundan geçmez; her istek yine bu uçtan geçtiği için
 *   eski bir adres yeniden kullanılmaz ve kutu silinince/kapanınca erişim bir sonraki istekte kesilir.
 * - Herkese açık sayfa ve gönderici önizlemesi: dosya sunucu üzerinden verilir. Herkese açık içerik
 *   gizlenince erişimin hemen kesilmesi gerekir; imzalı adres bunu süresi dolana kadar geciktirirdi.
 */
export async function GET(req: NextRequest, rc: RouteContext<"/api/media/[id]">) {
  return handle(async () => {
    const { id } = await rc.params;
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    const file = await authorizeMedia(ctx, slug, id, await readCookie(ownerCookie(slug)), await readCookie(senderCookie(slug)));
    if (file.audience === "owner" && ctx.storage.signedReadUrl) {
      const url = await ctx.storage.signedReadUrl(file.path, file.mime, SIGNED_READ_SECONDS);
      if (url) {
        return new NextResponse(null, {
          status: 302,
          headers: {
            Location: new URL(url, req.nextUrl.origin).toString(),
            "Cache-Control": "private, no-store",
            "Referrer-Policy": "no-referrer",
            "X-Robots-Tag": "noindex",
          },
        });
      }
    }
    const data = await ctx.storage.get(file.path);
    if (!data) throw new AppError("not_found");
    return mediaResponse(req, data, file.mime);
  });
}
