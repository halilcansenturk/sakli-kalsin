import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { assertSameOrigin, handle, json } from "@/lib/server/http";
import { MEDIA_LIMITS } from "@/lib/server/media";
import { isInProcessStorage } from "@/lib/server/storage";
import { receiveLocalUpload } from "@/lib/server/uploads";

/**
 * PUT /api/uploads/:id — YALNIZ yerel geliştirme deposu için. Production'da (Supabase)
 * tarayıcı doğrudan imzalı yükleme adresine yükler ve bu uç nokta 404 döner.
 */
export async function PUT(req: NextRequest, rc: RouteContext<"/api/uploads/[id]">) {
  return handle(async () => {
    assertSameOrigin(req, false);
    const { id } = await rc.params;
    const ctx = await requestContext();
    if (!isInProcessStorage(ctx.storage)) throw new AppError("not_found");
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MEDIA_LIMITS.audio.maxBytes) throw new AppError("payload_too_large");
    const data = Buffer.from(await req.arrayBuffer());
    await receiveLocalUpload(ctx, id, req.headers.get("x-upload-token"), data);
    return json({ ok: true });
  });
}
