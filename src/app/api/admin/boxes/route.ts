import { adminRoute } from "@/lib/server/admin/route-helpers";
import { adminDeleteBox, listBoxes, setBoxAccepting, setBoxStatus } from "@/lib/server/admin/ops";
import { AppError } from "@/lib/server/errors";
import { json, readJson } from "@/lib/server/http";

export const GET = adminRoute("moderator", async (ctx, admin, req) => {
  const sp = req.nextUrl.searchParams;
  return json(await listBoxes(ctx, admin, { q: sp.get("q") ?? "", status: sp.get("status"), cursor: sp.get("cursor") }));
});

/** POST { action: "status" | "accepting" | "delete", slug, reason, value?, code? } */
export const POST = adminRoute("moderator", async (ctx, admin, req) => {
  const b = await readJson(req, 2048);
  if (b.action === "status") await setBoxStatus(ctx, admin, b.slug, b.value, b.reason);
  else if (b.action === "accepting") await setBoxAccepting(ctx, admin, b.slug, b.value, b.reason);
  else if (b.action === "delete") await adminDeleteBox(ctx, admin, b.slug, b.reason, b.code);
  else throw new AppError("invalid_input", { action: "invalid" });
  return json({ ok: true });
});
