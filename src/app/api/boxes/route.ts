import { after, type NextRequest } from "next/server";
import { createBox } from "@/lib/server/boxes";
import { requestContext } from "@/lib/server/context";
import { processOutbox } from "@/lib/server/email";
import { parseIdemHeader } from "@/lib/server/idempotency";
import { assertSameOrigin, handle, json, ownerCookie, readJson, setSecureCookie } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/boxes — kutu oluştur. Gizli sahip tokenı yalnız bu yanıtta bir kez döner. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req);
    const ctx = await requestContext();
    await guard(ctx, req, { human: true, limits: [[LIMITS.createBox]] });
    const created = await createBox(
      ctx,
      {
        displayName: typeof body.displayName === "string" ? body.displayName : "",
        email: typeof body.email === "string" ? body.email : "",
        locale: body.locale === "en" ? "en" : "tr",
      },
      parseIdemHeader(req.headers.get("idempotency-key")),
    );
    // Doğrulama e-postası kuyrukta kalıcıdır; bu yalnız hızlandırma (asıl gönderim cron ile).
    if (typeof body.email === "string" && body.email.trim()) after(() => processOutbox(ctx, 10).catch(() => {}));
    const res = json({ slug: created.slug, ownerToken: created.ownerToken }, 201);
    setSecureCookie(res, ownerCookie(created.slug), created.ownerSessionToken, created.sessionExpiresAt);
    return res;
  });
}
