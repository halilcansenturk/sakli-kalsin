import { NextResponse, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { LEGACY_HOST, bridgeOut, isBridgeTarget } from "@/lib/server/bridge";
import { handle, ownerCookie, readCookie, senderCookie } from "@/lib/server/http";
import { isValidSlug } from "@/lib/server/slug";

/**
 * GET /api/bridge/out?slug=…&to=h|box — YALNIZ eski adreste (sakli-kalsin.vercel.app) çalışır.
 * O adresteki çerezlerden geçerli oturumları alır ve kişiyi yeni adrese, paket URL fragment'ında olacak
 * şekilde geri gönderir. Hedef her zaman yapılandırılmış site adresidir (açık yönlendirme yok).
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").toLowerCase();
    if (process.env.NODE_ENV === "production" && host !== LEGACY_HOST) {
      return new NextResponse(null, { status: 404 });
    }
    const sp = req.nextUrl.searchParams;
    const slug = sp.get("slug") ?? "";
    const to = sp.get("to");
    if (!isValidSlug(slug) || !isBridgeTarget(to)) return new NextResponse(null, { status: 404 });
    const ctx = await requestContext();
    const site = (ctx.siteUrl ?? req.nextUrl.origin).replace(/\/$/, "");
    const blob = await bridgeOut(ctx, slug, await readCookie(senderCookie(slug)), await readCookie(ownerCookie(slug)));
    const target = blob ? `${site}/bridge/${slug}?to=${to}#${blob}` : `${site}/${to}/${slug}?bridge=none`;
    const res = NextResponse.redirect(target, 303);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  });
}
