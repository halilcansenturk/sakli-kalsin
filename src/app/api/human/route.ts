import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { botConfig, issueHumanPass, verifyChallenge } from "@/lib/server/bot";
import { assertSameOrigin, handle, humanCookie, json, readJson, setSecureCookie } from "@/lib/server/http";
import { LIMITS, clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST /api/human — Turnstile jetonunu doğrular, 30 dk'lık imzalı geçiş çerezi verir. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const ctx = await requestContext();
    const ip = clientIp(req);
    await rateLimit(ctx, LIMITS.human, ip);
    const cfg = botConfig();
    if (!cfg.required) return json({ ok: true, required: false });
    const body = await readJson(req, 4096);
    await verifyChallenge(cfg, body.token, ip);
    const pass = issueHumanPass(ctx);
    const res = json({ ok: true, required: true, expiresAt: pass.expires.toISOString() });
    setSecureCookie(res, humanCookie(), pass.value, pass.expires);
    return res;
  });
}
