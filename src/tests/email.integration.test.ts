// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, deleteBox, getOwnerView } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import {
  confirmRecovery,
  getOwnerEmail,
  processOutbox,
  requestRecovery,
  suppressAddress,
  unsubscribe,
  updateOwnerEmail,
  verifyEmailToken,
} from "@/lib/server/email";
import { createMemoryMailer, MailError, type MemoryMailer } from "@/lib/server/mail";
import { verifySvix } from "@/lib/server/webhook";
import { BEFORE, UNLOCK, ctxAt, freshDb, sharedStorage } from "./helpers/db";

let db: Db;
let mailer: MemoryMailer;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});
beforeEach(() => {
  mailer = createMemoryMailer();
});

const at = (ms: number) => ctxAt(db, ms, sharedStorage, mailer);
const T0 = BEFORE.getTime();
const before = (offset = 0) => at(T0 + offset);
const after = (offset = 60_000) => at(UNLOCK + offset);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
};
const tokenFrom = (text: string) => /#([A-Za-z0-9_-]{20,})/.exec(text)?.[1] ?? "";
const lastTo = (to: string) => [...mailer.sent].reverse().find((m) => m.to === to)!;

let n = 0;
async function boxWithEmail(email = `kisi${++n}@example.com`, offset = 0) {
  const b = await createBox(before(offset), { displayName: `Kutu ${n}`, email }, null);
  return { b, email };
}
async function verified(offset = 0) {
  const r = await boxWithEmail(undefined, offset);
  await processOutbox(before(offset));
  await verifyEmailToken(before(offset), tokenFrom(lastTo(r.email).text));
  mailer.sent.length = 0; // doğrulama e-postası sayılmasın
  return r;
}
/** Kuyruktaki diğer testlerin işlerini temizler (her test kendi gönderimlerini ölçsün). */
async function drainAll(ctx = after(10 * 86400_000)) {
  await processOutbox(ctx, 1000);
  mailer.sent.length = 0;
}

describe("doğrulama", () => {
  it("e-postasız kutu: hiçbir iş kuyruğa girmez", async () => {
    const b = await createBox(before(), { displayName: "Sessiz", email: "" }, null);
    const rows = await db.query("select 1 from email_outbox o join boxes x on x.id = o.box_id where x.public_slug = $1", [b.slug]);
    expect(rows).toHaveLength(0);
  });

  it("kutu oluşturunca doğrulama e-postası gider; DB'de açık token yok; açık onayla doğrulanır", async () => {
    const { email } = await boxWithEmail();
    const r = await processOutbox(before());
    expect(r.sent).toBeGreaterThanOrEqual(1);
    const mail = lastTo(email);
    expect(mail.subject).toContain("doğrula");
    expect(mail.html).toContain("https://test.invalid/tr/verify-email#");
    const token = tokenFrom(mail.text);
    expect(token.length).toBeGreaterThan(30);
    const leaks = await db.query("select 1 from email_tokens where token_hash = $1", [token]);
    expect(leaks).toHaveLength(0); // yalnız hash saklanır
    expect(await verifyEmailToken(before(), token)).toEqual({ status: "verified" });
    expect(await verifyEmailToken(before(), token)).toEqual({ status: "already" });
  });

  it("süresi dolmuş ve sahte token reddedilir", async () => {
    const { email } = await boxWithEmail();
    await processOutbox(before());
    const token = tokenFrom(lastTo(email).text);
    expect(await code(verifyEmailToken(before(25 * 3600_000), token))).toBe("unauthorized");
    expect(await code(verifyEmailToken(before(), "x".repeat(43)))).toBe("unauthorized");
  });

  it("adres değişince eski bağlantı geçersizleşir; yeni adrese doğrulama gider", async () => {
    const { b, email } = await boxWithEmail();
    await processOutbox(before());
    const oldToken = tokenFrom(lastTo(email).text);
    const e = await updateOwnerEmail(before(1000), b.slug, b.ownerSessionToken, { email: "Yeni.Adres@Example.com " });
    expect(e).toEqual({ email: "yeni.adres@example.com", verified: false, reminderOptIn: true });
    expect(await code(verifyEmailToken(before(2000), oldToken))).toBe("unauthorized");
    await processOutbox(before(2000));
    expect(await verifyEmailToken(before(3000), tokenFrom(lastTo("yeni.adres@example.com").text))).toEqual({ status: "verified" });
  });

  it("yeniden gönderme sınırlıdır (saatte 3)", async () => {
    const { b } = await boxWithEmail();
    const tok = b.ownerSessionToken;
    expect(await code(updateOwnerEmail(before(1), b.slug, tok, { resend: true }))).toBe("ok");
    expect(await code(updateOwnerEmail(before(2), b.slug, tok, { resend: true }))).toBe("ok");
    expect(await code(updateOwnerEmail(before(3), b.slug, tok, { resend: true }))).toBe("too_many_requests");
    expect(await code(updateOwnerEmail(before(3700_000), b.slug, tok, { resend: true }))).toBe("ok");
  });

  it("e-posta yalnız sahibine döner; geçersiz adres reddedilir; kaldırılabilir", async () => {
    const { b, email } = await boxWithEmail();
    expect(await code(getOwnerEmail(before(), b.slug, undefined))).toBe("unauthorized");
    expect((await getOwnerEmail(before(), b.slug, b.ownerSessionToken))?.email).toBe(email);
    expect(await code(updateOwnerEmail(before(), b.slug, b.ownerSessionToken, { email: "olmaz" }))).toBe("invalid_input");
    expect(await updateOwnerEmail(before(), b.slug, b.ownerSessionToken, { email: null })).toBeNull();
    expect(await getOwnerEmail(before(), b.slug, b.ownerSessionToken)).toBeNull();
  });
});

