import "server-only";
import type { Ctx } from "./context";
import type { Queryable } from "./db";
import { hmac } from "./crypto";
import { AppError } from "./errors";

/** E-posta kuyruğu yardımcıları (boxes.ts ve email.ts ortak; döngüsel import olmasın diye ayrı). */
const VERIFY_PER_HOUR = 3;
const VERIFY_PER_DAY = 6;

export const lookupHash = (ctx: Ctx, email: string) => hmac(ctx.secrets.sessionSecret, `email:${email.trim().toLowerCase()}`);

export async function countRecent(q: Queryable, boxId: string, kind: string, since: Date) {
  const [{ n }] = await q.query<{ n: number }>(
    "select count(*)::int as n from email_outbox where box_id = $1 and kind = $2 and created_at > $3",
    [boxId, kind, since],
  );
  return n;
}

/** Doğrulama e-postasını kuyruğa alır. Üçüncü kişilere spam'i önlemek için sınırlıdır. */
export async function enqueueVerify(ctx: Ctx, q: Queryable, boxId: string, version: number) {
  const hour = await countRecent(q, boxId, "verify", new Date(ctx.now.getTime() - 3600_000));
  const day = await countRecent(q, boxId, "verify", new Date(ctx.now.getTime() - 86400_000));
  if (hour >= VERIFY_PER_HOUR || day >= VERIFY_PER_DAY) throw new AppError("too_many_requests");
  await q.query(
    `insert into email_outbox (box_id, kind, email_version, scheduled_at, next_attempt_at, created_at)
     values ($1, 'verify', $2, $3, $3, $3)`,
    [boxId, version, ctx.now],
  );
}

/** Kutu oluşturulurken (aynı transaction): e-posta kaydı + doğrulama işi. */
export async function attachEmailOnCreate(ctx: Ctx, q: Queryable, boxId: string, email: string) {
  await q.query(
    "insert into box_emails (box_id, email, lookup_hash, updated_at) values ($1, $2, $3, $4)",
    [boxId, email, lookupHash(ctx, email), ctx.now],
  );
  await enqueueVerify(ctx, q, boxId, 1);
}

