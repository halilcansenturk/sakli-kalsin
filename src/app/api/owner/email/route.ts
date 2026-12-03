import { after, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { getOwnerEmail, processOutbox, updateOwnerEmail } from "@/lib/server/email";
import { assertSameOrigin, handle, json, ownerCookie, readCookie, readJson } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** GET /api/owner/email?slug= — sahibin kendi e-posta tercihi (başka hiçbir yerde dönmez). */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    return json({ email: await getOwnerEmail(ctx, slug, await readCookie(ownerCookie(slug))) });
  });
}

/** PATCH /api/owner/email — ekle/değiştir/kaldır, hatırlatma tercihi, doğrulamayı yeniden gönder. */
export async function PATCH(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 2048);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    await guard(ctx, req, { limits: [[LIMITS.emailChange]] });
    const email = await updateOwnerEmail(ctx, slug, await readCookie(ownerCookie(slug)), body);
    // Kuyruk kalıcıdır; bu yalnız hızlandırma. Asıl gönderim cron ile garanti edilir.
    after(() => processOutbox(ctx, 10).catch(() => {}));
    return json({ email });
  });
}
