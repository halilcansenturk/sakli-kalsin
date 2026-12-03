import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

export type Secrets = {
  ownerTokenPepper: string;
  senderTokenPepper: string;
  sessionSecret: string;
};

const NAMES = {
  ownerTokenPepper: "OWNER_TOKEN_PEPPER",
  senderTokenPepper: "SENDER_TOKEN_PEPPER",
  sessionSecret: "SESSION_SECRET",
} as const;

let cached: Secrets | null = null;

/**
 * Sırlar ortam değişkenlerinden okunur. Production'da eksikse hata verir.
 * Geliştirmede eksik olanlar `.data/dev-secrets.json` içinde rastgele üretilip saklanır
 * (Git'e girmez) — açıkça işaretli geliştirme modu.
 */
export function getSecrets(): Secrets {
  if (cached) return cached;
  const out = {} as Secrets;
  const missing: (keyof Secrets)[] = [];
  for (const [k, env] of Object.entries(NAMES) as [keyof Secrets, string][]) {
    const v = process.env[env];
    if (v && v.length >= 32) out[k] = v;
    else missing.push(k);
  }
  if (missing.length) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Eksik veya kısa (<32) sır: ${missing.map((m) => NAMES[m]).join(", ")}`);
    }
    const file = path.join(process.cwd(), ".data", "dev-secrets.json");
    let dev: Partial<Secrets> = {};
    if (existsSync(file)) dev = JSON.parse(readFileSync(file, "utf8")) as Partial<Secrets>;
    for (const m of missing) dev[m] ??= randomBytes(32).toString("base64url");
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(dev, null, 2));
    for (const m of missing) out[m] = dev[m]!;
    console.warn(`[sakli-kalsin] GELİŞTİRME MODU: ${missing.map((m) => NAMES[m]).join(", ")} .data/dev-secrets.json'dan okunuyor.`);
  }
  cached = out;
  return out;
}
