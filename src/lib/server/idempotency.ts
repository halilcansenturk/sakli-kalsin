import "server-only";
import type { Ctx } from "./context";
import type { Queryable } from "./db";
import { decrypt, encrypt, hmac, sha256 } from "./crypto";
import { AppError } from "./errors";

const TTL_MS = 15 * 60 * 1000;

export type IdemKey = { scope: string; key: string; request: unknown } | null;

/** Aynı anahtarla yapılmış önceki başarılı işlemin sonucunu döner (varsa). */
export async function idemLookup<T>(ctx: Ctx, idem: IdemKey, q: Queryable = ctx.db): Promise<T | null> {
  if (!idem) return null;
  const keyHash = hmac(ctx.secrets.sessionSecret, `idem:${idem.key}`);
  const [row] = await q.query<{ request_hash: string; result: string }>(
    "select request_hash, result from mutation_idempotency where scope = $1 and key_hash = $2 and expires_at > $3",
    [idem.scope, keyHash, ctx.now],
  );
  if (!row) return null;
  if (row.request_hash !== sha256(JSON.stringify(idem.request))) throw new AppError("idempotency_conflict");
  return JSON.parse(decrypt(ctx.secrets.sessionSecret, row.result)) as T;
}

/** Sonucu işlemle aynı transaction içinde, şifreli ve kısa ömürlü olarak kaydeder. */
export async function idemStore(ctx: Ctx, idem: IdemKey, result: unknown, q: Queryable): Promise<void> {
  if (!idem) return;
  const keyHash = hmac(ctx.secrets.sessionSecret, `idem:${idem.key}`);
  await q.query(
    `insert into mutation_idempotency (scope, key_hash, request_hash, result, expires_at)
     values ($1, $2, $3, $4, $5)`,
    [
      idem.scope,
      keyHash,
      sha256(JSON.stringify(idem.request)),
      encrypt(ctx.secrets.sessionSecret, JSON.stringify(result)),
      new Date(ctx.now.getTime() + TTL_MS),
    ],
  );
}

export function isUniqueViolation(e: unknown, constraintHint?: string): boolean {
  const err = e as { code?: string; constraint_name?: string; constraint?: string; message?: string };
  if (err?.code !== "23505") return false;
  if (!constraintHint) return true;
  const name = err.constraint_name ?? err.constraint ?? err.message ?? "";
  return name.includes(constraintHint);
}

/** İstemcinin gönderdiği Idempotency-Key başlığını doğrular (UUID benzeri, kısa). */
export function parseIdemHeader(value: string | null): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_-]{16,80}$/.test(value) ? value : null;
}
