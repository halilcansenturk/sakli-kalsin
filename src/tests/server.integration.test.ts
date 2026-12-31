// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import {
  createBox,
  deleteBox,
  deleteMemoryAsOwner,
  exchangeOwnerToken,
  getOwnerView,
  getPublicBox,
  setAcceptingMemories,
} from "@/lib/server/boxes";
import {
  deleteOwnMemory,
  editMemory,
  exchangeSenderToken,
  getSenderView,
  submitMemory,
  visitorState,
} from "@/lib/server/memories";
import { getCampaignStats } from "@/lib/server/stats";
import { BEFORE, UNLOCK, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});

const before = () => ctxAt(db, BEFORE);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
};

async function newBox(name = "Deniz") {
  return createBox(before(), { displayName: name, email: "" }, null);
}

describe("kutu oluşturma ve sahip erişimi", () => {
  it("T01: isim var, e-posta boş → kutu, public slug ve 256-bit gizli token", async () => {
    const b = await newBox();
    expect(b.slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(b.ownerToken.length).toBeGreaterThanOrEqual(43);
    const [e] = await db.query("select count(*)::int as n from box_emails");
    expect(e.n).toBe(0);
    const pub = await getPublicBox(before(), b.slug);
    expect(pub).toEqual({
      slug: b.slug,
      displayName: "Deniz",
      acceptingMemories: true,
      closedReason: null,
      unlockAt: "2026-12-31T21:00:00.000Z",
    });
  });

  it("token veritabanında açık metin olarak tutulmaz", async () => {
    const b = await newBox();
    const rows = await db.query<{ token_hash: string }>("select token_hash from box_owner_credentials");
    expect(rows.some((r) => r.token_hash === b.ownerToken)).toBe(false);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.token_hash))).toBe(true);
  });

  it("T04: doğru gizli token sahip oturumu oluşturur", async () => {
    const b = await newBox();
    const s = await exchangeOwnerToken(before(), b.slug, b.ownerToken);
    const v = await getOwnerView(before(), b.slug, s.sessionToken);
    expect(v.state).toBe("locked");
  });

  it("T05/T18: yanlış token, başka kutunun tokenı veya yalnız public slug ile erişim yok", async () => {
    const a = await newBox("A");
    const b = await newBox("B");
    expect(await code(exchangeOwnerToken(before(), a.slug, "x".repeat(43)))).toBe("unauthorized");
    expect(await code(exchangeOwnerToken(before(), a.slug, b.ownerToken))).toBe("unauthorized");
    expect(await code(getOwnerView(before(), a.slug, undefined))).toBe("unauthorized");
    // B'nin oturumu A'nın paneline erişemez (IDOR)
    expect(await code(getOwnerView(before(), a.slug, b.ownerSessionToken))).toBe("unauthorized");
    expect(await code(exchangeOwnerToken(before(), "yok-yok-yok-yok-yok-yok", a.ownerToken))).toBe("unauthorized");
  });

  it("idempotency: aynı anahtarla tekrar istek ikinci kutu oluşturmaz", async () => {
    const [{ n: n0 }] = await db.query<{ n: number }>("select count(*)::int as n from boxes");
    const key = "idem-key-0123456789abcdef";
    const a = await createBox(before(), { displayName: "Tekrar", email: "" }, key);
    const b = await createBox(before(), { displayName: "Tekrar", email: "" }, key);
    expect(b).toEqual(a);
    const [{ n: n1 }] = await db.query<{ n: number }>("select count(*)::int as n from boxes");
    expect(n1).toBe(n0 + 1);
    expect(await code(createBox(before(), { displayName: "Başka", email: "" }, key))).toBe("idempotency_conflict");
    const [row] = await db.query<{ result: string }>("select result from mutation_idempotency limit 1");
    expect(row.result.includes(a.ownerToken)).toBe(false); // sonuç şifreli
  });

  it("geçersiz isim reddedilir; e-posta verilirse özel tabloda saklanır", async () => {
    expect(await code(createBox(before(), { displayName: "  ", email: "" }, null))).toBe("invalid_input");
    const b = await createBox(before(), { displayName: "Mail", email: "Kisi@Ornek.com" }, null);
    const [r] = await db.query<{ email: string; verified_at: Date | null }>(
      "select e.email, e.verified_at from box_emails e join boxes b on b.id = e.box_id where b.public_slug = $1",
      [b.slug],
    );
    expect(r).toEqual({ email: "kisi@ornek.com", verified_at: null });
  });
});

