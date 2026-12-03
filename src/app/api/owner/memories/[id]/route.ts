import type { NextRequest } from "next/server";
import { deleteMemoryAsOwner } from "@/lib/server/boxes";
import { requestContext } from "@/lib/server/context";
import { assertSameOrigin, handle, json, ownerCookie, readCookie, readJson } from "@/lib/server/http";

/** DELETE /api/owner/memories/:id — açılıştan sonra tek hatırayı sil. */
export async function DELETE(req: NextRequest, rc: RouteContext<"/api/owner/memories/[id]">) {
  return handle(async () => {
    assertSameOrigin(req);
    const { id } = await rc.params;
    const body = await readJson(req, 1024);
    const slug = typeof body.slug === "string" ? body.slug : "";
    const ctx = await requestContext();
    await deleteMemoryAsOwner(ctx, slug, await readCookie(ownerCookie(slug)), id);
    return json({ ok: true });
  });
}
