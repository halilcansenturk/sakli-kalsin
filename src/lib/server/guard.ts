import "server-only";
import type { NextRequest } from "next/server";
import { requireHuman } from "./bot";
import type { Ctx } from "./context";
import { humanCookie, readCookie } from "./http";
import { clientIp, rateLimit, type Limit } from "./rate-limit";

/**
 * Herkese açık uçların ortak koruması: önce bot doğrulaması (geçiş çerezi), sonra hız sınırları.
 * `limits` öğesi `[sınır]` (konu = istemci ağ adresi) veya `[sınır, konu]` (örn. kutu kısa adı).
 */
export async function guard(ctx: Ctx, req: NextRequest, opts: { human?: boolean; limits?: [Limit, string?][] }) {
  if (opts.human) requireHuman(ctx, await readCookie(humanCookie()));
  const ip = clientIp(req);
  for (const [limit, subject] of opts.limits ?? []) await rateLimit(ctx, limit, subject ?? ip);
}
