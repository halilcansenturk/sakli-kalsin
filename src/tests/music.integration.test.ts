// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { clearMusicCache, createYouTubeProvider, decodeEntities, quotaDay, searchMusic } from "@/lib/server/music";
import { BEFORE, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});
beforeEach(() => clearMusicCache());

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return `${e.code}${e.details ? ":" + Object.values(e.details).join(",") : ""}`;
    throw e;
  }
};

function fakeFetch(status = 200, calls: URL[] = []): typeof fetch {
  return (async (input: URL) => {
    calls.push(new URL(input));
    return new Response(
      JSON.stringify({
        nextPageToken: "CAgQAA",
        items: [
          { id: { videoId: "dQw4w9WgXcQ" }, snippet: { title: "Sezen Aksu &#39;Gülümse&#39; &amp; dahası", channelTitle: "Kanal", thumbnails: { default: { url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg" } } } },
          { id: { videoId: "bad id" }, snippet: { title: "x" } },
          { id: { videoId: "abcdefghijk" }, snippet: { title: "y", channelTitle: "z", thumbnails: { default: { url: "https://evil.example/x.jpg" } } } },
        ],
      }),
      { status, headers: { "content-type": "application/json" } },
    );
  }) as unknown as typeof fetch;
}

describe("şarkı arama (YouTube adapter)", () => {
  it("sonuçlar normalize resmi URL'ye dönüşür; HTML varlıkları çözülür; güvenilmeyen görsel atılır", async () => {
    const calls: URL[] = [];
    const page = await searchMusic(ctxAt(db, BEFORE), createYouTubeProvider("k", fakeFetch(200, calls)), { q: "  gülümse ", locale: "tr" }, "c1");
    expect(page.results).toHaveLength(2);
    expect(page.results[0]).toMatchObject({ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", title: "Sezen Aksu 'Gülümse' & dahası" });
    expect(page.results[1].thumbnail).toBeNull();
    expect(page.nextPageToken).toBe("CAgQAA");
    expect(calls[0].searchParams.get("q")).toBe("gülümse");
    expect(calls[0].searchParams.get("videoCategoryId")).toBe("10");
  });

  it("aynı sorgu önbellekten gelir ve kotayı tekrar harcamaz", async () => {
    const calls: URL[] = [];
    const p = createYouTubeProvider("k", fakeFetch(200, calls));
    await searchMusic(ctxAt(db, BEFORE), p, { q: "tarkan" }, "c2");
    await searchMusic(ctxAt(db, BEFORE), p, { q: "TARKAN" }, "c2");
    expect(calls).toHaveLength(1);
  });

  it("çok kısa/uzun sorgu reddedilir; anahtar yoksa açık 'yapılandırılmadı' hatası (sahte sonuç yok)", async () => {
    expect(await code(searchMusic(ctxAt(db, BEFORE), createYouTubeProvider("k", fakeFetch()), { q: "a" }, "c"))).toBe("invalid_input:length");
    expect(await code(searchMusic(ctxAt(db, BEFORE), createYouTubeProvider("k", fakeFetch()), { q: "x".repeat(81) }, "c"))).toBe("invalid_input:length");
    expect(await code(searchMusic(ctxAt(db, BEFORE), null, { q: "tarkan" }, "c"))).toBe("search_unavailable:not_configured");
  });

  it("YouTube kota hatası (403) ve günlük sınır açık hata olarak döner", async () => {
    expect(await code(searchMusic(ctxAt(db, BEFORE), createYouTubeProvider("k", fakeFetch(403)), { q: "kota" }, "c3"))).toBe("search_unavailable:quota");
    process.env.YOUTUBE_DAILY_SEARCH_LIMIT = "1";
    const later = ctxAt(db, BEFORE.getTime() + 3 * 86400_000);
    const p = createYouTubeProvider("k", fakeFetch());
    expect(await code(searchMusic(later, p, { q: "bir" }, "c4"))).toBe("ok");
    expect(await code(searchMusic(later, p, { q: "iki" }, "c4"))).toBe("search_unavailable:quota");
    delete process.env.YOUTUBE_DAILY_SEARCH_LIMIT;
  });

  it("istemci başına istek sınırı", async () => {
    const p = createYouTubeProvider("k", fakeFetch());
    const ctx = ctxAt(db, BEFORE.getTime() + 7 * 86400_000);
    for (let i = 0; i < 30; i++) await searchMusic(ctx, p, { q: `sorgu ${i}` }, "c5");
    expect(await code(searchMusic(ctx, p, { q: "bir fazla" }, "c5"))).toBe("too_many_requests");
    expect(await code(searchMusic(ctx, p, { q: "bir fazla" }, "baska"))).toBe("ok");
  });

  it("yardımcılar: entity çözme ve Pasifik saatine göre kota günü", () => {
    expect(decodeEntities("a &quot;b&quot; &#x27;c&#x27;")).toBe(`a "b" 'c'`);
    expect(quotaDay(new Date("2026-12-04T07:59:00Z"))).toBe("2026-12-03");
    expect(quotaDay(new Date("2026-12-04T08:01:00Z"))).toBe("2026-12-04");
  });
});
