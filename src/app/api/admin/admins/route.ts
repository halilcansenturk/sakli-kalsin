import { adminRoute } from "@/lib/server/admin/route-helpers";
import { createInvite } from "@/lib/server/admin/auth";
import { listAdmins, revokeInvite, setAdminDisabled, setAdminRole } from "@/lib/server/admin/ops";
import { AppError } from "@/lib/server/errors";
import { json, readJson } from "@/lib/server/http";

export const GET = adminRoute("super_admin", async (ctx, admin) => json(await listAdmins(ctx, admin)));

/** POST { action: "invite" | "role" | "disable" | "enable" | "revokeInvite", ... } */
export const POST = adminRoute("super_admin", async (ctx, admin, req) => {
  const b = await readJson(req, 2048);
  if (b.action === "invite") {
    const inv = await createInvite(ctx, admin, b.email, b.role);
    // Davet bağlantısı yalnız bu yanıtta bir kez döner; jeton URL parçasında (sunucuya gitmez).
    return json({ token: inv.token, expiresAt: inv.expiresAt.toISOString() });
  }
  if (b.action === "role") await setAdminRole(ctx, admin, b.id, b.role, b.code);
  else if (b.action === "disable" || b.action === "enable") await setAdminDisabled(ctx, admin, b.id, b.action === "disable", b.code);
  else if (b.action === "revokeInvite") await revokeInvite(ctx, admin, b.id);
  else throw new AppError("invalid_input", { action: "invalid" });
  return json({ ok: true });
});
