import "server-only";
import type { Ctx } from "../context";
import type { Queryable } from "../db";
import { decrypt, encrypt, hmac, randomToken, safeEqual, looksLikeToken } from "../crypto";
import { AppError } from "../errors";
import { burnPasswordTime, hashPassword, passwordProblem, verifyPassword } from "./password";
import { matchTotp, newTotpSecret, otpauthUri, totpStep } from "./totp";

/**
 * Yönetici kimlik doğrulaması (Bölüm 11.1).
 * - Davetle (veya ilk kurulumda tek kullanımlık bootstrap jetonuyla) hesap açılır; public kayıt yok.
 * - Giriş iki adımdır: şifre (scrypt) → TOTP. İkisi tamamlanmadan oturum açılmaz (MFA zorunlu).
 * - Oturum: HttpOnly + SameSite=Strict çerez, 12 saat mutlak, 60 dk hareketsizlik sınırı.
 * - 10 hatalı şifre → hesap 15 dk kilitlenir. Aynı TOTP kodu iki kez kullanılamaz.
 * - Rol istemciden değiştirilemez; her işlem sunucuda rol kontrolünden geçer.
 */
export type Role = "super_admin" | "moderator" | "viewer";
export type Admin = { id: string; email: string; role: Role };
export const ROLES: Role[] = ["super_admin", "moderator", "viewer"];
const RANK: Record<Role, number> = { viewer: 1, moderator: 2, super_admin: 3 };
export const hasRole = (a: Admin, min: Role) => RANK[a.role] >= RANK[min];
export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as string[]).includes(v);

const SESSION_MS = 12 * 3600_000;
const IDLE_MS = 60 * 60_000;
const CHALLENGE_MS = 5 * 60_000;
const INVITE_MS = 72 * 3600_000;
const MAX_FAILED = 10;
const LOCK_MS = 15 * 60_000;

const h = (ctx: Ctx, kind: string, token: string) => hmac(ctx.secrets.sessionSecret, `admin-${kind}:${token}`);

export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export async function audit(
  q: Queryable,
  ctx: Ctx,
  adminId: string | null,
  action: string,
  target?: { kind: string; id: string } | null,
  reason?: string | null,
  meta?: Record<string, unknown>,
) {
  await q.query(
    "insert into admin_audit (admin_id, action, target_kind, target_id, reason, meta, created_at) values ($1, $2, $3, $4, $5, $6, $7)",
    [adminId, action, target?.kind ?? null, target?.id ?? null, reason ?? null, meta ? JSON.stringify(meta) : null, ctx.now],
  );
}

/* ---------------- Davet ve ilk kurulum ---------------- */

function bootstrapToken(): string | null {
  const t = process.env.ADMIN_BOOTSTRAP_TOKEN;
  return t && t.length >= 32 ? t : null;
}

async function adminCount(q: Queryable) {
  const [r] = await q.query<{ n: number }>("select count(*)::int as n from admin_users");
  return r.n;
}

type InviteInfo = { key: string; email: string | null; role: Role; inviteId: string | null };

async function resolveInvite(ctx: Ctx, token: unknown, q: Queryable = ctx.db): Promise<InviteInfo> {
  if (typeof token !== "string" || token.length < 32 || token.length > 128) throw new AppError("not_found");
  const boot = bootstrapToken();
  if (boot && safeEqual(token, boot)) {
    // İlk yönetici kurulduktan sonra bootstrap jetonu kalıcı olarak geçersizdir.
    if ((await adminCount(q)) > 0) throw new AppError("not_found");
    return { key: "bootstrap", email: null, role: "super_admin", inviteId: null };
  }
  if (!looksLikeToken(token)) throw new AppError("not_found");
  const [inv] = await q.query<{ id: string; email: string; role: Role }>(
    "select id, email, role from admin_invites where token_hash = $1 and used_at is null and expires_at > $2",
    [h(ctx, "invite", token), ctx.now],
  );
  if (!inv) throw new AppError("not_found");
  return { key: inv.id, email: inv.email, role: inv.role, inviteId: inv.id };
}

