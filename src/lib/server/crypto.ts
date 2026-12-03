import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** CSPRNG, base64url. 32 bayt = 256 bit. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Herkese açık kutu kısa adı: 128 bit rastgele (22 karakter). */
export function newPublicSlug(): string {
  return randomBytes(16).toString("base64url");
}

/** Token/oturum değerlerinin veritabanında tutulan biçimi: HMAC-SHA256(pepper, değer). */
export function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value, "utf8").digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Biçim kontrolü: yalnızca base64url ve makul uzunluk (veritabanına çöp gitmesin). */
export function looksLikeToken(value: unknown, min = 20, max = 128): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max && /^[A-Za-z0-9_-]+$/.test(value);
}

/** Kısa ömürlü sır içeren sonuçlar için AES-256-GCM. Anahtar sırdan türetilir. */
export function encrypt(secret: string, plaintext: string): string {
  const key = createHash("sha256").update(`enc:${secret}`).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(secret: string, payload: string): string {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const key = createHash("sha256").update(`enc:${secret}`).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
