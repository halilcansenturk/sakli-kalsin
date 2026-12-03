import { adminRoute } from "@/lib/server/admin/route-helpers";
import { setSetting } from "@/lib/server/admin/ops";
import { json, readJson } from "@/lib/server/http";

/** POST { key, value, reason } — işletme anahtarı (yalnız super_admin). */
export const POST = adminRoute("super_admin", async (ctx, admin, req) => {
  const b = await readJson(req, 2048);
  return json({ settings: await setSetting(ctx, admin, b.key, b.value, b.reason) });
});