export async function createInvite(ctx: Ctx, by: Admin, email: unknown, role: unknown): Promise<{ token: string; expiresAt: Date }> {
  if (!hasRole(by, "super_admin")) throw new AppError("forbidden");
  const e = normalizeEmail(email);
  if (!e) throw new AppError("invalid_input", { email: "invalid" });
  if (!isRole(role)) throw new AppError("invalid_input", { role: "invalid" });
  const token = randomToken();
  const expiresAt = new Date(ctx.now.getTime() + INVITE_MS);
  await ctx.db.tx(async (q) => {
    const [exists] = await q.query("select 1 from admin_users where email = $1", [e]);
    if (exists) throw new AppError("invalid_input", { email: "exists" });
    await q.query("insert into admin_invites (token_hash, email, role, created_by, created_at, expires_at) values ($1, $2, $3, $4, $5, $6)", [
      h(ctx, "invite", token), e, role, by.id, ctx.now, expiresAt,
    ]);
    await audit(q, ctx, by.id, "invite_created", { kind: "role", id: role }, null);
  });
  return { token, expiresAt };
}

export async function startSetup(ctx: Ctx, token: unknown) {
  const inv = await resolveInvite(ctx, token);
  const secret = newTotpSecret();
  return {
    email: inv.email,
    role: inv.role,
    secret,
    otpauth: otpauthUri(secret, inv.email ?? "yonetici"),
    sig: h(ctx, "setup", `${inv.key}:${secret}`),
  };
}

export type NewSession = { admin: Admin; token: string; expiresAt: Date };

export async function finishSetup(
  ctx: Ctx,
  body: { token?: unknown; email?: unknown; password?: unknown; secret?: unknown; sig?: unknown; code?: unknown },
): Promise<NewSession> {
  const pw = passwordProblem(body.password);
  if (pw) throw new AppError("invalid_input", { password: pw });
  if (typeof body.secret !== "string" || !/^[A-Z2-7]{32}$/.test(body.secret) || typeof body.sig !== "string") {
    throw new AppError("invalid_input", { secret: "invalid" });
  }
  const pre = await resolveInvite(ctx, body.token);
  if (!safeEqual(body.sig, h(ctx, "setup", `${pre.key}:${body.secret}`))) throw new AppError("invalid_input", { secret: "invalid" });
  const step = matchTotp(body.secret, body.code, ctx.now.getTime());
  if (step === null) throw new AppError("invalid_input", { code: "invalid" });
  const email = pre.email ?? normalizeEmail(body.email);
  if (!email) throw new AppError("invalid_input", { email: "invalid" });
  const passwordHash = await hashPassword(body.password as string);

  return ctx.db.tx(async (q) => {
    await q.query("lock table admin_users in share row exclusive mode");
    const inv = await resolveInvite(ctx, body.token, q);
    if (inv.key !== pre.key) throw new AppError("not_found");
    if (inv.inviteId) {
      const used = await q.query("update admin_invites set used_at = $2 where id = $1 and used_at is null returning id", [inv.inviteId, ctx.now]);
      if (!used.length) throw new AppError("not_found");
    }
    const [exists] = await q.query("select 1 from admin_users where email = $1", [email]);
    if (exists) throw new AppError("invalid_input", { email: "exists" });
    const [row] = await q.query<{ id: string }>(
      "insert into admin_users (email, role, password_hash, totp_secret_enc, created_at, last_login_at) values ($1, $2, $3, $4, $5, $5) returning id",
      [email, inv.role, passwordHash, encrypt(ctx.secrets.sessionSecret, body.secret as string), ctx.now],
    );
    await q.query("insert into admin_totp_used (admin_id, step) values ($1, $2)", [row.id, step]);
    const admin: Admin = { id: row.id, email, role: inv.role };
    await audit(q, ctx, admin.id, inv.inviteId ? "admin_joined" : "admin_bootstrapped", { kind: "role", id: inv.role });
    return { admin, ...(await createSession(ctx, q, admin.id)), };
  }).then((r) => ({ admin: r.admin, token: r.token, expiresAt: r.expiresAt }));
}

