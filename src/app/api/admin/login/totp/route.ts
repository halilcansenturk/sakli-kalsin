import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { loginTotp } from "@/lib/server/admin/auth";
import { assertSameOrigin, handle, json, readJson, setAdminCookie } from "@/lib/server/http";
import { LIMITS, clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST /api/admin/login/totp { challenge, code } — 2. adım; oturum çerezi verir. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const ctx = await requestContext();
    await rateLimit(ctx, LIMITS.adminLoginIp, clientIp(req));
    const body = await readJson(req, 1024);
    const s = await loginTotp(ctx, body.challenge, body.code);
    const res = json({ ok: true, role: s.admin.role });
    setAdminCookie(res, s.token, s.expiresAt);
    return res;
  });
}
