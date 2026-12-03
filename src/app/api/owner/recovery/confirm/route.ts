import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { confirmRecovery } from "@/lib/server/email";
import { assertSameOrigin, handle, json, ownerCookie, readJson, setSecureCookie } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/owner/recovery/confirm — tek kullanımlık bağlantıyı sahip oturumuna çevirir. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const ctx = await requestContext();
    await guard(ctx, req, { limits: [[LIMITS.tokenExchange]] });
    const r = await confirmRecovery(ctx, body.token);
    const res = json({ slug: r.slug });
    setSecureCookie(res, ownerCookie(r.slug), r.sessionToken, r.expiresAt);
    return res;
  });
}
