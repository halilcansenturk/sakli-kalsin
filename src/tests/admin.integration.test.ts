// @vitest-environment node
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, exchangeOwnerToken, getOwnerView, getPublicBox } from "@/lib/server/boxes";
import { exchangeSenderToken, submitMemory } from "@/lib/server/memories";
import { getPublicMemories, setVisibility } from "@/lib/server/public-box";
import { readJson } from "@/lib/server/http";
import { riskFlags } from "@/lib/server/moderation";
import { base32Decode, base32Encode, hotp, totpAt } from "@/lib/server/admin/totp";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/server/admin/password";
import {
  adminFromSession, createInvite, finishSetup, loginPassword, loginTotp, requireAdmin, startSetup, type Admin,
} from "@/lib/server/admin/auth";
import {
  adminDeleteBox, adminDeleteBoxes, adminReissueEditLink, adminRetryFailedEmails, adminReissueOwnerLink, authorizeAdminMedia, decideReport, findBoxesByEmail, getDashboard, listAdmins, listAudit, listBoxes, listReports, setAdminRole, setBoxStatus,
  setSetting, viewReportedContent,
} from "@/lib/server/admin/ops";
import { BEFORE, UNLOCK, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
  process.env.ADMIN_BOOTSTRAP_TOKEN = "bootstrap-token-for-tests-0123456789abcdef";
});
afterAll(async () => {
  delete process.env.ADMIN_BOOTSTRAP_TOKEN;
  await db.close();
});

const T0 = BEFORE.getTime();
const at = (t: number) => ctxAt(db, t);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return `${e.code}${e.details ? ":" + Object.values(e.details).join(",") : ""}`;
    throw e;
  }
};
const PW = "çok-güçlü-bir-şifre-2026";

/** Davet/bootstrap ile hesap kurar; dönen TOTP anahtarını da verir. */
async function setup(token: string, t: number, email?: string) {
  const s = await startSetup(at(t), token);
  const session = await finishSetup(at(t), { token, email, password: PW, secret: s.secret, sig: s.sig, code: totpAt(s.secret, t) });
  return { ...session, secret: s.secret };
}

let superAdmin: Admin;
let superSecret: string;
let superSession: string;