describe("hatıra gönderimi ve TARİH KİLİDİ", () => {
  it("T09/T10: yazı + şarkı tek hatıra; anonim gönderim; T06/T08: açılıştan önce içerik dönmez", async () => {
    const b = await newBox();
    const r = await submitMemory(
      before(),
      b.slug,
      undefined,
      { message: "İyi ki tanışmışız.", songUrl: "https://open.spotify.com/intl-tr/track/4uLU6hMCjMI75M1A2tKUQC?si=abc" },
      null,
    );
    expect(r.editsRemaining).toBe(5);
    expect(r.visitorToken).toBeTruthy();

    const view = await getOwnerView(before(), b.slug, b.ownerSessionToken);
    expect(view.state).toBe("locked");
    expect(view.counts).toEqual({ total: 1, message: 1, song: 1, audio: 0, photo: 0 });
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("tanışmışız");
    expect(serialized).not.toContain("spotify");
    expect("memories" in view).toBe(false);
    // Sahibin "silme" denemesi de kilit öncesi reddedilir
    expect(await code(deleteMemoryAsOwner(before(), b.slug, b.ownerSessionToken, r.memoryId))).toBe("locked");
  });

  it("T07: açılıştan 1 ms önce kilitli, tam anda açık; şarkı URL'si normalize", async () => {
    const b = await newBox();
    await submitMemory(before(), b.slug, undefined, { senderName: "Ece", message: "Merhaba", publicConsent: true }, null);
    await submitMemory(ctxAt(db, BEFORE.getTime() + 1000), b.slug, undefined, { songUrl: "https://youtu.be/dQw4w9WgXcQ" }, null);
    const almost = await getOwnerView(ctxAt(db, UNLOCK - 1), b.slug, b.ownerSessionToken);
    expect(almost.state).toBe("locked");
    const open = await getOwnerView(ctxAt(db, UNLOCK), b.slug, b.ownerSessionToken);
    expect(open.state).toBe("open");
    if (open.state === "open") {
      expect(open.memories).toHaveLength(2);
      expect(open.memories[0]).toMatchObject({ senderName: "Ece", message: "Merhaba", publicConsent: true });
      expect(open.memories[1]).toMatchObject({ senderName: null, songUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
      // Kimlik/oturum bilgisi asla dönmez
      expect(JSON.stringify(open)).not.toMatch(/visitor|token|edit_count/);
    }
  });

  it("boş, geçersiz URL ve izinsiz host reddedilir", async () => {
    const b = await newBox();
    expect(await code(submitMemory(before(), b.slug, undefined, { message: "   " }, null))).toBe("invalid_input");
    for (const songUrl of [
      "javascript:alert(1)",
      "http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      "https://evil.example/track/4uLU6hMCjMI75M1A2tKUQC",
      "https://open.spotify.com.evil.io/track/4uLU6hMCjMI75M1A2tKUQC",
      "https://user:pw@open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    ]) {
      expect(await code(submitMemory(before(), b.slug, undefined, { songUrl }, null)), songUrl).toBe("invalid_input");
    }
    expect(await code(submitMemory(before(), b.slug, undefined, { message: "x".repeat(1501) }, null))).toBe("invalid_input");
  });

  it("T27: aynı ziyaretçi aynı kutuya ikinci kez ve eşzamanlı gönderemez", async () => {
    const b = await newBox();
    const first = await submitMemory(before(), b.slug, undefined, { message: "1" }, null);
    const vt = first.visitorToken!;
    expect(await code(submitMemory(before(), b.slug, vt, { message: "2" }, null))).toBe("already_submitted");

    const c = await newBox("Eşzamanlı");
    const v2 = (await submitMemory(before(), (await newBox()).slug, undefined, { message: "x" }, null)).visitorToken!;
    const results = await Promise.all(
      [1, 2, 3].map((i) => code(submitMemory(before(), c.slug, v2, { message: `yarış ${i}` }, null))),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "already_submitted")).toHaveLength(2);
    const st = await visitorState(before(), c.slug, v2, undefined);
    expect(st.hasMemory).toBe(true);
  });

  it("T28: aynı ziyaretçi farklı kutulara gönderebilir", async () => {
    const a = await newBox();
    const b = await newBox();
    const r = await submitMemory(before(), a.slug, undefined, { message: "a" }, null);
    expect(await code(submitMemory(before(), b.slug, r.visitorToken!, { message: "b" }, null))).toBe("ok");
  });

  it("idempotent gönderim: ağ tekrarı ikinci kayıt veya hata üretmez", async () => {
    const b = await newBox();
    const key = "mem-idem-0123456789abcdef";
    const x = await submitMemory(before(), b.slug, undefined, { message: "bir kez" }, key);
    const y = await submitMemory(before(), b.slug, undefined, { message: "bir kez" }, key);
    expect(y.memoryId).toBe(x.memoryId);
  });

  it("T23: kapanışta yeni kutu, gönderim ve düzenleme durur; sahip kapatırsa gönderim durur", async () => {
    const b = await newBox();
    const r = await submitMemory(before(), b.slug, undefined, { message: "son an" }, null);
    const atClose = ctxAt(db, UNLOCK);
    expect(await code(createBox(atClose, { displayName: "Geç", email: "" }, null))).toBe("campaign_closed");
    expect(await code(submitMemory(atClose, b.slug, undefined, { message: "geç" }, null))).toBe("campaign_closed");
    expect(
      await code(editMemory(atClose, b.slug, r.senderSessionToken, { expectedVersion: 1, memory: { message: "değişti" } }, null)),
    ).toBe("campaign_closed");
    expect((await getPublicBox(atClose, b.slug))?.closedReason).toBe("campaign");

    const c = await newBox();
    await setAcceptingMemories(before(), c.slug, c.ownerSessionToken, false);
    expect(await code(submitMemory(before(), c.slug, undefined, { message: "x" }, null))).toBe("box_closed");
    expect((await getPublicBox(before(), c.slug))?.closedReason).toBe("owner");
  });
});

describe("beş düzenleme hakkı", () => {
  it("T30/T31: ilk gönderim hak değil; 5 düzenleme kabul, 6. ret; no-op ve hatalı istek hak yemez", async () => {
    const b = await newBox();
    const r = await submitMemory(before(), b.slug, undefined, { message: "v0" }, null);
    const s = r.senderSessionToken;
    let view = await getSenderView(before(), b.slug, s);
    expect(view).toMatchObject({ state: "editable", editsUsed: 0, editsRemaining: 5, version: 1, message: "v0" });

    // no-op: aynı içerik
    const same = await editMemory(before(), b.slug, s, { expectedVersion: 1, memory: { message: "v0" } }, null);
    expect(same).toEqual({ changed: false, editsRemaining: 5, version: 1 });
    // geçersiz içerik
    expect(await code(editMemory(before(), b.slug, s, { expectedVersion: 1, memory: { message: "" } }, null))).toBe(
      "invalid_input",
    );
    // yanlış version
    expect(await code(editMemory(before(), b.slug, s, { expectedVersion: 9, memory: { message: "x" } }, null))).toBe(
      "version_conflict",
    );

    for (let i = 1; i <= 5; i++) {
      const e = await editMemory(before(), b.slug, s, { expectedVersion: i, memory: { message: `v${i}` } }, null);
      expect(e).toEqual({ changed: true, editsRemaining: 5 - i, version: i + 1 });
    }
    expect(await code(editMemory(before(), b.slug, s, { expectedVersion: 6, memory: { message: "v6" } }, null))).toBe(
      "no_edits_left",
    );
    view = await getSenderView(before(), b.slug, s);
    expect(view).toMatchObject({ editsRemaining: 0, message: "v5" });
  });

  it("T31: son hak için eşzamanlı iki düzenleme → en fazla bir başarı; idempotent tekrar ikinci hak yemez", async () => {
    const b = await newBox();
    const r = await submitMemory(before(), b.slug, undefined, { message: "v0" }, null);
    const s = r.senderSessionToken;
    for (let i = 1; i <= 4; i++) await editMemory(before(), b.slug, s, { expectedVersion: i, memory: { message: `v${i}` } }, null);
    const res = await Promise.all(
      ["a", "b"].map((x) => code(editMemory(before(), b.slug, s, { expectedVersion: 5, memory: { message: x } }, null))),
    );
    expect(res.filter((x) => x === "ok")).toHaveLength(1);

    const c = await newBox();
    const r2 = await submitMemory(before(), c.slug, undefined, { message: "v0" }, null);
    const key = "edit-idem-0123456789abcdef";
    const body = { expectedVersion: 1, memory: { message: "tek" } };
    const e1 = await editMemory(before(), c.slug, r2.senderSessionToken, body, key);
    const e2 = await editMemory(before(), c.slug, r2.senderSessionToken, body, key);
    expect(e2).toEqual(e1);
    expect((await getSenderView(before(), c.slug, r2.senderSessionToken)) as { editsRemaining: number }).toMatchObject({
      editsRemaining: 4,
    });
  });

  it("T29: gizli düzenleme linki başka cihazda çalışır; başka kutunun slug'ıyla çalışmaz", async () => {
    const a = await newBox();
    const other = await newBox();
    const r = await submitMemory(before(), a.slug, undefined, { message: "benim" }, null);
    const s = await exchangeSenderToken(before(), a.slug, r.editToken);
    expect((await getSenderView(before(), a.slug, s.sessionToken)).state).toBe("editable");
    expect(await code(exchangeSenderToken(before(), other.slug, r.editToken))).toBe("unauthorized");
    expect(await code(getSenderView(before(), other.slug, s.sessionToken))).toBe("unauthorized");
    expect(await code(getSenderView(before(), a.slug, "x".repeat(43)))).toBe("unauthorized");
  });

  it("kapanıştan sonra gönderici kendi içeriğini okuyamaz ama silebilir (T50)", async () => {
    const b = await newBox();
    const r = await submitMemory(before(), b.slug, undefined, { message: "sır" }, null);
    const after = ctxAt(db, UNLOCK + 1000);
    const v = await getSenderView(after, b.slug, r.senderSessionToken);
    expect(v.state).toBe("closed");
    expect(JSON.stringify(v)).not.toContain("sır");
    await deleteOwnMemory(after, b.slug, r.senderSessionToken);
    expect((await getSenderView(after, b.slug, r.senderSessionToken)).state).toBe("deleted");
    const open = await getOwnerView(after, b.slug, b.ownerSessionToken);
    expect(open.counts.total).toBe(0);
    // silme yeni gönderim hakkı doğurmaz
    expect(await code(submitMemory(before(), b.slug, r.visitorToken!, { message: "yeni" }, null))).toBe("already_submitted");
  });
});

describe("sahip silme işlemleri", () => {
  it("açılıştan sonra tek hatıra silinir; başka kutunun hatırası silinemez", async () => {
    const a = await newBox();
    const b = await newBox();
    const ra = await submitMemory(before(), a.slug, undefined, { message: "a" }, null);
    const after = ctxAt(db, UNLOCK);
    expect(await code(deleteMemoryAsOwner(after, b.slug, b.ownerSessionToken, ra.memoryId))).toBe("not_found");
    expect(await code(deleteMemoryAsOwner(after, a.slug, a.ownerSessionToken, ra.memoryId))).toBe("ok");
    const v = await getOwnerView(after, a.slug, a.ownerSessionToken);
    expect(v.counts.total).toBe(0);
  });

  it("T19: kutu silinince bağlantılar ve oturumlar geçersiz, içerik gider", async () => {
    const b = await newBox();
    const r = await submitMemory(before(), b.slug, undefined, { message: "gidecek" }, null);
    expect(await code(deleteBox(before(), b.slug, b.ownerSessionToken, "yanlış"))).toBe("invalid_input");
    await deleteBox(before(), b.slug, b.ownerSessionToken, b.slug);
    expect(await getPublicBox(before(), b.slug)).toBeNull();
    expect(await code(exchangeOwnerToken(before(), b.slug, b.ownerToken))).toBe("unauthorized");
    expect(await code(getSenderView(before(), b.slug, r.senderSessionToken))).toBe("unauthorized");
    const [m] = await db.query("select count(*)::int as n from memories where id = $1", [r.memoryId]);
    expect(m.n).toBe(0);
  });
});

describe("istatistikler", () => {
  it("T40: gerçek sayım; kişisel veri yok", async () => {
    const s = await getCampaignStats(before());
    expect(Object.keys(s).sort()).toEqual(["audioDurationMs", "boxCount", "songCount", "updatedAt"]);
    const [{ n }] = await db.query<{ n: number }>("select sum(count)::int as n from event_counts where event = 'box_created'");
    expect(s.boxCount).toBe(n);
    expect(s.songCount).toBeGreaterThanOrEqual(2);
  });
});
