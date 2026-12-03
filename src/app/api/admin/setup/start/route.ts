import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { startSetup } from "@/lib/server/admin/auth";
import { assertSameOrigin, handle, json, readJson } from "@/lib/server/http";
import { LIMITS, clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST /api/admin/setup/start { token } — davet/ilk kurulum: TOTP anahtarı üretir (henüz kayıt yok). */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const ctx = await requestContext();
    await rateLimit(ctx, LIMITS.adminSetup, clientIp(req));
    const body = await readJson(req, 1024);
    return json(await startSetup(ctx, body.token));
  });
}
