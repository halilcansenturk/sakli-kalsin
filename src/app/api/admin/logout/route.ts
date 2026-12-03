import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { logout } from "@/lib/server/admin/auth";
import { adminCookie, assertSameOrigin, clearSecureCookie, handle, json, readCookie } from "@/lib/server/http";

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req, false);
    await logout(await requestContext(), await readCookie(adminCookie()));
    const res = json({ ok: true });
    clearSecureCookie(res, adminCookie());
    return res;
  });
}
