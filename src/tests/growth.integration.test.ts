// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, getOwnerView } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import { countEvent, parseClientEvent, recentEvents } from "@/lib/server/events";
import { adsConfig, adsTxt } from "@/lib/ads/config";
import { legalInfo } from "@/lib/legal/config";
import { legalDoc } from "@/lib/legal/content";
import { resolveCampaign } from "@/lib/campaign";
import { DISALLOW, PUBLIC_PAGES, siteOrigin } from "@/lib/seo/site";
import { ogSafeName } from "@/lib/og/card";
import { BEFORE, UNLOCK, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});
const at = (t: number) => ctxAt(db, t);
const T0 = BEFORE.getTime();
const totals = async (t: number) => Object.fromEntries((await recentEvents(at(t))).map((r) => [`${r.event}${r.channel ? ":" + r.channel : ""}`, r.count]));

describe("toplulaştırılmış ölçüm", () => {
  it("sunucu olayları gerçek işlemle sayılır; idempotent tekrar ve ikinci açılış sayılmaz", async () => {
    const b = await createBox(at(T0), { displayName: "Ölçüm", email: "" }, "olcum-1");
    await createBox(at(T0), { displayName: "Ölçüm", email: "" }, "olcum-1"); // aynı anahtar: tekrar
    await submitMemory(at(T0), b.slug, undefined, { message: "merhaba" }, null);
    await getOwnerView(at(UNLOCK + 1000), b.slug, b.ownerSessionToken);
    await getOwnerView(at(UNLOCK + 2000), b.slug, b.ownerSessionToken);
    const before = await totals(T0);
    expect(before).toMatchObject({ box_created: 1, memory_submitted: 1 });
    expect(await totals(UNLOCK + 3000)).toMatchObject({ box_opened: 1 });
  });

  it("istemci yalnız izinli olay/kanal gönderebilir; fazladan alan reddedilir", async () => {
    expect(parseClientEvent({ event: "share_clicked", channel: "x" })).toEqual({ event: "share_clicked", channel: "x" });
    expect(parseClientEvent({ event: "create_from_success" })).toEqual({ event: "create_from_success", channel: "" });
    for (const bad of [
      { event: "box_created" },
      { event: "share_clicked" },
      { event: "share_clicked", channel: "facebook" },
      { event: "share_clicked", channel: "x", slug: "abc" },
      { event: "create_from_success", channel: "x" },
    ]) {
      expect(() => parseClientEvent(bad)).toThrow(AppError);
    }
    await countEvent(at(T0), "share_clicked", "whatsapp");
    await countEvent(at(T0), "share_clicked", "whatsapp");
    expect((await totals(T0))["share_clicked:whatsapp"]).toBe(2);
    // Instagram hikâyesi düğmesi (0010 migration'ı kanal kısıtını genişletir).
    expect(parseClientEvent({ event: "share_clicked", channel: "instagram" })).toEqual({ event: "share_clicked", channel: "instagram" });
    await countEvent(at(T0), "share_clicked", "instagram");
    expect((await totals(T0))["share_clicked:instagram"]).toBe(1);
    // Tabloda kimlik/URL tutacak sütun yok.
    const cols = await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'event_counts' order by 1");
    expect(cols.map((c) => c.column_name)).toEqual(["channel", "count", "day", "event"]);
  });
});

describe("reklam bayrağı", () => {
  const ids = { NEXT_PUBLIC_ADSENSE_CLIENT_ID: "ca-pub-1234567890123456", NEXT_PUBLIC_ADSENSE_HOME_SLOT: "1234567890" };
  it("varsayılan kapalı; geliştirmede yalnız yer tutucu; gerçek reklam yalnız production + kimlik", () => {
    expect(adsConfig({}).mode).toBe("off");
    expect(adsConfig({ ...ids, ADS_ENABLED: "1" }).mode).toBe("off");
    expect(adsConfig({ ...ids, ADS_ENABLED: "true", NODE_ENV: "development" }).mode).toBe("placeholder");
    expect(adsConfig({ ADS_ENABLED: "true", NODE_ENV: "production" }).mode).toBe("placeholder");
    expect(adsConfig({ ...ids, ADS_ENABLED: "true", NODE_ENV: "production", NEXT_PUBLIC_ADSENSE_CLIENT_ID: "pub-evil" }).mode).toBe("placeholder");
    const live = adsConfig({ ...ids, ADS_ENABLED: "true", NODE_ENV: "production" });
    expect(live).toEqual({ mode: "live", client: ids.NEXT_PUBLIC_ADSENSE_CLIENT_ID, slots: { home: "1234567890", success: null } });
    expect(adsTxt(live)).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
    expect(adsTxt(adsConfig({}))).toBeNull();
  });

  it("gizlilik metni reklam durumunu doğru anlatır", () => {
    const c = resolveCampaign("new-year-2027", "test");
    const off = JSON.stringify(legalDoc("privacy", "tr", legalInfo({}), c.unlockAt, c.deleteAt));
    expect(off).toContain("Analiz veya reklam çerezi yoktur");
    expect(off).not.toContain("AdSense");
    const on = JSON.stringify(legalDoc("privacy", "tr", legalInfo({ ...ids, ADS_ENABLED: "true", NODE_ENV: "production" }), c.unlockAt, c.deleteAt));
    expect(on).toContain("Google AdSense");
    expect(on).not.toContain("Analiz veya reklam çerezi yoktur");
  });
});

describe("arama motoru ve paylaşım kartı", () => {
  it("sitemap yalnız tanıtım/yasal sayfalar; özel yollar engelli ama /h/ önizleme için açık", () => {
    expect(PUBLIC_PAGES).not.toContain("/h");
    for (const p of ["/box/", "/access/", "/edit/", "/admin", "/api/"]) expect(DISALLOW).toContain(p);
    expect(DISALLOW.some((d) => d.startsWith("/h"))).toBe(false);
    expect(siteOrigin({})).toBeNull();
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "http://example.com" })).toBeNull();
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "https://ornek.example/yol" })).toBe("https://ornek.example");
  });

  it("görünen isim kartta temizlenir ve kısaltılır", () => {
    expect(ogSafeName("  Ayşe\u202e\u0000 ")).toBe("Ayşe");
    expect([...ogSafeName("ğ".repeat(80))].length).toBe(40);
  });
});
