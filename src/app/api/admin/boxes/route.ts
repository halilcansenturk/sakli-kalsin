import { adminRoute } from "@/lib/server/admin/route-helpers";
import { adminDeleteBox, adminDeleteBoxes, adminReissueEditLink, adminReissueOwnerLink, findBoxesByEmail, listBoxes, setBoxAccepting, setBoxStatus } from "@/lib/server/admin/ops";
import { AppError } from "@/lib/server/errors";
import { json, readJson } from "@/lib/server/http";

export const GET = adminRoute("moderator", async (ctx, admin, req) => {
  const sp = req.nextUrl.searchParams;
  return json(await listBoxes(ctx, admin, { q: sp.get("q") ?? "", status: sp.get("status"), cursor: sp.get("cursor") }));
});

/**
 * E-postayla arama da POST: adres URL'ye (ve erişim loglarına) yazılmaz. { action: "findByEmail", email, cursor? }
 * POST { action: "status" | "accepting" | "delete" | "deleteMany" | "reissueOwnerLink" | "reissueEditLink", senderName?, writtenOn?, keyword?, kind?, slug | slugs[], reason, value?, code? }
 */
export const POST = adminRoute("moderator", async (ctx, admin, req) => {
  const b = await readJson(req, 4096);
  if (b.action === "status") await setBoxStatus(ctx, admin, b.slug, b.value, b.reason);
  else if (b.action === "findByEmail") return json(await findBoxesByEmail(ctx, admin, b.email, b.cursor));
  else if (b.action === "accepting") await setBoxAccepting(ctx, admin, b.slug, b.value, b.reason);
  else if (b.action === "delete") await adminDeleteBox(ctx, admin, b.slug, b.reason, b.code);
  else if (b.action === "reissueEditLink") return json({ ok: true, ...(await adminReissueEditLink(ctx, admin, b.slug, { senderName: b.senderName, writtenOn: b.writtenOn, keyword: b.keyword, kind: b.kind }, b.reason, b.code)) });
  else if (b.action === "reissueOwnerLink") return json({ ok: true, ...(await adminReissueOwnerLink(ctx, admin, b.slug, b.reason, b.code)) });
  else if (b.action === "deleteMany") return json({ ok: true, ...(await adminDeleteBoxes(ctx, admin, b.slugs, b.reason, b.code)) });
  else throw new AppError("invalid_input", { action: "invalid" });
  return json({ ok: true });
});
