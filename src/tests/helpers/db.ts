import { createPgliteDb, migrate, type Db } from "@/lib/server/db";
import type { Ctx } from "@/lib/server/context";
import { resolveCampaign } from "@/lib/campaign";
import { createMemoryStorage, type Storage } from "@/lib/server/storage";
import { createMemoryMailer, type Mailer } from "@/lib/server/mail";

export const UNLOCK = Date.parse("2026-12-31T21:00:00.000Z");
export const BEFORE = new Date(UNLOCK - 7 * 86400_000);

const secrets = {
  ownerTokenPepper: "test-owner-pepper-0123456789abcdef0123",
  senderTokenPepper: "test-sender-pepper-0123456789abcdef012",
  sessionSecret: "test-session-secret-0123456789abcdef01",
};

/** Her test dosyası için temiz, bellek içi ve migration uygulanmış Postgres (PGlite). */
export async function freshDb(): Promise<Db> {
  const db = await createPgliteDb();
  await migrate(db);
  return db;
}

/** Enjekte edilen test saati: production saatine dokunmaz. */
export function ctxAt(db: Db, now: Date | number, storage: Storage = sharedStorage, mailer: Mailer = sharedMailer): Ctx {
  return {
    db,
    now: new Date(now),
    campaign: resolveCampaign("new-year-2027", "test"),
    secrets,
    storage,
    mailer,
    siteUrl: "https://test.invalid",
  };
}

/** Testlerde bellek içi dosya deposu (her test dosyası kendi modül örneğini alır). */
export const sharedStorage = createMemoryStorage();
/** Testlerde bellek içi e-posta (gerçek gönderim yok). */
export const sharedMailer = createMemoryMailer();
