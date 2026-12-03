import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { assertSameOrigin, handle, json, readJson } from "@/lib/server/http";
import { getMusicProvider, searchMusic } from "@/lib/server/music";

/**
 * POST /api/music/search — site içi şarkı arama (YouTube Data API, anahtar yalnız sunucuda).
 * POST + Origin kontrolü: başka siteler ortak arama kotasını tüketemez.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const ctx = await requestContext();
    const client = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
    const page = await searchMusic(ctx, getMusicProvider(), { q: body.q, locale: body.locale, pageToken: body.pageToken }, client);
    return json(page);
  });
}
