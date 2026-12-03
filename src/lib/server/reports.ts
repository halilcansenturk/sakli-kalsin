import "server-only";
import { isReportReason, REPORT_DETAILS_MAX } from "@/lib/validation/report";
import { requireOwner } from "./boxes";
import { unlocked, type Ctx } from "./context";
import { AppError } from "./errors";
import { safeEqual } from "./crypto";
import { PUBLIC_MEMORY_SQL, publicRef } from "./public-box";
import { limitKey } from "./rate-limit";
import { isValidSlug } from "./slug";

function parseReport(body: { reason?: unknown; details?: unknown }) {
  const { reason } = body;
  if (!isReportReason(reason)) throw new AppError("invalid_input", { reason: "invalid" });
  let details: string | null = null;
  if (body.details != null) {
    if (typeof body.details !== "string") throw new AppError("invalid_input", { details: "invalid" });
    const t = body.details.normalize("NFC").trim();
    if (t.length > REPORT_DETAILS_MAX) throw new AppError("invalid_input", { details: "tooLong" });
    details = t || null;
  }
  return { reason, details };
}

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
  const { memoryId } = body;
  if (typeof memoryId !== "string" || !/^[0-9a-f-]{36}$/i.test(memoryId)) throw new AppError("not_found");
  const { reason, details } = parseReport(body);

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

/**
 * Herkese açık sayfadan şikâyet (Bölüm 11). Hatıra kimliği dışarı verilmediği için hatıra,
 * herkese açık listede dönen opak `ref` ile seçilir. Kayıt açıldığı anda hatıra herkese açık
 * görünümden düşer (inceleme bekler); kutu sahibi görmeye devam eder. Kötüye kullanıma karşı:
 * bot doğrulaması + hız sınırı (route) ve aynı kişi aynı hatırayı bir kez şikâyet eder.
 */
export async function reportPublicMemory(
  ctx: Ctx,
  slug: string,
  reporterSubject: string,
  body: { ref?: unknown; reason?: unknown; details?: unknown },
): Promise<{ created: boolean }> {
  if (typeof body.ref !== "string" || !/^[0-9a-f]{24}$/.test(body.ref)) throw new AppError("not_found");
  const { reason, details } = parseReport(body);
  if (!isValidSlug(slug) || !unlocked(ctx)) throw new AppError("not_found");
  const [box] = await ctx.db.query<{ id: string }>(
    "select id from boxes where public_slug = $1 and status = 'active' and visibility = 'public'",
    [slug],
  );
  if (!box) throw new AppError("not_found");
  const rows = await ctx.db.query<{ id: string }>(`select m.id from memories m where m.box_id = $1 and ${PUBLIC_MEMORY_SQL}`, [box.id]);
  const target = rows.find((r) => safeEqual(publicRef(ctx, r.id), body.ref as string));
  if (!target) throw new AppError("not_found");
  const inserted = await ctx.db.query(
    `insert into reports (box_id, memory_id, reporter_kind, reporter_key, reason, details, created_at)
     values ($1, $2, 'public', $3, $4, $5, $6)
     on conflict (memory_id, reporter_key) where reporter_kind = 'public' do nothing
     returning id`,
    [box.id, target.id, limitKey(ctx, "report_pub", reporterSubject), reason, details, ctx.now],
  );
  return { created: inserted.length > 0 };
}
