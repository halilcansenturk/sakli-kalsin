import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { guard } from "@/lib/server/guard";
import { assertSameOrigin, handle, json, ownerCookie, readCookie, readJson } from "@/lib/server/http";
import { LIMITS, clientIp } from "@/lib/server/rate-limit";
import { reportMemoryAsOwner, reportPublicMemory } from "@/lib/server/reports";

/**
 * POST /api/reports — hatıra şikâyeti.
 * - `{ slug, memoryId, reason, details? }`: kutu sahibi (oturum çerezi), açılıştan sonra.
 * - `{ slug, ref, reason, details? }`: herkese açık sayfadan; bot doğrulaması gerekir.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 4096);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    const isPublic = body.ref !== undefined;
    await guard(ctx, req, { human: isPublic, limits: [[LIMITS.report]] });
    const r = isPublic
      ? await reportPublicMemory(ctx, slug, clientIp(req), body)
      : await reportMemoryAsOwner(ctx, slug, await readCookie(ownerCookie(slug)), body);
    return json({ ok: true, created: r.created }, r.created ? 201 : 200);
  });
}
