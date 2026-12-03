// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, getOwnerView } from "@/lib/server/boxes";
import { BOX_LIMITS, editMemory, submitMemory } from "@/lib/server/memories";
import { createUploadIntent, receiveLocalUpload } from "@/lib/server/uploads";
import { createMemoryStorage } from "@/lib/server/storage";
import { LIMITS, cleanupRateLimits, rateLimit, type Limit } from "@/lib/server/rate-limit";
import { botConfig, issueHumanPass, requireHuman, validHumanPass, verifyChallenge, HUMAN_PASS_MS } from "@/lib/server/bot";
import { getPublicMemories, setVisibility } from "@/lib/server/public-box";
import { reportPublicMemory } from "@/lib/server/reports";
import { validateMemory } from "@/lib/validation/memory";
import { BEFORE, UNLOCK, ctxAt, freshDb } from "./helpers/db";

const fx = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));

let db: Db;
const storage = createMemoryStorage();
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});

const at = (t: number) => ctxAt(db, t, storage);
const before = (offset = 0) => at(BEFORE.getTime() + offset);
const after = () => at(UNLOCK + 60_000);
const code = async (p: Promise<unknown> | (() => unknown)) => {
  try {
    await (typeof p === "function" ? p() : p);
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return `${e.code}${e.details ? ":" + Object.values(e.details).join(",") : ""}`;
    throw e;
  }
};

describe("kalıcı hız sınırı", () => {
  const L: Limit = { bucket: "test_bucket", max: 3, windowMs: 60_000 };
  const t0 = Date.parse("2026-12-10T10:00:00.000Z");

  it("pencere içinde sınırı aşınca 429; konu başına ayrı; yeni pencerede sıfırlanır", async () => {
    for (let i = 0; i < 3; i++) expect(await code(rateLimit(at(t0 + i), L, "203.0.113.7"))).toBe("ok");
    expect(await code(rateLimit(at(t0 + 10), L, "203.0.113.7"))).toBe("too_many_requests");
    expect(await code(rateLimit(at(t0 + 10), L, "198.51.100.1"))).toBe("ok");
    expect(await code(rateLimit(at(t0 + 60_000), L, "203.0.113.7"))).toBe("ok");
  });

  it("eşzamanlı istekler sınırı aşamaz (atomik sayım)", async () => {
    const t = t0 + 10 * 60_000;
    const results = await Promise.all(Array.from({ length: 8 }, () => code(rateLimit(at(t), L, "192.0.2.9"))));
    expect(results.filter((r) => r === "ok")).toHaveLength(3);
  });

  it("ham ağ adresi saklanmaz; temizlik eski pencereleri siler", async () => {
    const rows = await db.query<{ key: string }>("select key from rate_limits where bucket = 'test_bucket'");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => /^[0-9a-f]{32}$/.test(r.key))).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("203.0.113.7");
    expect(await cleanupRateLimits(at(t0 + 2 * 86400_000))).toBeGreaterThan(0);
    expect(await db.query("select 1 from rate_limits where bucket = 'test_bucket'")).toHaveLength(0);
  });

  it("varsayılan sınırlar NAT'a makul pay bırakır", () => {
    expect(LIMITS.submitIp.max).toBeGreaterThanOrEqual(20);
    expect(LIMITS.createBox.max).toBeGreaterThanOrEqual(5);
  });
});

