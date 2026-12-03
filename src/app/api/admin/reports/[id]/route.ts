import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/server/admin/route-helpers";
import { claimReport, decideReport, viewReportedContent } from "@/lib/server/admin/ops";
import { AppError } from "@/lib/server/errors";
import { json, readJson } from "@/lib/server/http";

/** POST /api/admin/reports/:id { action: "claim" | "view" | "decide", reason?, decision? } */
export function POST(req: NextRequest, rc: RouteContext<"/api/admin/reports/[id]">) {
  return adminRoute("moderator", async (ctx, admin) => {
    const { id } = await rc.params;
    const body = await readJson(req, 2048);
    if (body.action === "claim") {
      await claimReport(ctx, admin, id);
      return json({ ok: true });
    }
    if (body.action === "view") return json(await viewReportedContent(ctx, admin, id, body.reason));
    if (body.action === "decide") {
      await decideReport(ctx, admin, id, body.decision, body.reason);
      return json({ ok: true });
    }
    throw new AppError("invalid_input", { action: "invalid" });
  })(req);
}
