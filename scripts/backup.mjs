#!/usr/bin/env node
/**
 * Canlı verinin yerel yedeği: veritabanındaki tüm tablolar (NDJSON) + Supabase Storage'daki
 * kalıcı medya dosyaları. Şema yedeğe alınmaz; `supabase/migrations/` ile yeniden kurulur.
 *
 *   node scripts/backup.mjs --env .env.production.local --out D:/sakli-kalsin-yedek
 *   node scripts/backup.mjs --env .env.production.local --out D:/sakli-kalsin-yedek --no-media
 *
 * Çıktı: <out>/<UTC zaman damgası>/{db/<tablo>.ndjson, media/..., manifest.json}
 * Yedek kişisel veri ve sır içerir: Git'e girmemeli, depo klasörünün DIŞINA yazılmalı.
 * Yalnız okur; canlı veride hiçbir şeyi değiştirmez.
 */
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createRequire } from "node:module";
import { finished } from "node:stream/promises";

const args = process.argv.slice(2);
const arg = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const envFile = arg("--env") ?? ".env.production.local";
const outRoot = resolve(arg("--out") ?? "../sakli-kalsin-yedek");
const withMedia = !args.includes("--no-media");

const rel = relative(resolve("."), outRoot);
if (!rel || !(rel.startsWith("..") || isAbsolute(rel))) {
  console.error("Yedek depo klasörünün içine yazılamaz (Git'e girme riski). --out ile dışarıda bir yer ver.");
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
if (!env.DATABASE_URL) {
  console.error(`${envFile} içinde DATABASE_URL yok.`);
  process.exit(1);
}

const pg = createRequire(resolve("package.json"))("postgres");
const postgres = pg.default ?? pg;
const sql = postgres(env.DATABASE_URL, { prepare: false, max: 1, idle_timeout: 5 });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dir = join(outRoot, stamp);
mkdirSync(join(dir, "db"), { recursive: true });
const manifest = { createdAt: new Date().toISOString(), source: envFile, tables: {}, media: null };

// --- Veritabanı: her tablo tek bir tutarlı anlık görüntüden (REPEATABLE READ) ---
const t0 = Date.now();
await sql.begin("isolation level repeatable read read only", async (tx) => {
  const tables = await tx`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`;
  for (const { table_name: t } of tables) {
    const file = join(dir, "db", `${t}.ndjson`);
    const ws = createWriteStream(file);
    let rows = 0;
    for await (const batch of tx`select * from ${tx(t)}`.cursor(500)) {
      for (const r of batch) ws.write(JSON.stringify(r) + "\n");
      rows += batch.length;
    }
    ws.end();
    await finished(ws);
    manifest.tables[t] = rows;
  }
});
await sql.end();
const totalRows = Object.values(manifest.tables).reduce((a, b) => a + b, 0);
console.log(`Veritabanı: ${Object.keys(manifest.tables).length} tablo, ${totalRows} satır (${((Date.now() - t0) / 1000).toFixed(1)} sn)`);

// --- Medya: Supabase Storage'daki kalıcı dosyalar (geçici staging/ hariç) ---
if (withMedia) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY yok; medya atlandı.");
  } else {
    if (env.R2_ACCOUNT_ID) console.warn("Uyarı: R2 ayarlı görünüyor; bu betik yalnız Supabase Storage'ı yedekler.");
    const base = env.SUPABASE_URL.replace(/\/$/, "") + "/storage/v1";
    const bucket = env.R2_BUCKET || "memory-media";
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    const headers = key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

    const list = async (prefix) => {
      const out = [];
      for (let offset = 0; ; offset += 1000) {
        const res = await fetch(`${base}/object/list/${bucket}`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
        });
        if (!res.ok) throw new Error(`Liste alınamadı (${prefix || "/"}): ${res.status}`);
        const page = await res.json();
        out.push(...page);
        if (page.length < 1000) break;
      }
      return out;
    };
    const walk = async (prefix, acc) => {
      for (const it of await list(prefix)) {
        const p = prefix ? `${prefix}/${it.name}` : it.name;
        if (it.id === null) {
          if (p === "staging") continue; // yarım kalmış yüklemeler; yedeğe değmez
          await walk(p, acc);
        } else acc.push(p);
      }
      return acc;
    };

    const t1 = Date.now();
    const files = await walk("", []);
    let bytes = 0;
    let failed = 0;
    for (const [i, p] of files.entries()) {
      const res = await fetch(`${base}/object/${bucket}/${p.split("/").map(encodeURIComponent).join("/")}`, { headers });
      if (!res.ok) {
        failed++;
        console.warn(`  indirilemedi: ${p} (${res.status})`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const target = join(dir, "media", ...p.split("/"));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, buf);
      bytes += buf.length;
      if ((i + 1) % 100 === 0) console.log(`  ${i + 1}/${files.length} dosya…`);
    }
    manifest.media = { bucket, files: files.length - failed, failed, bytes };
    const expected = manifest.tables.media_assets;
    if (expected !== undefined && expected !== files.length - failed) {
      console.warn(`Uyarı: veritabanında ${expected} medya kaydı var, depodan ${files.length - failed} dosya indirildi.`);
    }
    console.log(`Medya: ${files.length - failed} dosya, ${(bytes / 1048576).toFixed(1)} MB${failed ? `, ${failed} hata` : ""} (${((Date.now() - t1) / 1000).toFixed(1)} sn)`);
  }
}

writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`Yedek: ${dir}`);
if (manifest.media?.failed) process.exit(2);
