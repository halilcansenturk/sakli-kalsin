import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { confirmRecovery } from "@/lib/server/email";
import { assertSameOrigin, handle, json, ownerCookie, readJson, setSecureCookie } from "@/lib/server/http";

/** POST /api/owner/recovery/confirm — tek kullanımlık bağlantıyı sahip oturumuna çevirir. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const ctx = await requestContext();
    const r = await confirmRecovery(ctx, body.token);
    const res = json({ slug: r.slug });
    setSecureCookie(res, ownerCookie(r.slug), r.sessionToken, r.expiresAt);
    return res;
  });
}
