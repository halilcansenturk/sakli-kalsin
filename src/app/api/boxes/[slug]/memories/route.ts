import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { parseIdemHeader } from "@/lib/server/idempotency";
import { submitMemory } from "@/lib/server/memories";
import { pickMemoryInput } from "@/lib/validation/memory";
import {
  assertSameOrigin,
  handle,
  json,
  readCookie,
  readJson,
  senderCookie,
  setSecureCookie,
  visitorCookie,
} from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/boxes/:slug/memories — birleşik hatıra bırak (hesapsız). */
export async function POST(req: NextRequest, rc: RouteContext<"/api/boxes/[slug]/memories">) {
  return handle(async () => {
    assertSameOrigin(req);
    const { slug } = await rc.params;
    const body = await readJson(req);
    const ctx = await requestContext();
    await guard(ctx, req, { human: true, limits: [[LIMITS.submitIp], [LIMITS.submitBox, slug]] });
    const r = await submitMemory(
      ctx,
      slug,
      await readCookie(visitorCookie()),
      pickMemoryInput(body),
      parseIdemHeader(req.headers.get("idempotency-key")),
    );
    const res = json({ editToken: r.editToken, editsRemaining: r.editsRemaining }, 201);
    setSecureCookie(res, senderCookie(slug), r.senderSessionToken, r.senderSessionExpiresAt);
    if (r.visitorToken && r.visitorExpiresAt) setSecureCookie(res, visitorCookie(), r.visitorToken, r.visitorExpiresAt);
    return res;
  });
}
