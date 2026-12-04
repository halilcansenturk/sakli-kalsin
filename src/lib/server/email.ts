import "server-only";
import { countEvent } from "./events";
import { z } from "zod";
import { isPastRetention } from "@/lib/campaign";
import type { Locale } from "@/lib/i18n/config";
import { requireOwner, OWNER_SESSION_DAYS } from "./boxes";
import { unlocked, type Ctx } from "./context";
import type { Queryable } from "./db";
import { hmac, looksLikeToken, randomToken, safeEqual } from "./crypto";
import { AppError } from "./errors";
import { MailError } from "./mail";
import * as templates from "./email-templates";
import { isValidSlug } from "./slug";
import { attachEmailOnCreate, countRecent, enqueueVerify, lookupHash } from "./email-queue";

export { lookupHash };

/**
 * İsteğe bağlı e-posta: doğrulama, erişim kurtarma ve 1 Ocak hatırlatması.
 *
 * - E-posta zorunlu değildir; hiçbir ana akış e-postaya bağlı değildir. Kutu açılışı
 *   e-posta servisinden bağımsızdır.
 * - Bağlantı tokenları kuyrukta saklanmaz: GÖNDERİM ANINDA üretilir, veritabanına yalnız hash'i yazılır.
 * - Kuyruk (email_outbox) iş başına kilit/lease ile alınır; sağlayıcıya iş kimliği
 *   Idempotency-Key olarak gider, böylece belirsiz hatada yeniden deneme çift göndermez.
 */

export const VERIFY_HOURS = 24;
export const RECOVER_MINUTES = 30;
const RECOVER_PER_HOUR = 3;
const MAX_ATTEMPTS = 6;
const LEASE_MS = 2 * 60_000;
const MAX_RECOVERY_BOXES = 10;

const emailSchema = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.email().max(254));

export function normalizeEmail(v: unknown): string | null {
  const r = emailSchema.safeParse(v);
  return r.success ? r.data : null;
}

const tokenHash = (ctx: Ctx, token: string) => hmac(ctx.secrets.sessionSecret, `email-token:${token}`);
const unsubSig = (ctx: Ctx, boxId: string, version: number) => hmac(ctx.secrets.sessionSecret, `unsub:${boxId}:${version}`);
const reminderKey = (ctx: Ctx, boxId: string) => `unlock:${ctx.campaign.key}:${boxId}`;

type EmailRow = { box_id: string; email: string; verified_at: Date | null; reminder_opt_in: boolean; email_version: number };

/* ------------------------------------------------------------------ */
/* Kuyruğa alma                                                         */
/* ------------------------------------------------------------------ */

/** Açılış hatırlatmasını (kutu başına tek) kuyruğa alır ya da iptal edilmişse yeniden etkinleştirir. */
async function scheduleReminder(ctx: Ctx, q: Queryable, boxId: string, version: number) {
  const at = new Date(Math.max(Date.parse(ctx.campaign.unlockAt), ctx.now.getTime()));
  await q.query(
    `insert into email_outbox (box_id, kind, dedupe_key, email_version, scheduled_at, next_attempt_at, created_at)
     values ($1, 'unlock_reminder', $2, $3, $4, $4, $5)
     on conflict (dedupe_key) do update
       set status = 'pending', email_version = excluded.email_version, attempts = 0,
           scheduled_at = excluded.scheduled_at, next_attempt_at = excluded.next_attempt_at,
           lease_until = null, last_error_code = null
     where email_outbox.status in ('cancelled', 'pending')`,
    [boxId, reminderKey(ctx, boxId), version, at, ctx.now],
  );
}

async function cancelPending(q: Queryable, boxId: string, kinds: string[]) {
  await q.query(
    "update email_outbox set status = 'cancelled', lease_until = null where box_id = $1 and kind = any($2::text[]) and status in ('pending', 'sending')",
    [boxId, kinds],
  );
}

/* ------------------------------------------------------------------ */
/* Doğrulama                                                            */
/* ------------------------------------------------------------------ */

