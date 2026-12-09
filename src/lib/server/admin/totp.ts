import "server-only";
import { createHmac, randomBytes } from "node:crypto";

/**
 * RFC 6238 TOTP (SHA-1, 6 hane, 30 sn) — Google Authenticator, 1Password, Authy vb. ile uyumlu.
 * Dış bağımlılık yok; RFC test vektörleriyle doğrulanır.
 */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP_SECONDS = 30;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error("base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(key: Buffer, counter: number, digits = 6, algo: "sha1" | "sha256" | "sha512" = "sha1"): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac(algo, key).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const totpStep = (nowMs: number) => Math.floor(nowMs / 1000 / STEP_SECONDS);

export function totpAt(secretB32: string, nowMs: number): string {
  return hotp(base32Decode(secretB32), totpStep(nowMs));
}

/** Kodu ±1 adım saat kaymasıyla doğrular; eşleşen adımı döner (tekrar kullanım kontrolü için). */
export function matchTotp(secretB32: string, raw: unknown, nowMs: number): number | null {
  // Uygulamalar kodu "123 456" diye gösterir; boşluk/tire ile yazılan ya da yapıştırılan kod da kabul edilir.
  const code = typeof raw === "string" ? raw.replace(/[\s-]/g, "") : raw;
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const key = base32Decode(secretB32);
  const step = totpStep(nowMs);
  for (const s of [step, step - 1, step + 1]) if (hotp(key, s) === code) return s;
  return null;
}

export function otpauthUri(secretB32: string, account: string): string {
  const label = encodeURIComponent(`Saklı Kalsın Yönetim:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent("Saklı Kalsın Yönetim")}&algorithm=SHA1&digits=6&period=30`;
}
