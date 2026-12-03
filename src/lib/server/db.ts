import "server-only";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Sunucu tarafı veritabanı erişimi.
 * - Production / staging: DATABASE_URL (Supabase Postgres bağlantı dizesi, yalnız sunucu).
 * - Geliştirme: DATABASE_URL yoksa `.data/pglite` altında gömülü Postgres (PGlite).
 *   Bu açıkça geliştirme modudur; production'da DATABASE_URL zorunludur.
 */

export type Row = Record<string, unknown>;
export interface Queryable {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
  kind: "postgres" | "pglite";
}

export async function createPostgresDb(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  // prepare:false → Supabase havuzlayıcısı (transaction mode) ile uyumlu.
  const sql = postgres(url, { prepare: false, max: 5, idle_timeout: 20, onnotice: () => {} });
  type Unsafe = { unsafe: (text: string, params?: never[]) => PromiseLike<unknown> };
  const wrap = (s: Unsafe): Queryable => ({
    async query<T extends Row>(text: string, params: unknown[] = []) {
      const rows = await s.unsafe(text, params as never[]);
      return rows as unknown as T[];
    },
  });
  return {
    kind: "postgres",
    ...wrap(sql),
    async tx(fn) {
      return (await sql.begin((t) => fn(wrap(t)))) as never;
    },
    async exec(text) {
      await sql.unsafe(text);
    },
    async close() {
      await sql.end({ timeout: 5 });
    },
  };
}

export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.waitReady;
  // PGlite tek bağlantılıdır; işlemleri sıraya koyarak iç içe çağrı karışmasını önleriz.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.catch(() => {});
    return next;
  };
  return {
    kind: "pglite",
    query: <T extends Row>(text: string, params: unknown[] = []) =>
      serial(async () => (await pg.query<T>(text, params)).rows),
    tx: (fn) =>
      serial(() =>
        pg.transaction((t) =>
          fn({ query: async <T extends Row>(text: string, params: unknown[] = []) => (await t.query<T>(text, params)).rows }),
        ),
      ),
    exec: (text) => serial(async () => void (await pg.exec(text))),
    close: () => pg.close(),
  };
}

/**
 * Migration'lar çalışma anında yalnız geliştirme/testte (PGlite) okunur; production'da
 * `npm run db:migrate` kullanılır. Bu yüzden dosya erişimi derleme izlemesinin dışında tutulur
 * (aksi hâlde tüm proje sunucu paketine girer).
 */
export function migrationsDir() {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "supabase", "migrations");
}

/** Sıralı migration'ları uygular; uygulanmış olanları atlar. */
export async function migrate(db: Db, dir = migrationsDir()): Promise<string[]> {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const files = readdirSync(/*turbopackIgnore: true*/ dir).filter((f) => f.endsWith(".sql")).sort();
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = readFileSync(/*turbopackIgnore: true*/ path.join(dir, f), "utf8");
    // Çok ifadeli SQL'i ve kaydını tek işlemde çalıştır (hata olursa hiçbiri uygulanmaz).
    await db.exec(`begin;\n${sql}\ninsert into schema_migrations(name) values ('${f.replace(/'/g, "''")}');\ncommit;`);
    applied.push(f);
  }
  return applied;
}

const g = globalThis as unknown as { __skDb?: Promise<Db> };

/** Uygulama genelinde tek bağlantı (HMR sırasında da korunur). */
export function getDb(): Promise<Db> {
  if (!g.__skDb) {
    g.__skDb = (async () => {
      const url = process.env.DATABASE_URL;
      if (url) return createPostgresDb(url);
      if (process.env.NODE_ENV === "production") {
        throw new Error("DATABASE_URL tanımlı değil. Production'da veritabanı bağlantısı zorunludur.");
      }
      console.warn("[sakli-kalsin] GELİŞTİRME MODU: DATABASE_URL yok, yerel PGlite (.data/pglite) kullanılıyor.");
      const db = await createPgliteDb(path.join(process.cwd(), ".data", "pglite"));
      await migrate(db);
      return db;
    })().catch((e) => {
      g.__skDb = undefined;
      throw e;
    });
  }
  return g.__skDb;
}
