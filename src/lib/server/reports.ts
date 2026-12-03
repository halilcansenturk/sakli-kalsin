import "server-only";
import { isReportReason, REPORT_DETAILS_MAX } from "@/lib/validation/report";
import { requireOwner } from "./boxes";
import { unlocked, type Ctx } from "./context";
import { AppError } from "./errors";

/**
 * Kutu sahibinin açılıştan sonra gördüğü bir hatırayı şikâyet etmesi.
 * İçeriğin kopyası alınmaz; yalnız hatıra kimliği, neden ve isteğe bağlı kısa açıklama saklanır.
 * Aynı hatıra için tekrar istek yeni kayıt açmaz (idempotent).
 */
export async function reportMemoryAsOwner(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  body: { memoryId?: unknown; reason?: unknown; details?: unknown },
): Promise<{ created: boolean }> {
  const { memoryId, reason } = body;
  if (typeof memoryId !== "string" || !/^[0-9a-f-]{36}$/i.test(memoryId)) throw new AppError("not_found");
  if (!isReportReason(reason)) throw new AppError("invalid_input", { reason: "invalid" });
  let details: string | null = null;
  if (body.details != null) {
    if (typeof body.details !== "string") throw new AppError("invalid_input", { details: "invalid" });
    const t = body.details.normalize("NFC").trim();
    if (t.length > REPORT_DETAILS_MAX) throw new AppError("invalid_input", { details: "tooLong" });
    details = t || null;
  }

  const box = await requireOwner(ctx, slug, sessionToken);
  // Sahip içeriği yalnız açılıştan sonra görür; görmediği içeriği şikâyet edemez.
  if (!unlocked(ctx)) throw new AppError("locked");

  return ctx.db.tx(async (q) => {
    const [m] = await q.query<{ id: string }>(
      "select id from memories where id = $1 and box_id = $2 and status = 'active'",
      [memoryId, box.id],
    );
    if (!m) throw new AppError("not_found");
    const rows = await q.query(
      `insert into reports (box_id, memory_id, reporter_kind, reason, details, created_at)
       values ($1, $2, 'owner', $3, $4, $5)
       on conflict (memory_id) where reporter_kind = 'owner' do nothing
       returning id`,
      [box.id, memoryId, reason, details, ctx.now],
    );
    return { created: rows.length > 0 };
  });
}
