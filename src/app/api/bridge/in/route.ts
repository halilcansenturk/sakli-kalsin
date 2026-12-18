import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { bridgeIn } from "@/lib/server/bridge";
import { assertSameOrigin, handle, json, ownerCookie, readJson, senderCookie, setSecureCookie } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/bridge/in { slug, blob } — eski adresten gelen oturumları bu adreste çereze yazar. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 4096);
    const ctx = await requestContext();
    await guard(ctx, req, { limits: [[LIMITS.tokenExchange]] });
    const r = await bridgeIn(ctx, body.slug, body.blob);
    const res = json({ sender: !!r.sender, owner: !!r.owner });
    if (r.sender) setSecureCookie(res, senderCookie(r.slug), r.sender.token, r.sender.expiresAt);
    if (r.owner) setSecureCookie(res, ownerCookie(r.slug), r.owner.token, r.owner.expiresAt);
    return res;
  });
}
