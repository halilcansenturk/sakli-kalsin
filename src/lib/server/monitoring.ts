import "server-only";
import type { Queryable } from "./db";

/**
 * Hata izleme ve sağlık kontrolü (Faz 7). Dış servis gerekmez:
 * - Beklenmeyen sunucu hataları tek satır JSON olarak loglanır (barındırma panelinin log/uyarı araçları okur)
 *   ve `error_counts` tablosunda gün + rota kalıbı başına sayılır (yönetici panelinde görünür).
 * - Kişisel veri yok: istek yolu/sorgu/başlık/gövde loglanmaz; mesajdaki token benzeri diziler maskelenir.
 * - `AppError` ile dönen beklenen hatalar (404, 429, doğrulama) buraya hiç gelmez.
 */

export type ErrorKind = "render" | "route" | "action" | "proxy" | "other";
export type ErrorReport = { route: string; kind: ErrorKind; digest: string | null; name: string; message: string };

const KINDS = new Set<ErrorKind>(["render", "route", "action", "proxy"]);

/** Uzun rastgele diziler (token, hash, e-posta) ve sayılar mesajdan çıkarılır; uzunluk sınırlanır. */
export function redact(text: string): string {
  return text
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
    .replace(/[A-Za-z0-9_-]{20,}/g, "[redacted]")
    .replace(/\b\d{6,}\b/g, "[n]")
    .slice(0, 300);
}

/** Rota kalıbı yalnız dosya yolu biçimindeyse kabul edilir; aksi halde "unknown". */
export function safeRoute(routePath: unknown): string {
  if (typeof routePath !== "string" || !routePath.startsWith("/")) return "unknown";
  const r = routePath.slice(0, 120);
  return /^[A-Za-z0-9/_\-[\].()@]+$/.test(r) ? r : "unknown";
}

export function toReport(err: unknown, context: { routePath?: unknown; routeType?: unknown }): ErrorReport {
  const e = err as { name?: unknown; message?: unknown; digest?: unknown } | null;
  const digest = e && typeof e.digest === "string" ? e.digest.slice(0, 64) : null;
  return {
    route: safeRoute(context.routePath),
    kind: KINDS.has(context.routeType as ErrorKind) ? (context.routeType as ErrorKind) : "other",
    digest,
    name: e && typeof e.name === "string" ? e.name.slice(0, 60) : "Error",
    message: redact(e && typeof e.message === "string" ? e.message : String(err)),
  };
}

export async function recordError(q: Queryable, r: ErrorReport, now: Date) {
  await q.query(
    `insert into error_counts (day, route, kind, count, last_at, last_digest) values ($1, $2, $3, 1, $4, $5)
     on conflict (day, route, kind) do update set count = error_counts.count + 1, last_at = excluded.last_at, last_digest = excluded.last_digest`,
    [now.toISOString().slice(0, 10), r.route, r.kind, now, r.digest],
  );
}

export async function recentErrors(q: Queryable, now: Date, days = 7) {
  const since = new Date(now.getTime() - (days - 1) * 86400_000).toISOString().slice(0, 10);
  const rows = await q.query<{ route: string; kind: string; n: number; last_at: Date; last_digest: string | null }>(
    `select route, kind, sum(count)::int as n, max(last_at) as last_at,
            (array_agg(last_digest order by last_at desc))[1] as last_digest
       from error_counts where day >= $1 group by route, kind order by max(last_at) desc limit 50`,
    [since],
  );
  return rows.map((x) => ({ route: x.route, kind: x.kind, count: x.n, lastAt: new Date(x.last_at).toISOString(), lastDigest: x.last_digest }));
}

/** 30 günden eski hata sayaçlarını siler (temizlik zamanlayıcısı çağırır). */
export async function cleanupErrors(q: Queryable, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 86400_000).toISOString().slice(0, 10);
  return (await q.query("delete from error_counts where day < $1 returning 1", [cutoff])).length;
}

/* ---------------- Sağlık kontrolü ---------------- */

export type CheckState = "ok" | "stale" | "unknown" | "off" | "fail";
export type Health = {
  status: "ok" | "degraded" | "down";
  checks: { db: CheckState; reminders: CheckState; cleanup: CheckState; mail: CheckState };
  version: string | null;
};

/**
 * Zamanlayıcı bu süreden uzun çalışmadıysa "stale". vercel.json ikisini de günde bir kez çalıştırır (Hobby sınırı);
 * eşik bir günlük aralık + pay. Daha sık bir zamanlayıcıya geçilirse bu değerler küçültülmeli.
 */
export const CRON_MAX_AGE_MS = { reminders: 26 * 3600_000, cleanup: 26 * 3600_000 } as const;

export async function checkHealth(
  getDb: () => Promise<Queryable>,
  now: Date,
  opts: { mailConfigured: boolean; version?: string | null; timeoutMs?: number },
): Promise<Health> {
  const checks: Health["checks"] = { db: "fail", reminders: "unknown", cleanup: "unknown", mail: opts.mailConfigured ? "ok" : "off" };
  try {
    const db = await withTimeout(getDb(), opts.timeoutMs ?? 3000);
    const rows = await withTimeout(db.query<{ job: string; last_run_at: Date }>("select job, last_run_at from cron_heartbeats"), opts.timeoutMs ?? 3000);
    checks.db = "ok";
    for (const job of ["reminders", "cleanup"] as const) {
      const r = rows.find((x) => x.job === job);
      if (r) checks[job] = now.getTime() - new Date(r.last_run_at).getTime() <= CRON_MAX_AGE_MS[job] ? "ok" : "stale";
    }
  } catch {
    checks.db = "fail";
  }
  const status = checks.db === "fail" ? "down" : Object.values(checks).every((c) => c === "ok") ? "ok" : "degraded";
  return { status, checks, version: opts.version ?? null };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<T>((_, rej) => {
    t = setTimeout(() => rej(new Error("timeout")), ms);
  });
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}
