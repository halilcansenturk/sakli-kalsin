import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { requestContext, type Ctx } from "../context";
import { adminCookie, assertSameOrigin, handle, readCookie } from "../http";
import { LIMITS, rateLimit } from "../rate-limit";
import { requireAdmin, type Admin, type Role } from "./auth";

/**
 * Oturumlu yönetici uçları için ortak sarmalayıcı: (POST ise) Origin kontrolü, oturum + rol,
 * yönetici başına hız sınırı. Yanıtlar `json()` ile no-store + noindex döner.
 */
export function adminRoute(min: Role, fn: (ctx: Ctx, admin: Admin, req: NextRequest) => Promise<NextResponse>) {
  return (req: NextRequest) =>
    handle(async () => {
      if (req.method !== "GET") assertSameOrigin(req);
      const ctx = await requestContext();
      const admin = await requireAdmin(ctx, await readCookie(adminCookie()), min);
      await rateLimit(ctx, LIMITS.adminApi, admin.id);
      return fn(ctx, admin, req);
    });
}