/* ---------------- Giriş ---------------- */

async function createSession(ctx: Ctx, q: Queryable, adminId: string) {
  const token = randomToken();
  const expiresAt = new Date(ctx.now.getTime() + SESSION_MS);
  await q.query("insert into admin_sessions (admin_id, session_hash, created_at, last_seen_at, expires_at) values ($1, $2, $3, $3, $4)", [
    adminId, h(ctx, "session", token), ctx.now, expiresAt,
  ]);
  return { token, expiresAt };
}

type UserRow = { id: string; email: string; role: Role; password_hash: string; totp_secret_enc: string; failed_logins: number; locked_until: Date | null; disabled_at: Date | null };

/** 1. adım: şifre. Başarılıysa 5 dk geçerli TOTP adımı jetonu döner. Hata mesajı hep aynıdır. */
export async function loginPassword(ctx: Ctx, email: unknown, password: unknown): Promise<{ challenge: string }> {
  const e = normalizeEmail(email);
  const pw = typeof password === "string" && password.length <= 400 ? password : "";
  const [u] = e ? await ctx.db.query<UserRow>("select * from admin_users where email = $1", [e]) : [];
  if (!u) {
    await burnPasswordTime(pw);
    throw new AppError("unauthorized");
  }
  if (u.locked_until && new Date(u.locked_until) > ctx.now) {
    await burnPasswordTime(pw);
    throw new AppError("too_many_requests");
  }
  const ok = await verifyPassword(pw, u.password_hash);
  if (!ok || u.disabled_at) {
    if (!ok) {
      const fails = u.failed_logins + 1;
      await ctx.db.query("update admin_users set failed_logins = $2, locked_until = $3 where id = $1", [
        u.id, fails >= MAX_FAILED ? 0 : fails, fails >= MAX_FAILED ? new Date(ctx.now.getTime() + LOCK_MS) : null,
      ]);
      if (fails >= MAX_FAILED) await audit(ctx.db, ctx, u.id, "login_locked");
    }
    throw new AppError("unauthorized");
  }
  const challenge = randomToken();
  await ctx.db.query("insert into admin_login_challenges (admin_id, token_hash, expires_at) values ($1, $2, $3)", [
    u.id, h(ctx, "challenge", challenge), new Date(ctx.now.getTime() + CHALLENGE_MS),
  ]);
  return { challenge };
}

async function consumeTotp(ctx: Ctx, q: Queryable, adminId: string, secretEnc: string, code: unknown): Promise<boolean> {
  const step = matchTotp(decrypt(ctx.secrets.sessionSecret, secretEnc), code, ctx.now.getTime());
  if (step === null) return false;
  const used = await q.query("insert into admin_totp_used (admin_id, step) values ($1, $2) on conflict do nothing returning step", [adminId, step]);
  return used.length > 0;
}

/**
 * 2. adım: TOTP. Başarılıysa oturum açılır. Yanlış kod hata sayacını artırır (kalıcı yazılır);
 * sınıra gelince hesap kilitlenir ve bekleyen giriş jetonu yanar — sınırsız kod denemesi yok.
 */
