// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { RETENTION_DAYS, resolveCampaign } from "@/lib/campaign";
import { createBox, getPublicBox } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import { processOutbox, verifyEmailToken } from "@/lib/server/email";
import { purgeExpiredBoxes, scheduleDeletionWarnings } from "@/lib/server/retention";
import { createMemoryMailer } from "@/lib/server/mail";
import { BEFORE, UNLOCK, ctxAt, freshDb, sharedStorage } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});

const mailer = createMemoryMailer();
const at = (ms: number) => ctxAt(db, ms, sharedStorage, mailer);
const T0 = BEFORE.getTime();
const DELETE = Date.parse(resolveCampaign("new-year-2027", "test").deleteAt);
const tokenFrom = (text: string) => /#([A-Za-z0-9_-]{20,})/.exec(text)?.[1] ?? "";

async function verifiedBox(email: string) {
  const b = await createBox(at(T0), { displayName: "Saklama", email }, null);
  await processOutbox(at(T0));
  const m = [...mailer.sent].reverse().find((x) => x.to === email)!;
  await verifyEmailToken(at(T0), tokenFrom(m.text));
  return b;
}

describe("saklama süresi (açılış + 90 gün)", () => {
  it("kampanya tarihi: 1 Nisan 2027 00.00 TSİ = açılış + 90 gün; dev kampanyasında da aynı kural", () => {
    expect(new Date(DELETE).toISOString()).toBe("2027-03-31T21:00:00.000Z");
    expect(DELETE - UNLOCK).toBe(RETENTION_DAYS * 86400_000);
    const dev = resolveCampaign("dev-test", "development", "2026-12-05T10:00:00.000Z");
    expect(Date.parse(dev.deleteAt) - Date.parse(dev.unlockAt)).toBe(RETENTION_DAYS * 86400_000);
    expect(() => resolveCampaign("dev-test", "development", "2026-12-05T10:00:00.000Z", "2026-12-01T00:00:00.000Z")).toThrow();
  });

  it("silinmeden 14 gün önce: yalnız doğrulanmış + hatırlatma izinli adrese tek uyarı", async () => {
    const a = await verifiedBox("uyari@example.com");
    const off = await verifiedBox("kapali@example.com");
    await createBox(at(T0), { displayName: "Adressiz", email: "" }, null);
    // Hatırlatmaları kapatan kişi (imzalı bağlantı yolu e-posta testlerinde ayrıca doğrulanıyor).
    await db.query("update box_emails set reminder_opt_in = false where box_id = (select id from boxes where public_slug = $1)", [off.slug]);

    // 15 gün kala henüz yok.
    expect(await scheduleDeletionWarnings(at(DELETE - 15 * 86400_000))).toBe(0);
    const t = DELETE - 13 * 86400_000;
    mailer.sent.length = 0;
    await processOutbox(at(t)); // açılış hatırlatmaları bu noktada çıkar
    mailer.sent.length = 0;
    expect(await scheduleDeletionWarnings(at(t))).toBe(1);
    expect(await scheduleDeletionWarnings(at(t + 60_000))).toBe(0); // kutu başına bir kez
    await processOutbox(at(t));
    expect(mailer.sent.map((m) => m.to)).toEqual(["uyari@example.com"]);
    const m = mailer.sent[0];
    expect(m.subject).toContain("silinecek");
    expect(m.text).toContain("31 Mart 2027");
    expect(m.text).toContain(`/tr/box/${a.slug}`);
    expect(m.headers?.["List-Unsubscribe"]).toBeTruthy();
    expect(m.text).not.toContain(a.ownerSessionToken);
  });

  it("silme anından önce dokunulmaz; sonra kutu, hatıralar ve medya kalıcı olarak silinir", async () => {
    const b = await createBox(at(T0), { displayName: "Silinecek", email: "" }, null);
    await submitMemory(at(T0), b.slug, undefined, { message: "Kalıcı değil" }, null);
    const before = await purgeExpiredBoxes(at(DELETE - 1));
    expect(before).toEqual({ deleted: 0, remaining: false });
    expect(await getPublicBox(at(DELETE - 1), b.slug)).not.toBeNull();

    const r = await purgeExpiredBoxes(at(DELETE), 2);
    expect(r.deleted).toBe(2);
    expect(r.remaining).toBe(true);
    while ((await purgeExpiredBoxes(at(DELETE + 1000), 2)).remaining);
    const [{ boxes, memories, emails, outbox }] = await db.query<Record<string, number>>(
      `select (select count(*)::int from boxes) as boxes, (select count(*)::int from memories) as memories,
              (select count(*)::int from box_emails) as emails, (select count(*)::int from email_outbox) as outbox`,
    );
    expect({ boxes, memories, emails, outbox }).toEqual({ boxes: 0, memories: 0, emails: 0, outbox: 0 });
    expect(await getPublicBox(at(DELETE + 1000), b.slug)).toBeNull();
  });
});
