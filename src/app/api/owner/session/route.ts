import type { NextRequest } from "next/server";
import { exchangeOwnerToken } from "@/lib/server/boxes";
import { requestContext } from "@/lib/server/context";
import { assertSameOrigin, handle, json, ownerCookie, readJson, setSecureCookie } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/owner/session — gizli bağlantı tokenını HttpOnly oturum çerezine çevirir. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    await guard(ctx, req, { limits: [[LIMITS.tokenExchange]] });
    const s = await exchangeOwnerToken(ctx, slug, body.token);
    const res = json({ ok: true });
    setSecureCookie(res, ownerCookie(slug), s.sessionToken, s.expiresAt);
    return res;
  });
}