/** Doğrulama bağlantısındaki token'ı (açık POST onayıyla) tüketir. */
export async function verifyEmailToken(ctx: Ctx, token: unknown): Promise<{ status: "verified" | "already" }> {
  if (!looksLikeToken(token)) throw new AppError("unauthorized");
  return ctx.db.tx(async (q) => {
    const [t] = await q.query<{ id: string; box_id: string; email_version: number; used_at: Date | null; expires_at: Date }>(
      "select id, box_id, email_version, used_at, expires_at from email_tokens where token_hash = $1 and purpose = 'verify' for update",
      [tokenHash(ctx, token)],
    );
    if (!t || new Date(t.expires_at) <= ctx.now) throw new AppError("unauthorized");
    const [e] = await q.query<EmailRow>("select * from box_emails where box_id = $1 for update", [t.box_id]);
    if (!e || e.email_version !== t.email_version) throw new AppError("unauthorized");
    if (t.used_at || e.verified_at) return { status: "already" as const };
    await q.query("update email_tokens set used_at = $2 where id = $1", [t.id, ctx.now]);
    await q.query("update box_emails set verified_at = $2, lookup_hash = $3, updated_at = $2 where box_id = $1", [
      t.box_id,
      ctx.now,
      lookupHash(ctx, e.email),
    ]);
    await cancelPending(q, t.box_id, ["verify"]);
    if (e.reminder_opt_in) await scheduleReminder(ctx, q, t.box_id, e.email_version);
    await countEvent(ctx, "email_verified", "", q);
    return { status: "verified" as const };
  });
}

/* ------------------------------------------------------------------ */
/* Sahip: e-posta tercihi                                               */
/* ------------------------------------------------------------------ */

export type OwnerEmail = { email: string; verified: boolean; reminderOptIn: boolean } | null;

export async function getOwnerEmail(ctx: Ctx, slug: string, sessionToken: string | undefined): Promise<OwnerEmail> {
  const box = await requireOwner(ctx, slug, sessionToken);
  const [e] = await ctx.db.query<EmailRow>("select * from box_emails where box_id = $1", [box.id]);
  return e ? { email: e.email, verified: !!e.verified_at, reminderOptIn: e.reminder_opt_in } : null;
}

/**
 * E-posta ekle/değiştir/kaldır, hatırlatmayı aç/kapat, doğrulamayı yeniden gönder.
 * Adres değişince sürüm artar: eski doğrulama bağlantıları ve bekleyen işler geçersizleşir.
 */
export async function updateOwnerEmail(
  ctx: Ctx,
  slug: string,
  sessionToken: string | undefined,
  body: { email?: unknown; reminderOptIn?: unknown; resend?: unknown },
): Promise<OwnerEmail> {
  return ctx.db.tx(async (q) => {
    const box = await requireOwner(ctx, slug, sessionToken, q);
    const [cur] = await q.query<EmailRow>("select * from box_emails where box_id = $1 for update", [box.id]);

    if (body.email !== undefined) {
      if (body.email === null || body.email === "") {
        await cancelPending(q, box.id, ["verify", "recover", "unlock_reminder", "deletion_warning"]);
        await q.query("delete from box_emails where box_id = $1", [box.id]);
        return null;
      }
      const email = normalizeEmail(body.email);
      if (!email) throw new AppError("invalid_input", { email: "emailInvalid" });
      if (!cur) {
        await attachEmailOnCreate(ctx, q, box.id, email);
      } else if (cur.email !== email) {
        const version = cur.email_version + 1;
        await cancelPending(q, box.id, ["verify", "recover", "unlock_reminder", "deletion_warning"]);
        await q.query(
          `update box_emails set email = $2, lookup_hash = $3, verified_at = null, email_version = $4, updated_at = $5
            where box_id = $1`,
          [box.id, email, lookupHash(ctx, email), version, ctx.now],
        );
        await enqueueVerify(ctx, q, box.id, version);
      }
    }

    const [e] = await q.query<EmailRow>("select * from box_emails where box_id = $1", [box.id]);
    if (!e) {
      if (body.reminderOptIn !== undefined || body.resend) throw new AppError("invalid_input", { email: "emailRequired" });
      return null;
    }
    if (typeof body.reminderOptIn === "boolean" && body.reminderOptIn !== e.reminder_opt_in) {
      await q.query("update box_emails set reminder_opt_in = $2, updated_at = $3 where box_id = $1", [box.id, body.reminderOptIn, ctx.now]);
      if (!body.reminderOptIn) await cancelPending(q, box.id, ["unlock_reminder", "deletion_warning"]);
      else if (e.verified_at) await scheduleReminder(ctx, q, box.id, e.email_version);
    } else if (body.reminderOptIn !== undefined && typeof body.reminderOptIn !== "boolean") {
      throw new AppError("invalid_input", { reminderOptIn: "invalid" });
    }
    if (body.resend === true) {
      if (e.verified_at) throw new AppError("invalid_input", { email: "alreadyVerified" });
      await enqueueVerify(ctx, q, box.id, e.email_version);
    }
    const [fin] = await q.query<EmailRow>("select * from box_emails where box_id = $1", [box.id]);
    return { email: fin.email, verified: !!fin.verified_at, reminderOptIn: fin.reminder_opt_in };
  });
}

