import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { assertSameOrigin, handle, json, readJson } from "@/lib/server/http";
import { createUploadIntent } from "@/lib/server/uploads";
import { guard } from "@/lib/server/guard";
import { LIMITS } from "@/lib/server/rate-limit";

/** POST /api/uploads — tek dosya için kısa ömürlü, tek kullanımlık yükleme yetkisi. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 2048);
    const ctx = await requestContext();
    await guard(ctx, req, { human: true, limits: [[LIMITS.upload]] });
    const r = await createUploadIntent(ctx, { slug: body.slug, kind: body.kind, size: body.size, mime: body.mime });
    return json(r, 201);
  });
}
