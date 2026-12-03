// Production/staging veritabanına migration uygular: DATABASE_URL=... npm run db:migrate
// Uygulanan dosyalar schema_migrations tablosuna yazılır; tekrar çalıştırmak güvenlidir.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL tanımlı değil.");
  process.exit(1);
}
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
try {
  await sql.unsafe("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    await sql.begin(async (t) => {
      await t.unsafe(readFileSync(path.join(dir, file), "utf8"));
      await t`insert into schema_migrations (name) values (${file})`;
    });
    console.log("uygulandı:", file);
  }
  console.log("migration tamam.");
} finally {
  await sql.end({ timeout: 5 });
}
