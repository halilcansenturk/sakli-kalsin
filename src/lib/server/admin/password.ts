import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

/** scrypt (N=2^15, r=8, p=1, 64 bayt). Biçim: `scrypt$N$r$p$tuz$özet` (base64url). */
const N = 2 ** 15;
const R = 8;
const P = 1;
const LEN = 64;
const OPTS = { N, r: R, p: P, maxmem: 128 * N * R * 2 };

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 200;

export function passwordProblem(pw: unknown): "tooShort" | "tooLong" | "invalid" | null {
  if (typeof pw !== "string") return "invalid";
  const len = [...pw].length;
  if (len < PASSWORD_MIN) return "tooShort";
  if (len > PASSWORD_MAX) return "tooLong";
  return null;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const dk = await scrypt(pw.normalize("NFKC"), salt, LEN, OPTS);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${dk.toString("base64url")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], "base64url");
  const want = Buffer.from(parts[5], "base64url");
  const got = await scrypt(pw.normalize("NFKC"), salt, want.length, { N: n, r, p, maxmem: 128 * n * r * 2 });
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Kullanıcı yokken de aynı süre harcanır (e-posta varlığı zamanlamayla anlaşılmasın). */
let dummy: Promise<string> | null = null;
export async function burnPasswordTime(pw: string) {
  dummy ??= hashPassword("sakli-kalsin-dummy-password");
  await verifyPassword(pw, await dummy);
}
