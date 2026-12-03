import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { verifyEmailToken } from "@/lib/server/email";
import { assertSameOrigin, handle, json, readJson } from "@/lib/server/http";

/** POST /api/email/verify — kullanıcının açık onayıyla doğrulama (bağlantı tarayıcıları GET ile tüketemez). */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const ctx = await requestContext();
    return json(await verifyEmailToken(ctx, body.token));
  });
}