describe("bot doğrulaması (Turnstile)", () => {
  const ok = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

  it("yapılandırma: production'da anahtarsız da zorunlu; geliştirmede anahtarsız kapalı", () => {
    expect(botConfig({ NODE_ENV: "production" })).toEqual({ secret: null, required: true });
    expect(botConfig({ NODE_ENV: "development" })).toEqual({ secret: null, required: false });
    expect(botConfig({ NODE_ENV: "development", BOT_CHALLENGE_SECRET: "s" }).required).toBe(true);
  });

  it("requireHuman: kapalıysa geçer; anahtarsız production reddeder; çerezsiz reddeder", async () => {
    const ctx = before();
    expect(await code(() => requireHuman(ctx, undefined, { secret: null, required: false }))).toBe("ok");
    expect(await code(() => requireHuman(ctx, undefined, { secret: null, required: true }))).toBe("bot_unavailable");
    expect(await code(() => requireHuman(ctx, undefined, { secret: "s", required: true }))).toBe("human_required");
    const pass = issueHumanPass(ctx);
    expect(await code(() => requireHuman(ctx, pass.value, { secret: "s", required: true }))).toBe("ok");
  });

  it("geçiş çerezi: imzalı, süreli, değiştirilemez", () => {
    const ctx = before();
    const { value } = issueHumanPass(ctx);
    expect(validHumanPass(ctx, value)).toBe(true);
    expect(validHumanPass(before(HUMAN_PASS_MS + 1), value)).toBe(false);
    const [exp, nonce, sig] = value.split(".");
    expect(validHumanPass(ctx, `${Number(exp) + 1000}.${nonce}.${sig}`)).toBe(false);
    expect(validHumanPass(ctx, `${exp}.${nonce}.${"0".repeat(43)}`)).toBe(false);
    expect(validHumanPass(ctx, "çöp")).toBe(false);
    expect(validHumanPass(before(-HUMAN_PASS_MS * 2), value)).toBe(false); // çok uzak gelecekteki bitiş reddedilir
  });

  it("jeton doğrulama: başarı, red, yanlış eylem, servis hatası", async () => {
    const cfg = { secret: "s", required: true };
    expect(await code(verifyChallenge(cfg, "x".repeat(30), "1.2.3.4", ok({ success: true, action: "human" })))).toBe("ok");
    expect(await code(verifyChallenge(cfg, "x".repeat(30), "1.2.3.4", ok({ success: false })))).toBe("human_required");
    expect(await code(verifyChallenge(cfg, "x".repeat(30), "1.2.3.4", ok({ success: true, action: "login" })))).toBe("human_required");
    expect(await code(verifyChallenge(cfg, "x".repeat(30), "1.2.3.4", ok({}, 500)))).toBe("bot_unavailable");
    const boom = async () => {
      throw new Error("ağ");
    };
    expect(await code(verifyChallenge(cfg, "x".repeat(30), "1.2.3.4", boom))).toBe("bot_unavailable");
    expect(await code(verifyChallenge(cfg, 5, "1.2.3.4", ok({ success: true })))).toBe("human_required");
    expect(await code(verifyChallenge({ secret: null, required: true }, "x".repeat(30), "1.2.3.4"))).toBe("bot_unavailable");
  });
});

describe("kutu başına sınırlar ve içerik kuralları", () => {
  const saved = { ...BOX_LIMITS };
  afterEach(() => Object.assign(BOX_LIMITS, saved));

  async function upload(slug: string) {
    const data = fx("voice-5s.webm");
    const i = await createUploadIntent(before(), { slug, kind: "audio", size: data.length, mime: "audio/webm" });
    await receiveLocalUpload(before(), i.uploadId, i.uploadToken, data);
    return { uploadId: i.uploadId, uploadToken: i.uploadToken };
  }

  it("hatıra sayısı sınırı: dolu kutu yeni hatıra kabul etmez", async () => {
    BOX_LIMITS.memories = 2;
    const b = await createBox(before(), { displayName: "Dolu", email: "" }, null);
    await submitMemory(before(), b.slug, undefined, { message: "1" }, null);
    await submitMemory(before(), b.slug, undefined, { message: "2" }, null);
    expect(await code(submitMemory(before(), b.slug, undefined, { message: "3" }, null))).toBe("box_full");
    const v = await getOwnerView(before(), b.slug, b.ownerSessionToken);
    expect(v.counts.total).toBe(2);
  });

  it("ses sınırı: gönderimde ve düzenlemede yeni ses eklenemez, yazı eklenebilir", async () => {
    BOX_LIMITS.audio = 1;
    const b = await createBox(before(), { displayName: "Ses", email: "" }, null);
    await submitMemory(before(), b.slug, undefined, { audio: await upload(b.slug) }, null);
    expect(await code(submitMemory(before(), b.slug, undefined, { audio: await upload(b.slug) }, null))).toBe("invalid_input:boxMediaFull");
    const s = await submitMemory(before(), b.slug, undefined, { message: "yazı" }, null);
    expect(
      await code(editMemory(before(), b.slug, s.senderSessionToken, { expectedVersion: 1, memory: { message: "yazı", audio: await upload(b.slug) } }, null)),
    ).toBe("invalid_input:boxMediaFull");
  });

  it("serbest metinde en fazla 2 bağlantı", () => {
    const r = validateMemory({ message: "a https://x.com b http://y.com c www.z.com" });
    expect(r.ok === false && r.errors.message).toBe("tooManyLinks");
    expect(validateMemory({ message: "https://x.com ve www.y.com" }).ok).toBe(true);
    const n = validateMemory({ songUrl: "https://youtu.be/dQw4w9WgXcQ", songNote: "https://a.com https://b.com https://c.com" });
    expect(n.ok === false && n.errors.songNote).toBe("tooManyLinks");
  });
});