export async function loginTotp(ctx: Ctx, challenge: unknown, code: unknown): Promise<NewSession> {
  if (!looksLikeToken(challenge)) throw new AppError("unauthorized");
  const ch = h(ctx, "challenge", challenge);
  const [c] = await ctx.db.query<{ id: string; admin_id: string }>(
    "select id, admin_id from admin_login_challenges where token_hash = $1 and used_at is null and expires_at > $2",
    [ch, ctx.now],
  );
  if (!c) throw new AppError("unauthorized");
  const [u] = await ctx.db.query<UserRow>("select * from admin_users where id = $1 and disabled_at is null", [c.admin_id]);
  if (!u || (u.locked_until && new Date(u.locked_until) > ctx.now)) throw new AppError("unauthorized");
  if (!(await consumeTotp(ctx, ctx.db, u.id, u.totp_secret_enc, code))) {
    const fails = u.failed_logins + 1;
    if (fails >= MAX_FAILED) {
      await ctx.db.query("update admin_users set failed_logins = 0, locked_until = $2 where id = $1", [u.id, new Date(ctx.now.getTime() + LOCK_MS)]);
      await ctx.db.query("update admin_login_challenges set used_at = $2 where id = $1", [c.id, ctx.now]);
      await audit(ctx.db, ctx, u.id, "login_locked");
      throw new AppError("unauthorized");
    }
    await ctx.db.query("update admin_users set failed_logins = $2 where id = $1", [u.id, fails]);
    throw new AppError("invalid_input", { code: "invalid" });
  }
  return ctx.db.tx(async (q) => {
    const used = await q.query("update admin_login_challenges set used_at = $2 where id = $1 and used_at is null returning id", [c.id, ctx.now]);
    if (!used.length) throw new AppError("unauthorized");
    await q.query("update admin_users set failed_logins = 0, locked_until = null, last_login_at = $2 where id = $1", [u.id, ctx.now]);
    const admin: Admin = { id: u.id, email: u.email, role: u.role };
    await audit(q, ctx, u.id, "login");
    return { admin, ...(await createSession(ctx, q, u.id)) };
  });
}

/** Oturum çerezinden yönetici (yoksa null). Hareketsizlik sınırını uygular ve son görülmeyi günceller. */
export async function adminFromSession(ctx: Ctx, token: string | undefined): Promise<Admin | null> {
  if (!looksLikeToken(token)) return null;
  const [s] = await ctx.db.query<{ id: string; admin_id: string; last_seen_at: Date; email: string; role: Role }>(
    `select s.id, s.admin_id, s.last_seen_at, u.email, u.role
       from admin_sessions s join admin_users u on u.id = s.admin_id
      where s.session_hash = $1 and s.revoked_at is null and s.expires_at > $2 and u.disabled_at is null`,
    [h(ctx, "session", token), ctx.now],
  );
  if (!s) return null;
  if (ctx.now.getTime() - new Date(s.last_seen_at).getTime() > IDLE_MS) {
    await ctx.db.query("update admin_sessions set revoked_at = $2 where id = $1", [s.id, ctx.now]);
    return null;
  }
  await ctx.db.query("update admin_sessions set last_seen_at = $2 where id = $1", [s.id, ctx.now]);
  return { id: s.admin_id, email: s.email, role: s.role };
}

export async function requireAdmin(ctx: Ctx, token: string | undefined, min: Role = "viewer"): Promise<Admin> {
  const a = await adminFromSession(ctx, token);
  if (!a) throw new AppError("unauthorized");
  if (!hasRole(a, min)) throw new AppError("forbidden");
  return a;
}

export async function logout(ctx: Ctx, token: string | undefined) {
  if (!looksLikeToken(token)) return;
  await ctx.db.query("update admin_sessions set revoked_at = $2 where session_hash = $1 and revoked_at is null", [h(ctx, "session", token), ctx.now]);
}

/** Hassas işlemlerden önce yeniden doğrulama: geçerli, kullanılmamış bir TOTP kodu. */
export async function reauth(ctx: Ctx, q: Queryable, admin: Admin, code: unknown) {
  const [u] = await q.query<{ totp_secret_enc: string }>("select totp_secret_enc from admin_users where id = $1", [admin.id]);
  if (!u || !(await consumeTotp(ctx, q, admin.id, u.totp_secret_enc, code))) throw new AppError("reauth_required");
}

/** Temizlik: eski giriş jetonları, kullanılmış TOTP adımları ve süresi geçmiş oturumlar. */
export async function cleanupAdmin(ctx: Ctx) {
  const old = new Date(ctx.now.getTime() - 86400_000);
  await ctx.db.query("delete from admin_login_challenges where expires_at < $1", [old]);
  await ctx.db.query("delete from admin_totp_used where step < $1", [totpStep(ctx.now.getTime()) - 20]);
  await ctx.db.query("delete from admin_sessions where expires_at < $1 or revoked_at < $1", [old]);
}

export { totpStep };
