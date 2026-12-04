import { NextResponse, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { countEvent, parseClientEvent } from "@/lib/server/events";
import { guard } from "@/lib/server/guard";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/events — `{ event, channel? }`; yalnız paylaşım tıklaması ve "kendi kutunu oluştur" geçişi. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const { event, channel } = parseClientEvent(await readJson(req, 256));
    const ctx = await requestContext();
    await guard(ctx, req, { limits: [[LIMITS.event]] });
    await countEvent(ctx, event, channel);
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  });
}