describe("herkese açık şikâyet", () => {
  async function publicBox() {
    const b = await createBox(before(), { displayName: "Şikâyet", email: "" }, null);
    await submitMemory(before(1), b.slug, undefined, { message: "Birinci", publicConsent: true }, null);
    await submitMemory(before(2), b.slug, undefined, { message: "İkinci", publicConsent: true }, null);
    await setVisibility(after(), b.slug, b.ownerSessionToken, "public", true);
    const v = await getPublicMemories(after(), b.slug);
    if (v.state !== "public") throw new Error("public olmalı");
    return { b, refs: v.memories.map((m) => m.ref) };
  }

  it("opak ref ile kaydedilir; hatıra herkese açık görünümden düşer, sahip görmeye devam eder", async () => {
    const { b, refs } = await publicBox();
    expect(refs.every((r) => /^[0-9a-f]{24}$/.test(r))).toBe(true);
    const r = await reportPublicMemory(after(), b.slug, "203.0.113.5", { ref: refs[0], reason: "harassment" });
    expect(r.created).toBe(true);
    const v = await getPublicMemories(after(), b.slug);
    expect(v.state === "public" && v.memories.map((m) => m.message)).toEqual(["İkinci"]);
    const owner = await getOwnerView(after(), b.slug, b.ownerSessionToken);
    expect(owner.state === "open" && owner.memories).toHaveLength(2);
    const rows = await db.query<Record<string, unknown>>("select * from reports where box_id = (select id from boxes where public_slug = $1)", [b.slug]);
    expect(rows[0]).toMatchObject({ reporter_kind: "public", reason: "harassment", status: "open" });
    expect(JSON.stringify(rows)).not.toContain("203.0.113.5");
    expect(JSON.stringify(rows)).not.toContain("Birinci");
  });

  it("aynı kişi aynı hatırayı bir kez şikâyet eder; geçersiz ref, gizli kutu ve açılış öncesi reddedilir", async () => {
    const { b, refs } = await publicBox();
    expect((await reportPublicMemory(after(), b.slug, "ip-a", { ref: refs[1], reason: "spam" })).created).toBe(true);
    // Şikâyetli hatıra artık herkese açık değil; tekrar şikâyet hedef bulamaz.
    expect(await code(reportPublicMemory(after(), b.slug, "ip-a", { ref: refs[1], reason: "spam" }))).toBe("not_found");
    expect(await code(reportPublicMemory(after(), b.slug, "ip-b", { ref: "0".repeat(24), reason: "spam" }))).toBe("not_found");
    expect(await code(reportPublicMemory(after(), b.slug, "ip-b", { ref: refs[0], reason: "boring" }))).toBe("invalid_input:invalid");
    expect(await code(reportPublicMemory(before(), b.slug, "ip-b", { ref: refs[0], reason: "spam" }))).toBe("not_found");
    await setVisibility(after(), b.slug, b.ownerSessionToken, "private", undefined);
    expect(await code(reportPublicMemory(after(), b.slug, "ip-b", { ref: refs[0], reason: "spam" }))).toBe("not_found");
  });
});
