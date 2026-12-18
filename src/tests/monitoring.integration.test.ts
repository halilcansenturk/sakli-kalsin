// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { heartbeat } from "@/lib/server/email";
import { checkHealth, cleanupErrors, recentErrors, recordError, redact, safeRoute, toReport } from "@/lib/server/monitoring";
import { UNLOCK, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});

const NOW = new Date(UNLOCK + 3600_000);

describe("hata izleme", () => {
  it("mesajdaki token, e-posta ve uzun sayılar maskelenir; uzunluk sınırlı", () => {
    const token = "Abc123_-".repeat(6);
    const out = redact(`kutu ${token} bulunamadı, sahip ayse@example.com, tel 5321234567 ` + "x ".repeat(400));
    expect(out).not.toContain(token);
    expect(out).not.toContain("ayse@example.com");
    expect(out).not.toContain("5321234567");
    expect(out.length).toBeLessThanOrEqual(300);
  });

  it("yalnız rota kalıbı kaydedilir; gerçek yol, sorgu ve başlık rapora girmez", () => {
    const err = Object.assign(new Error("db down"), { digest: "123456789" });
    const r = toReport(err, { routePath: "/[lang]/box/[slug]", routeType: "render" });
    expect(r).toEqual({ route: "/[lang]/box/[slug]", kind: "render", digest: "123456789", name: "Error", message: "db down" });
    expect(safeRoute("/tr/box/abc?token=x")).toBe("unknown");
    expect(safeRoute(undefined)).toBe("unknown");
    expect(toReport("düz metin", { routeType: "bilinmeyen" }).kind).toBe("other");
  });

  it("gün + rota başına sayılır; panel son 7 günü gösterir; 30 günden eskisi silinir", async () => {
    const r = toReport(new Error("x"), { routePath: "/api/boxes", routeType: "route" });
    await recordError(db, r, NOW);
    await recordError(db, { ...r, digest: "son" }, new Date(NOW.getTime() + 60_000));
    await recordError(db, r, new Date(NOW.getTime() - 40 * 86400_000));
    const recent = await recentErrors(db, NOW);
    expect(recent).toEqual([expect.objectContaining({ route: "/api/boxes", kind: "route", count: 2, lastDigest: "son" })]);
    expect(await cleanupErrors(db, NOW)).toBe(1);
    expect((await recentErrors(db, NOW))[0].count).toBe(2);
  });
});

describe("sağlık kontrolü", () => {
  it("veritabanı yoksa down; zamanlayıcı hiç çalışmadıysa degraded", async () => {
    const down = await checkHealth(() => Promise.reject(new Error("bağlantı yok")), NOW, { mailConfigured: true });
    expect(down.status).toBe("down");
    expect(down.checks.db).toBe("fail");
    const fresh = await checkHealth(async () => db, NOW, { mailConfigured: true });
    expect(fresh).toMatchObject({ status: "degraded", checks: { db: "ok", reminders: "unknown", cleanup: "unknown", mail: "ok" } });
  });

  it("zamanlayıcı güncelse ok; gecikmişse stale; e-posta kapalıysa off", async () => {
    await heartbeat(ctxAt(db, NOW.getTime() - 5 * 60_000), "reminders", "{}");
    await heartbeat(ctxAt(db, NOW.getTime() - 2 * 3600_000), "cleanup", "{}");
    expect((await checkHealth(async () => db, NOW, { mailConfigured: true, version: "abc1234" })).status).toBe("ok");
    // Günde bir çalışan zamanlayıcı ertesi güne kadar ok sayılır.
    expect((await checkHealth(async () => db, new Date(NOW.getTime() + 20 * 3600_000), { mailConfigured: true })).checks.reminders).toBe("ok");
    const later = new Date(NOW.getTime() + 25 * 3600_000);
    const h = await checkHealth(async () => db, later, { mailConfigured: false });
    expect(h.checks).toEqual({ db: "ok", reminders: "ok", cleanup: "stale", mail: "off" });
    expect(h.status).toBe("degraded");
  });

  it("yanıt veritabanı asılı kalırsa zaman aşımıyla down olur", async () => {
    const h = await checkHealth(() => new Promise(() => {}), NOW, { mailConfigured: true, timeoutMs: 50 });
    expect(h.status).toBe("down");
  });
});