/* ------------------------------------------------------------------ */
/* Erişim kurtarma                                                      */
/* ------------------------------------------------------------------ */

async function enqueueRecover(ctx: Ctx, q: Queryable, boxId: string, version: number) {
  if ((await countRecent(q, boxId, "recover", new Date(ctx.now.getTime() - 3600_000))) >= RECOVER_PER_HOUR) return;
  await q.query(
    `insert into email_outbox (box_id, kind, email_version, scheduled_at, next_attempt_at, created_at)
     values ($1, 'recover', $2, $3, $3, $3)`,
    [boxId, version, ctx.now],
  );
}

/**
 * Doğrulanmış e-postaya tek kullanımlık giriş bağlantısı ister. Yanıt HER ZAMAN aynıdır:
 * adresin veya kutunun var olup olmadığı dışarıya sızdırılmaz.
 */
export async function requestRecovery(ctx: Ctx, body: { email?: unknown; slug?: unknown }): Promise<void> {
  if (typeof body.slug === "string") {
    if (!isValidSlug(body.slug)) return;
    await ctx.db.tx(async (q) => {
      const rows = await q.query<{ id: string; email_version: number }>(
        `select b.id, e.email_version from boxes b join box_emails e on e.box_id = b.id
          where b.public_slug = $1 and b.status = 'active' and e.verified_at is not null`,
        [body.slug],
      );
      for (const r of rows) await enqueueRecover(ctx, q, r.id, r.email_version);
    });
    return;
  }
  const email = normalizeEmail(body.email);
  if (!email) throw new AppError("invalid_input", { email: "emailInvalid" });
  await ctx.db.tx(async (q) => {
    const rows = await q.query<{ id: string; email_version: number }>(
      `select b.id, e.email_version from box_emails e join boxes b on b.id = e.box_id
        where e.lookup_hash = $1 and e.verified_at is not null and b.status = 'active'
        order by b.created_at desc limit ${MAX_RECOVERY_BOXES}`,
      [lookupHash(ctx, email)],
    );
    for (const r of rows) await enqueueRecover(ctx, q, r.id, r.email_version);
  });
}

/** Kurtarma bağlantısını tüketir ve o kutu için yeni bir sahip oturumu açar. */
export async function confirmRecovery(
  ctx: Ctx,
  token: unknown,
): Promise<{ slug: string; sessionToken: string; expiresAt: string }> {
  if (!looksLikeToken(token)) throw new AppError("unauthorized");
  return ctx.db.tx(async (q) => {
    const [t] = await q.query<{ id: string; box_id: string; email_version: number; used_at: Date | null; expires_at: Date }>(
      "select id, box_id, email_version, used_at, expires_at from email_tokens where token_hash = $1 and purpose = 'recover' for update",
      [tokenHash(ctx, token)],
    );
    if (!t || t.used_at || new Date(t.expires_at) <= ctx.now) throw new AppError("unauthorized");
    const [b] = await q.query<{ public_slug: string; email_version: number | null; verified_at: Date | null }>(
      `select b.public_slug, e.email_version, e.verified_at from boxes b
         left join box_emails e on e.box_id = b.id
        where b.id = $1 and b.status = 'active'`,
      [t.box_id],
    );
    if (!b || !b.verified_at || b.email_version !== t.email_version) throw new AppError("unauthorized");
    await q.query("update email_tokens set used_at = $2 where id = $1", [t.id, ctx.now]);
    const sessionToken = randomToken();
    const expires = new Date(ctx.now.getTime() + OWNER_SESSION_DAYS * 86400_000);
    await q.query(
      "insert into owner_sessions (box_id, session_hash, created_at, expires_at) values ($1, $2, $3, $4)",
      [t.box_id, hmac(ctx.secrets.sessionSecret, `owner:${sessionToken}`), ctx.now, expires],
    );
    return { slug: b.public_slug, sessionToken, expiresAt: expires.toISOString() };
  });
}

/* ------------------------------------------------------------------ */
/* Hatırlatmayı kapatma (tek tık, RFC 8058)                             */
/* ------------------------------------------------------------------ */