describe("TOTP ve şifre", () => {
  it("RFC 6238 test vektörleri (SHA-1)", () => {
    const key = Buffer.from("12345678901234567890");
    expect(base32Decode(base32Encode(key)).equals(key)).toBe(true);
    expect(hotp(key, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(hotp(key, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(hotp(key, Math.floor(1234567890 / 30), 8)).toBe("89005924");
  });

  it("scrypt: doğru şifre geçer, yanlış geçmez; politika", async () => {
    const h = await hashPassword(PW);
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(h).not.toContain(PW);
    expect(await verifyPassword(PW, h)).toBe(true);
    expect(await verifyPassword(PW + "x", h)).toBe(false);
    expect(passwordProblem("kısa")).toBe("tooShort");
    expect(passwordProblem(5)).toBe("invalid");
  });
});

describe("ilk kurulum, giriş ve oturum", () => {
  it("bootstrap jetonu ilk süper yöneticiyi kurar, sonra kalıcı olarak geçersizdir", async () => {
    const tok = process.env.ADMIN_BOOTSTRAP_TOKEN!;
    const s = await startSetup(at(T0), tok);
    // İmzası bozuk anahtar ve yanlış kod reddedilir.
    expect(await code(finishSetup(at(T0), { token: tok, email: "kurucu@example.com", password: PW, secret: s.secret, sig: "x".repeat(64), code: totpAt(s.secret, T0) }))).toBe("invalid_input:invalid");
    expect(await code(finishSetup(at(T0), { token: tok, email: "kurucu@example.com", password: PW, secret: s.secret, sig: s.sig, code: "000000" }))).toBe("invalid_input:invalid");
    expect(await code(finishSetup(at(T0), { token: tok, email: "kurucu@example.com", password: "kısa", secret: s.secret, sig: s.sig, code: totpAt(s.secret, T0) }))).toBe("invalid_input:tooShort");
    const r = await finishSetup(at(T0), { token: tok, email: "Kurucu@Example.com", password: PW, secret: s.secret, sig: s.sig, code: totpAt(s.secret, T0) });
    expect(r.admin).toMatchObject({ email: "kurucu@example.com", role: "super_admin" });
    superAdmin = r.admin;
    superSecret = s.secret;
    superSession = r.token;
    expect(await code(startSetup(at(T0), tok))).toBe("not_found");
    const [u] = await db.query<Record<string, string>>("select * from admin_users");
    expect(u.password_hash).not.toContain(PW);
    expect(u.totp_secret_enc).not.toContain(s.secret);
  });

  it("iki adımlı giriş; aynı TOTP kodu tekrar kullanılamaz; hareketsizlikte oturum düşer", async () => {
    const t = T0 + 90_000;
    expect(await code(loginPassword(at(t), "kurucu@example.com", "yanlis-sifre-123"))).toBe("unauthorized");
    expect(await code(loginPassword(at(t), "yok@example.com", PW))).toBe("unauthorized");
    const { challenge } = await loginPassword(at(t), "kurucu@example.com", PW);
    expect(await code(loginTotp(at(t), challenge, "123456"))).toBe("invalid_input:invalid");
    const s = await loginTotp(at(t), challenge, totpAt(superSecret, t));
    expect((await adminFromSession(at(t + 1000), s.token))?.role).toBe("super_admin");
    // Aynı jeton ikinci kez kullanılamaz; aynı kod yeni jetonla da reddedilir.
    expect(await code(loginTotp(at(t), challenge, totpAt(superSecret, t)))).toBe("unauthorized");
    const c2 = await loginPassword(at(t + 1000), "kurucu@example.com", PW);
    expect(await code(loginTotp(at(t + 1000), c2.challenge, totpAt(superSecret, t)))).toBe("invalid_input:invalid");
    // 60 dk hareketsizlik → oturum kapanır.
    expect(await adminFromSession(at(t + 62 * 60_000), s.token)).toBeNull();
    expect(await adminFromSession(at(t + 63 * 60_000), s.token)).toBeNull();
  });

  it("10 hatalı şifreden sonra hesap 15 dk kilitlenir", async () => {
    const inv = await createInvite(at(T0), superAdmin, "kilit@example.com", "viewer");
    await setup(inv.token, T0 + 30_000);
    const t = T0 + 5 * 60_000;
    for (let i = 0; i < 10; i++) await code(loginPassword(at(t), "kilit@example.com", "yanlis-sifre-123"));
    expect(await code(loginPassword(at(t), "kilit@example.com", PW))).toBe("too_many_requests");
    expect(await code(loginPassword(at(t + 16 * 60_000), "kilit@example.com", PW))).toBe("ok");
  });
});

describe("roller (sunucuda)", () => {
  it("izleyici yalnız toplu sayıları görür; moderatör kuyruğu görür ama ayar/yönetici yönetemez", async () => {
    const vInv = await createInvite(at(T0), superAdmin, "izleyici@example.com", "viewer");
    const viewer = (await setup(vInv.token, T0 + 60_000)).admin;
    const mInv = await createInvite(at(T0), superAdmin, "moderator@example.com", "moderator");
    const mod = (await setup(mInv.token, T0 + 60_000)).admin;
    expect(await code(getDashboard(at(T0), viewer))).toBe("ok");
    expect(await code(listReports(at(T0), viewer, "open", null))).toBe("forbidden");
    expect(await code(listReports(at(T0), mod, "open", null))).toBe("ok");
    expect(await code(setSetting(at(T0), mod, "submissions_paused", true, "deneme gerekçe"))).toBe("forbidden");
    expect(await code(listAdmins(at(T0), mod))).toBe("forbidden");
    expect(await code(createInvite(at(T0), mod, "x@example.com", "super_admin"))).toBe("forbidden");
    expect(await code(listAudit(at(T0), mod, null))).toBe("forbidden");
    expect(await code(requireAdmin(at(T0), superSession, "super_admin"))).toBe("ok");
    expect(await code(requireAdmin(at(T0), "x".repeat(43), "viewer"))).toBe("unauthorized");
    // Davet bağlantısı bir kez kullanılır.
    expect(await code(startSetup(at(T0), mInv.token))).toBe("not_found");
  });

  it("son süper yönetici düşürülemez; rol değişimi yeniden TOTP ister", async () => {
    const t = T0 + 20 * 60_000;
    expect(await code(setAdminRole(at(t), superAdmin, superAdmin.id, "viewer", "000000"))).toBe("reauth_required");
    expect(await code(setAdminRole(at(t), superAdmin, superAdmin.id, "viewer", totpAt(superSecret, t)))).toBe("invalid_input:lastSuperAdmin");
  });
});

describe("moderasyon", () => {
  let mod: Admin;
  beforeAll(async () => {
    const inv = await createInvite(at(T0), superAdmin, "mod2@example.com", "moderator");
    mod = (await setup(inv.token, T0 + 120_000)).admin;
  });

  it("otomatik işaret: telefon numarası inceleme kuyruğuna düşer ve herkese açık görünümden gizlenir", async () => {
    const b = await createBox(at(T0), { displayName: "Mod", email: "" }, null);
    await submitMemory(at(T0 + 1), b.slug, undefined, { message: "Beni ara 0532 123 45 67", publicConsent: true }, null);
    await submitMemory(at(T0 + 2), b.slug, undefined, { message: "31.12.2026 00:00'da açalım", publicConsent: true }, null);
    await setVisibility(at(UNLOCK + 60_000), b.slug, b.ownerSessionToken, "public", true);
    const v = await getPublicMemories(at(UNLOCK + 60_000), b.slug);
    expect(v.state === "public" && v.memories.map((m) => m.message)).toEqual(["31.12.2026 00:00'da açalım"]);
    const q = await listReports(at(UNLOCK), mod, "open", null);
    const r = q.reports.find((x) => x.boxSlug === b.slug)!;
    expect(r).toMatchObject({ reporterKind: "system", reason: "doxxing", details: "auto:phone" });
    expect(JSON.stringify(q)).not.toContain("0532");
  });

  it("içerik yalnız gerekçeyle görüntülenir ve audit'e yazılır; karantina/geri alma/silme", async () => {
    const t = UNLOCK + 60_000;
    const b = await createBox(at(T0), { displayName: "Karar", email: "" }, null);
    await submitMemory(at(T0), b.slug, undefined, { message: "seni öldüreceğim", publicConsent: true }, null);
    const r = (await listReports(at(t), mod, "open", null)).reports.find((x) => x.boxSlug === b.slug)!;
    expect(r.priority).toBe(1);
    expect(await code(viewReportedContent(at(t), mod, r.id, "kısa"))).toBe("invalid_input:required");
    expect(await code(authorizeAdminMedia(at(t), mod, r.id, "00000000-0000-0000-0000-000000000000"))).toBe("not_found");
    const c = await viewReportedContent(at(t), mod, r.id, "Otomatik tehdit işareti incelemesi");
    expect(c.message).toBe("seni öldüreceğim");
    const [log] = await db.query<{ action: string; reason: string }>("select action, reason from admin_audit where target_id = $1 order by id desc limit 1", [r.id]);
    expect(log).toEqual({ action: "content_view", reason: "Otomatik tehdit işareti incelemesi" });

    await decideReport(at(t), mod, r.id, "quarantined", "Tehdit içeriği, karantina");
    let ov = await getOwnerView(at(t), b.slug, b.ownerSessionToken);
    expect(ov.state === "open" && ov.memories).toHaveLength(0);
    await decideReport(at(t), mod, r.id, "restored", "Bağlam şakaymış, geri alındı");
    ov = await getOwnerView(at(t), b.slug, b.ownerSessionToken);
    expect(ov.state === "open" && ov.memories).toHaveLength(1);
    await decideReport(at(t), mod, r.id, "removed", "Kalıcı kaldırma kararı");
    ov = await getOwnerView(at(t), b.slug, b.ownerSessionToken);
    expect(ov.state === "open" && ov.memories).toHaveLength(0);
    const [m] = await db.query<{ status: string; message: string | null }>("select status, message from memories where box_id = (select id from boxes where public_slug = $1)", [b.slug]);
    expect(m).toEqual({ status: "deleted", message: null });
    expect(await code(decideReport(at(t), mod, r.id, "quarantined", "tekrar deneme"))).toBe("invalid_input:alreadyDeleted");
  });

  it("uygun bulunan şikâyet hatırayı herkese açık görünüme geri getirir", async () => {
    const t = UNLOCK + 60_000;
    const b = await createBox(at(T0), { displayName: "Geri", email: "" }, null);
    await submitMemory(at(T0), b.slug, undefined, { message: "Mail at: a@b.co", publicConsent: true }, null);
    await setVisibility(at(t), b.slug, b.ownerSessionToken, "public", true);
    expect((await getPublicMemories(at(t), b.slug)).state === "public").toBe(true);
    const v0 = await getPublicMemories(at(t), b.slug);
    expect(v0.state === "public" && v0.memories).toHaveLength(0);
    const r = (await listReports(at(t), mod, "open", null)).reports.find((x) => x.boxSlug === b.slug)!;
    await decideReport(at(t), mod, r.id, "dismissed", "Kendi iş adresi, sorun yok");
    const v1 = await getPublicMemories(at(t), b.slug);
    expect(v1.state === "public" && v1.memories).toHaveLength(1);
  });
});

describe("işletme anahtarları ve kutu yönetimi", () => {
  it("durdurma anahtarları gerçekten durdurur; gerekçe zorunlu", async () => {
    const b = await createBox(at(T0), { displayName: "Durdur", email: "" }, null);
    expect(await code(setSetting(at(T0), superAdmin, "submissions_paused", true, ""))).toBe("invalid_input:required");
    await setSetting(at(T0), superAdmin, "submissions_paused", true, "Spam saldırısı");
    await setSetting(at(T0), superAdmin, "creation_paused", true, "Spam saldırısı");
    expect(await code(submitMemory(at(T0), b.slug, undefined, { message: "x" }, null))).toBe("paused");
    expect(await code(createBox(at(T0), { displayName: "Yeni", email: "" }, null))).toBe("paused");
    await setSetting(at(T0), superAdmin, "submissions_paused", false, "Saldırı bitti");
    await setSetting(at(T0), superAdmin, "creation_paused", false, "Saldırı bitti");
    expect(await code(submitMemory(at(T0), b.slug, undefined, { message: "x" }, null))).toBe("ok");
  });

  it("askıya alma kutuyu kapatır; silme yalnız süper yönetici + yeniden TOTP", async () => {
    const b = await createBox(at(T0), { displayName: "Askı", email: "" }, null);
    await setBoxStatus(at(T0), superAdmin, b.slug, "suspended", "Taciz şikâyetleri");
    expect((await getPublicBox(at(T0), b.slug))?.closedReason).toBeTruthy();
    const t = T0 + 40 * 60_000;
    expect(await code(adminDeleteBox(at(t), superAdmin, b.slug, "Yasal talep", "000000"))).toBe("reauth_required");
    expect(await code(adminDeleteBox(at(t), superAdmin, b.slug, "Yasal talep", totpAt(superSecret, t)))).toBe("ok");
    expect(await getPublicBox(at(t), b.slug)).toBeNull();
    const audit = await listAudit(at(t), superAdmin, null);
    expect(audit.entries.map((e) => e.action)).toEqual(expect.arrayContaining(["box_suspended", "box_deleted", "setting_on", "setting_off", "content_view"]));
    expect(JSON.stringify(audit)).not.toMatch(/seni öldüreceğim|0532|ownerToken/);
  });

  it("e-postayla arama: yalnız tam adres ve süper yönetici; doğrulama durumu görünür, adres sızmaz", async () => {
    const mail = "kayip.sahip@example.com";
    const a = await createBox(at(T0), { displayName: "Postalı Bir", email: mail }, null);
    const b = await createBox(at(T0 + 1000), { displayName: "Postalı İki", email: mail }, null);
    await createBox(at(T0), { displayName: "Postalı Başka", email: "baska@example.com" }, null);
    await createBox(at(T0), { displayName: "Postasız", email: "" }, null);
    await db.query("update box_emails set verified_at = now() where box_id = (select id from boxes where public_slug = $1)", [a.slug]);

    const r = await findBoxesByEmail(at(T0), superAdmin, "  Kayip.Sahip@Example.com ");
    expect(r.boxes.map((x) => [x.slug, x.hasEmail, x.emailVerified])).toEqual([[b.slug, true, false], [a.slug, true, true]]);
    expect(r.nextCursor).toBeNull();
    expect((await findBoxesByEmail(at(T0), superAdmin, "sahip@example.com")).boxes).toEqual([]);
    expect((await findBoxesByEmail(at(T0), superAdmin, "kayip_sahip@example.com")).boxes).toEqual([]);
    expect(await code(findBoxesByEmail(at(T0), superAdmin, "kayip.sahip"))).toBe("invalid_input:invalid");
    expect(await code(findBoxesByEmail(at(T0), { ...superAdmin, role: "moderator" }, mail))).toBe("forbidden");

    // Ada göre liste aynen çalışır; e-posta adresiyle sonuç vermez.
    expect((await listBoxes(at(T0), superAdmin, { q: "Postalı" })).boxes).toHaveLength(3);
    expect((await listBoxes(at(T0), superAdmin, { q: "Postasız" })).boxes[0]).toMatchObject({ hasEmail: false, emailVerified: false });
    expect((await listBoxes(at(T0), superAdmin, { q: mail })).boxes).toEqual([]);

    const audit = await listAudit(at(T0), superAdmin, null);
    expect(audit.entries.map((e) => e.action)).toContain("box_email_search");
    expect(JSON.stringify([r, audit])).not.toContain(mail);
  });

  it("yeni gizli bağlantı: eski geçersiz olur, yeni çalışır; yeniden TOTP ve gerekçe zorunlu", async () => {
    const b = await createBox(at(T0), { displayName: "Kayıp", email: "" }, null);
    const t = T0 + 120 * 60_000;
    expect(await code(adminReissueOwnerLink(at(t), superAdmin, b.slug, "", totpAt(superSecret, t)))).toBe("invalid_input:required");
    expect(await code(adminReissueOwnerLink(at(t), superAdmin, b.slug, "Sahip bağlantıyı kaybetti", "000000"))).toBe("reauth_required");
    const r = await adminReissueOwnerLink(at(t), superAdmin, b.slug, "Sahip bağlantıyı kaybetti", totpAt(superSecret, t).replace(/^(\d{3})/, "$1 "));
    expect(r.ownerToken).not.toBe(b.ownerToken);
    expect(await code(exchangeOwnerToken(at(t), b.slug, b.ownerToken))).toBe("unauthorized");
    expect((await exchangeOwnerToken(at(t), b.slug, r.ownerToken)).sessionToken).toBeTruthy();
    const audit = await listAudit(at(t), superAdmin, null);
    expect(audit.entries.map((e) => e.action)).toContain("owner_link_reissued");
    expect(JSON.stringify(audit)).not.toContain(r.ownerToken);
  });

  it("yeni düzenleme bağlantısı: ad, gün, şarkı bağlantısı, kelime ya da türle bulunur; her deneme kod harcar; içerik ve ad sızmaz", async () => {
    const dayOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(t));
    const D1 = T0;
    const D2 = T0 + 2 * 86400_000;
    const b = await createBox(at(D1), { displayName: "Hatıralar", email: "" }, null);
    const m = await submitMemory(at(D1), b.slug, undefined, { senderName: "Teslime Yılmaz", message: "Mutlu yıllar" }, null);
    await submitMemory(at(D1), b.slug, undefined, { senderName: "Ali", message: "Selam" }, null);
    await submitMemory(at(D1), b.slug, undefined, { senderName: "ali ", message: "İkinci Ali" }, null);
    const song = await submitMemory(at(D2), b.slug, undefined, { songUrl: "https://open.spotify.com/track/28y9MlWOi9lKqVxKGXlKCz" }, null);
    const anon = await submitMemory(at(D2), b.slug, undefined, { message: "Kar yağarken yazdım" }, null);
    const why = "Gönderen telefonunu değiştirdi";
    let n = 0;
    // Her deneme ayrı bir 30 sn'lik adımda: kod tek kullanımlık.
    const go = (c: Record<string, string>, ok = true) => {
      const t = T0 + 3 * 86400_000 + ++n * 60_000;
      return { t, p: adminReissueEditLink(at(t), superAdmin, b.slug, c, why, ok ? totpAt(superSecret, t) : "000000") };
    };

    expect(await code(go({}).p)).toBe("invalid_input:required");
    expect(await code(go({ senderName: "teslim" }, false).p)).toBe("reauth_required");
    expect(await code(go({ senderName: "Ayşe" }).p)).toBe("invalid_input:noMatch");
    expect(await code(go({ senderName: "ALİ" }).p)).toBe("invalid_input:ambiguous");
    expect(await code(go({ writtenOn: dayOf(D1) }).p)).toBe("invalid_input:many");
    expect(await code(go({ writtenOn: "2026-13-45" }).p)).toBe("invalid_input:invalid");
    expect(await code(go({ keyword: "ab" }).p)).toBe("invalid_input:tooShort");
    expect(await code(go({ keyword: "hiç geçmeyen kelime" }).p)).toBe("invalid_input:none");

    // Aynı kod ikinci kez: eşleşme sonucu ne olursa olsun kod harcanmıştır.
    const once = go({ senderName: "Ayşe" });
    await code(once.p);
    expect(await code(adminReissueEditLink(at(once.t), superAdmin, b.slug, { senderName: "teslim" }, why, totpAt(superSecret, once.t)))).toBe("reauth_required");

    // Yakın yazım: "teslim" ~ "Teslime Yılmaz".
    const a1 = go({ senderName: "teslim" });
    const r = await a1.p;
    expect(r.match).toBe("close");
    expect(await code(exchangeSenderToken(at(a1.t), b.slug, m.editToken))).toBe("unauthorized");
    expect((await exchangeSenderToken(at(a1.t), b.slug, r.editToken)).sessionToken).toBeTruthy();
    expect(JSON.stringify(r)).not.toMatch(/Teslime|Yılmaz|Mutlu/);

    // WhatsApp'tan gelen uzun Spotify bağlantısı, ekleriyle.
    const a2 = go({ keyword: "https://open.spotify.com/track/28y9MlWOi9lKqVxKGXlKCz?si=q9x_6Tx&utm_source=whatsapp" });
    const r2 = await a2.p;
    expect((await exchangeSenderToken(at(a2.t), b.slug, r2.editToken)).sessionToken).toBeTruthy();
    expect(await code(exchangeSenderToken(at(a2.t), b.slug, song.editToken))).toBe("unauthorized");

    // İçerikte geçen kelime + tür (büyük/küçük harf önemsiz).
    const a3 = go({ keyword: "KAR YAĞARKEN", kind: "message" });
    const r3 = await a3.p;
    expect((await exchangeSenderToken(at(a3.t), b.slug, r3.editToken)).sessionToken).toBeTruthy();
    expect(await code(exchangeSenderToken(at(a3.t), b.slug, anon.editToken))).toBe("unauthorized");

    const audit = await listAudit(at(a3.t), superAdmin, null);
    const actions = audit.entries.map((e) => e.action);
    expect(actions.filter((x) => x === "edit_link_reissued")).toHaveLength(3);
    expect(actions).toContain("edit_link_not_found");
    expect(JSON.stringify(audit)).not.toMatch(new RegExp(`Teslime|Mutlu yıllar|Kar yağarken|28y9MlWOi9|${r.editToken}`));
  });

  it("toplu silme: tek kod, tek işlem; biri yoksa hiçbiri silinmez", async () => {
    const a = await createBox(at(T0), { displayName: "Çift 1", email: "" }, null);
    const b = await createBox(at(T0), { displayName: "Çift 2", email: "" }, null);
    const c = await createBox(at(T0), { displayName: "Kalsın", email: "" }, null);
    const t = T0 + 80 * 60_000;
    expect(await code(adminDeleteBoxes(at(t), superAdmin, [], "Mükerrer kutular", totpAt(superSecret, t)))).toBe("invalid_input:required");
    expect(await code(adminDeleteBoxes(at(t), superAdmin, [a.slug, "yok-boyle-kutu"], "Mükerrer kutular", totpAt(superSecret, t)))).toBe("not_found");
    expect(await getPublicBox(at(t), a.slug)).not.toBeNull();
    expect(await code(adminDeleteBoxes(at(t), superAdmin, [a.slug, b.slug], "Mükerrer kutular", "000000"))).toBe("reauth_required");
    expect(await adminDeleteBoxes(at(t), superAdmin, [a.slug, b.slug, a.slug], "Mükerrer kutular", totpAt(superSecret, t))).toEqual({ deleted: 2 });
    expect(await getPublicBox(at(t), a.slug)).toBeNull();
    expect(await getPublicBox(at(t), b.slug)).toBeNull();
    expect(await getPublicBox(at(t), c.slug)).not.toBeNull();
  });
});

describe("içerik kuralları ve kodlama", () => {
  it("risk bayrakları: tarih işaretlenmez; telefon, e-posta, IBAN ve tehdit işaretlenir", () => {
    expect(riskFlags("31.12.2026 00:00 ve 2027 yılı, 100 kişi")).toEqual([]);
    expect(riskFlags("Seni çok seviyorum, mutlu yıllar!")).toEqual([]);
    expect(riskFlags("+90 532 123 45 67").map((f) => f.rule)).toEqual(["phone"]);
    expect(riskFlags("yaz bana ali@ornek.com").map((f) => f.rule)).toEqual(["email"]);
    expect(riskFlags("TR33 0006 1005 1978 6457 8413 26").map((f) => f.rule)).toContain("iban");
    expect(riskFlags("SENİ ÖLDÜRECEĞİİİM").map((f) => f.rule)).toEqual(["threat_phrase"]);
    expect(riskFlags("I'll kill you").map((f) => f.rule)).toEqual(["threat_phrase"]);
  });

  it("bozuk UTF-8 gövde reddedilir, geçerli Türkçe kabul edilir", async () => {
    const bad = new NextRequest("http://x.test/api", { method: "POST", body: new Uint8Array([0x7b, 0x22, 0x6d, 0x22, 0x3a, 0x22, 0xdd, 0x22, 0x7d]) });
    expect(await code(readJson(bad))).toBe("invalid_input:invalid_encoding");
    const ok = new NextRequest("http://x.test/api", { method: "POST", body: JSON.stringify({ m: "İzinli ışık ğüşöç" }) });
    expect((await readJson(ok)).m).toBe("İzinli ışık ğüşöç");
  });
});

describe("başarısız e-postaları yeniden deneme", () => {
  it("yalnız başarısızları kuyruğa alır, gerekçe zorunlu, denetime yazılır, panelde neden görünür", async () => {
    const t = T0 + 10 * 60_000;
    const b = await createBox(at(t), { displayName: "Posta", email: "" }, null);
    await db.query(
      `insert into email_outbox (box_id, kind, email_version, status, scheduled_at, next_attempt_at, attempts, last_error_code)
       values ($1, 'verify', 1, 'failed', $2, $2, 6, 'http_401'), ($1, 'recover', 1, 'sent', $2, $2, 1, null)`,
      [(await db.query<{ id: string }>("select id from boxes where public_slug = $1", [b.slug]))[0].id, new Date(t)],
    );
    expect((await getDashboard(at(t), superAdmin)).email.failedReasons.http_401).toBeGreaterThanOrEqual(1);
    expect(await code(adminRetryFailedEmails(at(t), superAdmin, ""))).toBe("invalid_input:required");
    const r = await adminRetryFailedEmails(at(t), superAdmin, "API anahtarı düzeltildi");
    expect(r.requeued).toBeGreaterThanOrEqual(1);
    const rows = await db.query<{ status: string; attempts: number }>("select status, attempts from email_outbox where kind in ('verify', 'recover')");
    expect(rows.some((x) => x.status === "failed")).toBe(false);
    expect(rows.some((x) => x.status === "sent")).toBe(true);
    expect((await listAudit(at(t), superAdmin, null)).entries.map((e) => e.action)).toContain("email_retry_failed");
  });
});
