import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { exchangeSenderToken } from "@/lib/server/memories";
import { assertSameOrigin, handle, json, readJson, senderCookie, setSecureCookie } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/sender/session — gizli düzenleme tokenını yalnız o hatıraya yetkili oturuma çevirir. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    await guard(ctx, req, { limits: [[LIMITS.tokenExchange]] });
    const s = await exchangeSenderToken(ctx, slug, body.token);
    const res = json({ ok: true });
    setSecureCookie(res, senderCookie(slug), s.sessionToken, s.expiresAt);
    return res;
  });
}
