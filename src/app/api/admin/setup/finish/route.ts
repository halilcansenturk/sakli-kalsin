import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { finishSetup } from "@/lib/server/admin/auth";
import { assertSameOrigin, handle, json, readJson, setAdminCookie } from "@/lib/server/http";
import { LIMITS, clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST /api/admin/setup/finish — şifre + ilk TOTP kodu; hesabı açar ve oturum başlatır. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const ctx = await requestContext();
    await rateLimit(ctx, LIMITS.adminSetup, clientIp(req));
    const s = await finishSetup(ctx, await readJson(req, 2048));
    const res = json({ ok: true, role: s.admin.role });
    setAdminCookie(res, s.token, s.expiresAt);
    return res;
  });
}
