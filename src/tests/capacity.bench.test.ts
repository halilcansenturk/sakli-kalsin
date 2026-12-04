// @vitest-environment node
/**
 * Kapasite ölçümü (Faz 7) — normal test koşusunda ATLANIR. Çalıştırmak için:
 *   npm run test:capacity                        (varsayılan 300 kutu × 3 hatıra)
 *   CAPACITY_BOXES=1000 npm run test:capacity
 *
 * Gerçek kod yolları (createBox, submitMemory, doğrulama, getOwnerView, processOutbox) bellek içi Postgres (PGlite)
 * üzerinde çalışır. PGlite TEK bağlantılıdır: sorgular sıraya girer. Sonuçlar production Postgres'in eşzamanlılığını
 * temsil etmez; alt sınır / regresyon ölçüsüdür. Gerçek yük testi preview ortamında `scripts/load-test.mjs` ile yapılır.
 * E-posta sağlayıcısı taklit edilir (gerçek gönderim yok): her gönderim gecikmeli, bir kısmı geçici hata verir.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { createBox, getOwnerView } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import { processOutbox, verifyEmailToken } from "@/lib/server/email";
import { MailError, createMemoryMailer, type Mailer, type OutgoingMail } from "@/lib/server/mail";
import { BEFORE, UNLOCK, ctxAt, freshDb, sharedStorage } from "./helpers/db";

const RUN = process.env.CAPACITY === "1";
const BOXES = Number(process.env.CAPACITY_BOXES ?? 300);
const MEMORIES = 3;
const SEND_LATENCY_MS = Number(process.env.CAPACITY_SEND_MS ?? 20);
const FAIL_EVERY = 25; // her 25. gönderim geçici hata (≈ %4)

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];
const ms = (t0: number) => performance.now() - t0;

describe.skipIf(!RUN)("kapasite: 1 Ocak açılış gecesi", () => {
  let db: Db;
  const sent: OutgoingMail[] = [];
  let calls = 0;
  const inner = createMemoryMailer();
  const flaky: Mailer = {
    kind: "memory",
    async send(m) {
      await new Promise((r) => setTimeout(r, SEND_LATENCY_MS));
      if (++calls % FAIL_EVERY === 0) throw new MailError("transient", "simulated_429");
      const r = await inner.send(m);
      if (!sent.some((s) => s.idempotencyKey === m.idempotencyKey)) sent.push(m);
      return r;
    },
  };
  const at = (t: number) => ctxAt(db, t, sharedStorage, flaky);
  const boxes: { slug: string; token: string; email: string }[] = [];
  const report: Record<string, string | number> = {};

  beforeAll(async () => {
    db = await freshDb();
  }, 600_000);
  afterAll(async () => {
    const text = `KAPASİTE SONUÇLARI (PGlite, ${BOXES} kutu × ${MEMORIES} hatıra, gönderim ${SEND_LATENCY_MS} ms)\n` + Object.entries(report).map(([k, v]) => `  ${k}: ${v}`).join("\n");
    console.log(text);
    mkdirSync(".data", { recursive: true });
    writeFileSync(".data/capacity-report.txt", `${new Date().toISOString()}\n${text}\n`); // Git dışı
    await db.close();
  });

  it("hazırlık: kutular, doğrulanmış e-postalar ve hatıralar", async () => {
    const t0 = performance.now();
    const T = BEFORE.getTime();
    for (let i = 0; i < BOXES; i++) {
      const email = `yuk${i}@example.com`;
      const b = await createBox(at(T), { displayName: `Yük ${i}`, email }, null);
      boxes.push({ slug: b.slug, token: b.ownerSessionToken, email });
    }
    report["kutu oluşturma (ort. ms)"] = (ms(t0) / BOXES).toFixed(1);
    // Doğrulama e-postaları (gerçek akış: kuyruk → bağlantı → onay)
    // Geçici hatalı işler geri çekilir: saat ilerletilerek hepsi gönderilene kadar
    for (let k = 0; k < 50 && inner.sent.length < BOXES; k++) await processOutbox(at(T + 1000 + k * 600_000), 500);
    const tokenOf = (to: string) => /#([A-Za-z0-9_-]{20,})/.exec(inner.sent.filter((m) => m.to === to).at(-1)!.text)![1];
    for (const b of boxes) await verifyEmailToken(at(T + 10 * 3600_000), tokenOf(b.email));
    const t1 = performance.now();
    let n = 0;
    for (const b of boxes)
      for (let j = 0; j < MEMORIES; j++)
        await submitMemory(at(T + 11 * 3600_000 + n), b.slug, `ziyaretci-${n++}`.padEnd(43, "x"), { senderName: `Kişi ${j}`, message: `Mesaj ${j}`, songUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, null);
    report["hatıra gönderimi (ort. ms)"] = (ms(t1) / n).toFixed(1);
    sent.length = 0;
    expect(boxes).toHaveLength(BOXES);
  }, 600_000);

  it("açılış anı: tüm sahipler aynı anda kutusunu açar", async () => {
    const ctx = at(UNLOCK + 1000);
    const lat: number[] = [];
    const t0 = performance.now();
    const CONC = 50;
    for (let i = 0; i < boxes.length; i += CONC) {
      await Promise.all(
        boxes.slice(i, i + CONC).map(async (b) => {
          const s = performance.now();
          const v = await getOwnerView(ctx, b.slug, b.token);
          lat.push(ms(s));
          expect(v.state).toBe("open");
        }),
      );
    }
    const total = ms(t0);
    report["açılış görünümü p50 (ms)"] = pct(lat, 50).toFixed(1);
    report["açılış görünümü p95 (ms)"] = pct(lat, 95).toFixed(1);
    report["açılış görünümü toplam (sn)"] = (total / 1000).toFixed(1);
    report["açılış görünümü/sn (tek bağlantı)"] = Math.round(boxes.length / (total / 1000));
  }, 600_000);

  it("e-posta kuyruğu: 5 dakikada bir 100 iş; geçici hatalar yeniden denenir; çift gönderim yok", async () => {
    const perCall: number[] = [];
    let ticks = 0;
    let retried = 0;
    // 5 dk'lık zamanlayıcı adımları; geri çekilme (1, 2, 4 dk…) sonraki adımlarda yakalanır.
    for (let t = UNLOCK; ticks < 500; t += 5 * 60_000) {
      ticks++;
      const s = performance.now();
      const r = await processOutbox(at(t), 100);
      perCall.push(ms(s));
      retried += r.retried;
      if (r.claimed === 0 && sent.length >= BOXES) break;
    }
    const reminders = sent.filter((m) => m.subject.includes("zamanı geldi"));
    const perAddress = new Map<string, number>();
    for (const m of reminders) perAddress.set(m.to, (perAddress.get(m.to) ?? 0) + 1);
    expect(perAddress.size).toBe(BOXES);
    expect([...perAddress.values()].every((c) => c === 1)).toBe(true);
    report["hatırlatma sayısı"] = reminders.length;
    report["kuyruğun boşalması (5 dk'lık adım)"] = ticks;
    report["kuyruğun boşalması (dakika)"] = (ticks - 1) * 5;
    report["çağrı başı süre p95 (sn)"] = (pct(perCall, 95) / 1000).toFixed(1);
    report["geçici hata → yeniden deneme"] = retried;
  }, 600_000);
});