export async function unsubscribe(ctx: Ctx, boxId: unknown, version: unknown, sig: unknown): Promise<void> {
  const v = Number(version);
  if (typeof boxId !== "string" || !/^[0-9a-f-]{36}$/i.test(boxId) || !Number.isInteger(v) || typeof sig !== "string") {
    throw new AppError("unauthorized");
  }
  if (!safeEqual(sig, unsubSig(ctx, boxId, v))) throw new AppError("unauthorized");
  await ctx.db.tx(async (q) => {
    await q.query("update box_emails set reminder_opt_in = false, updated_at = $2 where box_id = $1", [boxId, ctx.now]);
    await cancelPending(q, boxId, ["unlock_reminder", "deletion_warning"]);
  });
}

/* ------------------------------------------------------------------ */
/* Sağlayıcı olayları: kalıcı geri dönme ve şikâyet                     */
/* ------------------------------------------------------------------ */

export async function suppressAddress(ctx: Ctx, email: string, reason: "bounce" | "complaint") {
  const h = lookupHash(ctx, email);
  await ctx.db.tx(async (q) => {
    await q.query(
      "insert into email_suppressions (lookup_hash, reason, created_at) values ($1, $2, $3) on conflict (lookup_hash) do nothing",
      [h, reason, ctx.now],
    );
    const boxes = await q.query<{ box_id: string }>(
      "update box_emails set reminder_opt_in = false, updated_at = $2 where lookup_hash = $1 returning box_id",
      [h, ctx.now],
    );
    for (const b of boxes) await cancelPending(q, b.box_id, ["verify", "recover", "unlock_reminder", "deletion_warning"]);
  });
}

/* ------------------------------------------------------------------ */
/* Gönderim döngüsü (cron)                                              */
/* ------------------------------------------------------------------ */

type Job = { id: string; box_id: string; kind: "verify" | "recover" | "unlock_reminder" | "deletion_warning"; email_version: number; attempts: number };

export type OutboxResult = { claimed: number; sent: number; cancelled: number; retried: number; failed: number; notConfigured: boolean };

const backoffMs = (attempts: number) => Math.min(2 ** attempts * 60_000, 6 * 3600_000);

/**
 * Zamanı gelen işleri lease ile alır ve gönderir. Aynı anda çalışan iki çağrı aynı işi
 * alamaz (FOR UPDATE SKIP LOCKED + lease). Koşullar gönderim anında YENİDEN kontrol edilir.
 */
export async function processOutbox(ctx: Ctx, limit = 50): Promise<OutboxResult> {
  const out: OutboxResult = { claimed: 0, sent: 0, cancelled: 0, retried: 0, failed: 0, notConfigured: false };
  if (ctx.mailer.kind === "disabled" || !ctx.siteUrl) {
    out.notConfigured = true;
    return out;
  }
  const jobs = await ctx.db.query<Job>(
    `update email_outbox set status = 'sending', lease_until = $2, attempts = attempts + 1
      where id in (
        select id from email_outbox
         where ((status = 'pending' and next_attempt_at <= $1) or (status = 'sending' and lease_until < $1))
         order by next_attempt_at
         limit $3
         for update skip locked)
      returning id, box_id, kind, email_version, attempts`,
    [ctx.now, new Date(ctx.now.getTime() + LEASE_MS), limit],
  );
  out.claimed = jobs.length;
  for (const job of jobs) {
    const r = await sendJob(ctx, job);
    out[r]++;
  }
  return out;
}

async function finish(ctx: Ctx, id: string, set: string, params: unknown[] = []) {
  await ctx.db.query(`update email_outbox set ${set}, lease_until = null where id = $1`, [id, ...params]);
}

