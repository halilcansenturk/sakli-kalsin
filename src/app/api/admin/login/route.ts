import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { loginPassword, normalizeEmail } from "@/lib/server/admin/auth";
import { assertSameOrigin, handle, json, readJson } from "@/lib/server/http";
import { LIMITS, clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST /api/admin/login { email, password } — 1. adım. Başarılıysa TOTP adımı jetonu döner. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const ctx = await requestContext();
    const body = await readJson(req, 1024);
    await rateLimit(ctx, LIMITS.adminLoginIp, clientIp(req));
    await rateLimit(ctx, LIMITS.adminLoginEmail, normalizeEmail(body.email) ?? "invalid");
    return json(await loginPassword(ctx, body.email, body.password));
  });
}