describe("1 Ocak hatırlatması", () => {
  it("açılıştan önce gönderilmez; sonra tek kez gider; içerikte hatıra yok; tekrar çağrı çift göndermez", async () => {
    await drainAll(before());
    const { b, email } = await verified();
    await submitMemory(before(), b.slug, undefined, { senderName: "Gizli Ece", message: "Çok özel bir sır" }, null);
    await processOutbox(before(60_000));
    expect(mailer.sent.filter((m) => m.to === email)).toHaveLength(0); // açılıştan önce hatırlatma yok
    const r1 = await processOutbox(after());
    const r2 = await processOutbox(after(120_000));
    const reminders = mailer.sent.filter((m) => m.to === email && m.subject.includes("zamanı geldi"));
    expect(reminders).toHaveLength(1);
    expect(r1.sent).toBeGreaterThanOrEqual(1);
    expect(r2.sent).toBe(0);
    const m = reminders[0];
    expect(m.html).not.toContain("Çok özel bir sır");
    expect(m.html).not.toContain("Gizli Ece");
    expect(m.html).toContain(`/tr/box/${b.slug}`);
    expect(m.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("doğrulanmamış, hatırlatmayı kapatmış veya silinmiş kutuya gitmez", async () => {
    await drainAll(before());
    const u = await boxWithEmail();
    const off = await verified();
    await updateOwnerEmail(before(), off.b.slug, off.b.ownerSessionToken, { reminderOptIn: false });
    const del = await verified();
    await deleteBox(before(), del.b.slug, del.b.ownerSessionToken, del.b.slug);
    mailer.sent.length = 0;
    await processOutbox(after(), 1000);
    expect(mailer.sent.map((m) => m.to)).not.toContain(u.email);
    expect(mailer.sent.map((m) => m.to)).not.toContain(off.email);
    expect(mailer.sent.map((m) => m.to)).not.toContain(del.email);
    const left = await db.query("select 1 from email_outbox o join boxes x on x.id = o.box_id where x.public_slug = $1", [del.b.slug]);
    expect(left).toHaveLength(0);
  });

  it("e-posta servisi çökse de kutu tam vaktinde açılır; geçici hata geri çekilerek yeniden denenir", async () => {
    await drainAll(before());
    const { b, email } = await verified();
    await submitMemory(before(), b.slug, undefined, { message: "Merhaba" }, null);
    mailer.failWith = new MailError("transient", "http_503");
    const r = await processOutbox(after());
    expect(r.retried).toBeGreaterThanOrEqual(1);
    const view = await getOwnerView(after(), b.slug, b.ownerSessionToken);
    expect(view.state).toBe("open");
    mailer.failWith = null;
    expect((await processOutbox(after(61_000))).sent).toBe(0); // backoff henüz dolmadı
    await processOutbox(after(5 * 60_000));
    expect(mailer.sent.filter((m) => m.to === email && m.subject.includes("zamanı geldi"))).toHaveLength(1);
  });

  it("kalıcı hata işi 'failed' yapar; tekrar denenmez", async () => {
    await drainAll(before());
    const { email } = await verified();
    mailer.failWith = new MailError("permanent", "http_422");
    const r = await processOutbox(after());
    expect(r.failed).toBeGreaterThanOrEqual(1);
    mailer.failWith = null;
    await processOutbox(after(86400_000));
    expect(mailer.sent.filter((m) => m.to === email)).toHaveLength(0);
  });

  it("yarıda kalan iş (lease süresi dolmuş) yeniden alınır; eşzamanlı iki çağrı aynı işi göndermez", async () => {
    await drainAll(before());
    const a = await verified();
    const c = await verified();
    // Bir işi "gönderiliyor" durumunda bırak (çöken worker benzetimi).
    await db.query(
      `update email_outbox set status = 'sending', lease_until = $2
        where box_id = (select id from boxes where public_slug = $1) and kind = 'unlock_reminder'`,
      [a.b.slug, new Date(UNLOCK + 30_000)],
    );
    const [r1, r2] = await Promise.all([processOutbox(after()), processOutbox(after())]);
    expect(r1.claimed + r2.claimed).toBeGreaterThanOrEqual(2);
    const toA = mailer.sent.filter((m) => m.to === a.email);
    const toC = mailer.sent.filter((m) => m.to === c.email);
    expect(toA).toHaveLength(1);
    expect(toC).toHaveLength(1);
  });

  it("tek tık abonelikten çıkma: imza doğruysa hatırlatma iptal; sahte imza reddedilir", async () => {
    await drainAll(before());
    const { b, email } = await verified();
    const [row] = await db.query<{ id: string }>("select id from boxes where public_slug = $1", [b.slug]);
    expect(await code(unsubscribe(before(), row.id, 1, "sahte"))).toBe("unauthorized");
    const sig = createHmac("sha256", "test-session-secret-0123456789abcdef01").update(`unsub:${row.id}:1`).digest("hex");
    await unsubscribe(before(), row.id, "1", sig);
    expect((await getOwnerEmail(before(), b.slug, b.ownerSessionToken))?.reminderOptIn).toBe(false);
    await processOutbox(after(), 1000);
    expect(mailer.sent.filter((m) => m.to === email)).toHaveLength(0);
  });

  it("geri dönen/şikâyet eden adres bastırılır; hatırlatma gitmez", async () => {
    await drainAll(before());
    const { email } = await verified();
    await suppressAddress(before(), email.toUpperCase(), "complaint");
    await processOutbox(after(), 1000);
    expect(mailer.sent.filter((m) => m.to === email)).toHaveLength(0);
  });
});

describe("erişim kurtarma", () => {
  it("doğrulanmış adrese tek kullanımlık bağlantı; yeni sahip oturumu açar; ikinci kez çalışmaz", async () => {
    await drainAll(before());
    const { b, email } = await verified();
    await requestRecovery(before(), { email: email.toUpperCase() });
    await processOutbox(before(1000));
    const mail = lastTo(email);
    expect(mail.html).toContain("/tr/recover/confirm#");
    const token = tokenFrom(mail.text);
    const r = await confirmRecovery(before(2000), token);
    expect(r.slug).toBe(b.slug);
    const view = await getOwnerView(before(3000), b.slug, r.sessionToken);
    expect(view.state).toBe("locked");
    expect(await code(confirmRecovery(before(4000), token))).toBe("unauthorized");
  });

  it("bilinmeyen veya doğrulanmamış adreste aynı yanıt, e-posta gitmez; süre 30 dk", async () => {
    await drainAll(before());
    const u = await boxWithEmail();
    await processOutbox(before());
    mailer.sent.length = 0;
    expect(await code(requestRecovery(before(), { email: "yok@example.com" }))).toBe("ok");
    expect(await code(requestRecovery(before(), { email: u.email }))).toBe("ok");
    expect(await code(requestRecovery(before(), { slug: u.b.slug }))).toBe("ok");
    await processOutbox(before(1000));
    expect(mailer.sent).toHaveLength(0);

    const v = await verified();
    await requestRecovery(before(), { slug: v.b.slug });
    await processOutbox(before(1000));
    const token = tokenFrom(lastTo(v.email).text);
    expect(await code(confirmRecovery(before(31 * 60_000), token))).toBe("unauthorized");
  });

  it("kurtarma isteği kutu başına saatte 3 ile sınırlı", async () => {
    await drainAll(before());
    const { email } = await verified();
    for (let i = 0; i < 6; i++) await requestRecovery(before(i), { email });
    await processOutbox(before(1000), 100);
    expect(mailer.sent.filter((m) => m.to === email)).toHaveLength(3);
  });
});

describe("webhook imzası (Svix)", () => {
  const secret = "whsec_" + Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
  const sign = (id: string, ts: number, body: string) =>
    "v1," + createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${ts}.${body}`).digest("base64");
  it("doğru imza kabul, değiştirilmiş gövde/eski zaman reddedilir", () => {
    const now = Date.now();
    const ts = Math.floor(now / 1000);
    const body = '{"type":"email.bounced"}';
    const h = { id: "msg_1", timestamp: String(ts), signature: `v1,abc ${sign("msg_1", ts, body)}` };
    expect(verifySvix(secret, h, body, now)).toBe(true);
    expect(verifySvix(secret, h, body + " ", now)).toBe(false);
    expect(verifySvix(secret, h, body, now + 10 * 60_000)).toBe(false);
    expect(verifySvix(secret, { ...h, signature: null }, body, now)).toBe(false);
  });
});