async function sendJob(ctx: Ctx, job: Job): Promise<"sent" | "cancelled" | "retried" | "failed"> {
  const [row] = await ctx.db.query<EmailRow & { public_slug: string; locale: Locale; status: string; suppressed: boolean }>(
    `select e.*, b.public_slug, b.locale, b.status,
            exists (select 1 from email_suppressions s where s.lookup_hash = e.lookup_hash) as suppressed
       from box_emails e join boxes b on b.id = e.box_id where e.box_id = $1`,
    [job.box_id],
  );
  const cancel = async () => {
    await finish(ctx, job.id, "status = 'cancelled'");
    return "cancelled" as const;
  };
  if (!row || row.status !== "active" || row.suppressed || row.email_version !== job.email_version) return cancel();
  if (job.kind === "verify" && row.verified_at) return cancel();
  if (job.kind === "recover" && !row.verified_at) return cancel();
  if (job.kind === "unlock_reminder" && (!row.verified_at || !row.reminder_opt_in || !unlocked(ctx))) {
    // Açılış henüz gelmediyse (saat kayması vb.) bekle; diğer durumlarda iptal.
    if (row.verified_at && row.reminder_opt_in && !unlocked(ctx)) {
      await finish(ctx, job.id, "status = 'pending', attempts = attempts - 1, next_attempt_at = $2", [new Date(ctx.campaign.unlockAt)]);
      return "retried";
    }
    return cancel();
  }

  // Silme uyarısı: yalnız hatırlatma izni olan doğrulanmış adres, yalnız silinmeden önce.
  if (job.kind === "deletion_warning" && (!row.verified_at || !row.reminder_opt_in || isPastRetention(ctx.campaign, ctx.now.getTime()))) {
    return cancel();
  }

  const base = `${ctx.siteUrl}/${row.locale}`;
  let content: templates.MailContent;
  const headers: Record<string, string> = {};
  if (job.kind === "unlock_reminder" || job.kind === "deletion_warning") {
    const unsub = `${ctx.siteUrl}/api/email/unsubscribe?b=${row.box_id}&v=${row.email_version}&s=${unsubSig(ctx, row.box_id, row.email_version)}`;
    const page = `${base}/unsubscribe?b=${row.box_id}&v=${row.email_version}&s=${unsubSig(ctx, row.box_id, row.email_version)}`;
    const boxUrl = `${base}/box/${row.public_slug}`;
    content =
      job.kind === "unlock_reminder"
        ? templates.unlockReminder(row.locale, boxUrl, page)
        : templates.deletionWarning(row.locale, boxUrl, ctx.campaign.deleteAt, page);
    headers["List-Unsubscribe"] = `<${unsub}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  } else {
    // Token gönderim anında üretilir; yalnız hash'i saklanır.
    const token = randomToken();
    const minutes = job.kind === "verify" ? VERIFY_HOURS * 60 : RECOVER_MINUTES;
    await ctx.db.query(
      `insert into email_tokens (box_id, purpose, token_hash, email_version, created_at, expires_at)
       values ($1, $2, $3, $4, $5, $6)`,
      [row.box_id, job.kind, tokenHash(ctx, token), row.email_version, ctx.now, new Date(ctx.now.getTime() + minutes * 60_000)],
    );
    content =
      job.kind === "verify"
        ? templates.verifyEmail(row.locale, `${base}/verify-email#${token}`)
        : templates.recoverAccess(row.locale, `${base}/recover/confirm#${token}`);
  }

  try {
    const r = await ctx.mailer.send({ to: row.email, ...content, headers, idempotencyKey: `sk-${job.id}` });
    await finish(ctx, job.id, "status = 'sent', sent_at = $2, provider_message_id = $3, last_error_code = null", [ctx.now, r.id]);
    return "sent";
  } catch (e) {
    const err = e instanceof MailError ? e : new MailError("transient", "unexpected");
    if (err.kind === "not_configured") {
      await finish(ctx, job.id, "status = 'pending', attempts = attempts - 1, next_attempt_at = $2, last_error_code = $3", [
        new Date(ctx.now.getTime() + 3600_000),
        err.code,
      ]);
      return "retried";
    }
    if (err.kind === "permanent" || job.attempts >= MAX_ATTEMPTS) {
      await finish(ctx, job.id, "status = 'failed', last_error_code = $2", [err.code]);
      return "failed";
    }
    await finish(ctx, job.id, "status = 'pending', next_attempt_at = $2, last_error_code = $3", [
      new Date(ctx.now.getTime() + backoffMs(job.attempts)),
      err.code,
    ]);
    return "retried";
  }
}

/** Periyodik temizlik: süresi dolmuş/kullanılmış tokenlar, eski tamamlanmış işler. */
export async function cleanupEmail(ctx: Ctx) {
  const weekAgo = new Date(ctx.now.getTime() - 7 * 86400_000);
  const monthAgo = new Date(ctx.now.getTime() - 30 * 86400_000);
  const t = await ctx.db.query("delete from email_tokens where expires_at < $1 or used_at < $1 returning id", [weekAgo]);
  const o = await ctx.db.query(
    "delete from email_outbox where status in ('sent', 'cancelled', 'failed') and created_at < $1 returning id",
    [monthAgo],
  );
  return { tokens: t.length, jobs: o.length };
}

export async function heartbeat(ctx: Ctx, job: string, result: string) {
  await ctx.db.query(
    `insert into cron_heartbeats (job, last_run_at, last_result) values ($1, $2, $3)
     on conflict (job) do update set last_run_at = excluded.last_run_at, last_result = excluded.last_result`,
    [job, ctx.now, result.slice(0, 200)],
  );
}
