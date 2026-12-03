import type { NextRequest } from "next/server";
import { deleteBox, getOwnerView, setAcceptingMemories } from "@/lib/server/boxes";
import { requestContext } from "@/lib/server/context";
import { setVisibility } from "@/lib/server/public-box";
import { AppError } from "@/lib/server/errors";
import { assertSameOrigin, handle, json, ownerCookie, readCookie, readJson, clearSecureCookie } from "@/lib/server/http";

/** GET /api/owner/box?slug=… — açılıştan önce yalnız adetler, sonra sayfalı hatıralar. */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    const ctx = await requestContext();
    const view = await getOwnerView(ctx, slug, await readCookie(ownerCookie(slug)), req.nextUrl.searchParams.get("cursor"));
    return json(view);
  });
}

/** PATCH /api/owner/box — gönderimi aç/kapat; açılıştan sonra herkese aç/gizle ({ visibility, confirm }). */
export async function PATCH(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    const session = await readCookie(ownerCookie(slug));
    if (body.visibility !== undefined) {
      return json({ sharing: await setVisibility(ctx, slug, session, body.visibility, body.confirm) });
    }
    if (typeof body.acceptingMemories !== "boolean") throw new AppError("invalid_input");
    await setAcceptingMemories(ctx, slug, session, body.acceptingMemories);
    return json({ ok: true });
  });
}

/** DELETE /api/owner/box — kutuyu kalıcı sil. Gövdede `confirm` kutunun slug'ı olmalı. */
export async function DELETE(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    await deleteBox(ctx, slug, await readCookie(ownerCookie(slug)), body.confirm);
    const res = json({ ok: true });
    clearSecureCookie(res, ownerCookie(slug));
    return res;
  });
}
