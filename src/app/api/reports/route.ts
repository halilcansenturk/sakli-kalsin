import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { assertSameOrigin, handle, json, ownerCookie, readCookie, readJson } from "@/lib/server/http";
import { reportMemoryAsOwner } from "@/lib/server/reports";

/**
 * POST /api/reports — açılıştan sonra kutu sahibinin hatıra şikâyeti.
 * Herkese açık sayfadan şikâyet, public görünümle birlikte (Faz 5) eklenecek.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 4096);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    const r = await reportMemoryAsOwner(ctx, slug, await readCookie(ownerCookie(slug)), body);
    return json({ ok: true, created: r.created }, r.created ? 201 : 200);
  });
}
