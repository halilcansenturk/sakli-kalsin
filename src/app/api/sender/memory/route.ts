import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { parseIdemHeader } from "@/lib/server/idempotency";
import { deleteOwnMemory, editMemory, getSenderView, withdrawConsent } from "@/lib/server/memories";
import { assertSameOrigin, handle, json, readCookie, readJson, senderCookie } from "@/lib/server/http";

/** GET /api/sender/memory?slug=… — yalnız kendi hatırası ve kalan hak (kapanışa kadar). */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    return json(await getSenderView(ctx, slug, await readCookie(senderCookie(slug))));
  });
}

/** PATCH /api/sender/memory — atomik düzenleme (5 hak, version, idempotency). */
export async function PATCH(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    const token = await readCookie(senderCookie(slug));
    if (body.action === "withdraw_consent") {
      await withdrawConsent(ctx, slug, token);
      return json({ ok: true });
    }
    const m = (body.memory ?? {}) as Record<string, unknown>;
    if (typeof m !== "object") throw new AppError("invalid_input");
    const r = await editMemory(
      ctx,
      slug,
      token,
      {
        expectedVersion: body.expectedVersion,
        memory: {
          senderName: typeof m.senderName === "string" ? m.senderName : undefined,
          message: typeof m.message === "string" ? m.message : undefined,
          songUrl: typeof m.songUrl === "string" ? m.songUrl : undefined,
          publicConsent: m.publicConsent === true,
        },
      },
      parseIdemHeader(req.headers.get("idempotency-key")),
    );
    return json(r);
  });
}

/** DELETE /api/sender/memory — gönderici kendi hatırasını siler (gizlilik hakkı, her zaman). */
export async function DELETE(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    await deleteOwnMemory(ctx, slug, await readCookie(senderCookie(slug)));
    return json({ ok: true });
  });
}
