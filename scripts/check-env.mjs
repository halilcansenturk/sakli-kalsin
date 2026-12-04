// Production/preview ortam değişkenlerini denetler. Değerleri YAZDIRMAZ; yalnız ad + sorun.
// Kullanım:
//   npm run check:env                          → mevcut süreç ortamı (ör. Vercel build adımı)
//   npm run check:env -- --file .env.production.local
//   npm run check:env -- --target preview
// Hata varsa çıkış kodu 1, yalnız uyarı varsa 0.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { checkEnv } from "./env-rules.mjs";

const args = process.argv.slice(2);
const arg = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

const file = arg("--file");
const vercelEnv = process.env.VERCEL_ENV;
const target = arg("--target") ?? (vercelEnv === "preview" ? "preview" : "production");
if (!["production", "preview"].includes(target)) {
  console.error("--target production ya da preview olmalı.");
  process.exit(2);
}

let env = process.env;
if (file) {
  try {
    env = parseEnv(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`Dosya okunamadı: ${file} (${e.code ?? "hata"})`);
    process.exit(2);
  }
}

const findings = checkEnv(env, { target });
const errors = findings.filter((f) => f.level === "error");
const warns = findings.filter((f) => f.level === "warn");

console.log(`Ortam denetimi — hedef: ${target}${file ? `, dosya: ${file}` : ""}`);
for (const f of errors) console.log(`  HATA   ${f.name}: ${f.message}`);
for (const f of warns) console.log(`  UYARI  ${f.name}: ${f.message}`);
console.log(errors.length ? `\n${errors.length} hata, ${warns.length} uyarı. Dağıtım için hazır DEĞİL.` : `\nHata yok, ${warns.length} uyarı.`);
process.exit(errors.length ? 1 : 0);
