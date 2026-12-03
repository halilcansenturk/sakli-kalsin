import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { parseIdemHeader } from "@/lib/server/idempotency";
import { submitMemory } from "@/lib/server/memories";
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

/** POST /api/boxes/:slug/memories — birleşik hatıra bırak (hesapsız). */
export async function POST(req: NextRequest, rc: RouteContext<"/api/boxes/[slug]/memories">) {
  return handle(async () => {
    assertSameOrigin(req);
    const { slug } = await rc.params;
    const body = await readJson(req);
    const ctx = await requestContext();
    const r = await submitMemory(
      ctx,
      slug,
      await readCookie(visitorCookie()),
      {
        senderName: typeof body.senderName === "string" ? body.senderName : undefined,
        message: typeof body.message === "string" ? body.message : undefined,
        songUrl: typeof body.songUrl === "string" ? body.songUrl : undefined,
        publicConsent: body.publicConsent === true,
      },
      parseIdemHeader(req.headers.get("idempotency-key")),
    );
    const res = json({ editToken: r.editToken, editsRemaining: r.editsRemaining }, 201);
    setSecureCookie(res, senderCookie(slug), r.senderSessionToken, r.senderSessionExpiresAt);
    if (r.visitorToken && r.visitorExpiresAt) setSecureCookie(res, visitorCookie(), r.visitorToken, r.visitorExpiresAt);
    return res;
  });
}
