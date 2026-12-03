import "server-only";
import type { Ctx } from "./context";
import { hmac } from "./crypto";
import { AppError } from "./errors";

/**
 * Site içi şarkı arama. Sağlayıcı değiştirilebilir (adapter). Seçilen sonuç hatıraya
 * yalnız NORMALİZE RESMİ URL olarak kaydedilir; API'den gelen başlık/kanal adı
 * kalıcı olarak saklanmaz (YouTube API politikaları: API verisi en fazla 30 gün,
 * düzenli yenileme). Sahte sonuç yoktur: servis yoksa/kota bittiyse açık hata döner
 * ve kullanıcı bağlantı yapıştırarak devam eder.
 */

export type MusicResult = {
  id: string;
  title: string;
  artist: string;
  url: string;
  thumbnail: string | null;
  source: "youtube";
};
export type MusicPage = { results: MusicResult[]; nextPageToken: string | null; provider: string };

export interface MusicSearchProvider {
  name: string;
  search(query: string, opts: { locale: "tr" | "en"; pageToken?: string | null }): Promise<MusicPage>;
}

export class SearchUnavailable extends Error {
  constructor(public reason: "not_configured" | "quota" | "upstream") {
    super(reason);
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (ENTITIES[k]) return ENTITIES[k];
    if (k.startsWith("#x")) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (k.startsWith("#")) return String.fromCodePoint(parseInt(k.slice(1), 10));
    return m;
  });
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

export function createYouTubeProvider(apiKey: string, fetchImpl: typeof fetch = fetch): MusicSearchProvider {
  return {
    name: "youtube",
    async search(query, { locale, pageToken }) {
      const u = new URL("https://www.googleapis.com/youtube/v3/search");
      u.searchParams.set("part", "snippet");
      u.searchParams.set("type", "video");
      u.searchParams.set("videoCategoryId", "10"); // Müzik
      u.searchParams.set("maxResults", "8");
      u.searchParams.set("safeSearch", "moderate");
      u.searchParams.set("relevanceLanguage", locale);
      u.searchParams.set("q", query);
      u.searchParams.set("fields", "nextPageToken,items(id/videoId,snippet(title,channelTitle,thumbnails/default/url))");
      if (pageToken) u.searchParams.set("pageToken", pageToken);
      u.searchParams.set("key", apiKey);
      let res: Response;
      try {
        res = await fetchImpl(u, { signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
      } catch {
        throw new SearchUnavailable("upstream");
      }
      if (res.status === 403 || res.status === 429) throw new SearchUnavailable("quota");
      if (!res.ok) throw new SearchUnavailable("upstream");
      const body = (await res.json()) as {
        nextPageToken?: string;
        items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { default?: { url?: string } } } }[];
      };
      const results: MusicResult[] = [];
      for (const it of body.items ?? []) {
        const id = it.id?.videoId;
        if (!id || !YT_ID.test(id)) continue;
        const thumb = it.snippet?.thumbnails?.default?.url ?? null;
        results.push({
          id,
          title: decodeEntities(it.snippet?.title ?? "").slice(0, 200),
          artist: decodeEntities(it.snippet?.channelTitle ?? "").slice(0, 120),
          url: `https://www.youtube.com/watch?v=${id}`,
          // Yalnız YouTube'un kendi görsel sunucusundan küçük görsel.
          thumbnail: thumb && /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/[a-z0-9_]+\.jpg$/.test(thumb) ? thumb : null,
          source: "youtube",
        });
      }
      const next = body.nextPageToken && /^[A-Za-z0-9_-]{1,64}$/.test(body.nextPageToken) ? body.nextPageToken : null;
      return { results, nextPageToken: next, provider: "youtube" };
    },
  };
}

/* ------------------------------------------------------------------ */
/* Önbellek, kota ve istek sınırı                                       */
/* ------------------------------------------------------------------ */

const CACHE_TTL_MS = 60 * 60_000; // kısa: API verisi kalıcı saklanmaz
const CACHE_MAX = 500;
type Cached = { at: number; page: MusicPage };
const g = globalThis as unknown as { __skMusicCache?: Map<string, Cached>; __skMusicRate?: Map<string, number[]> };
const cache = (g.__skMusicCache ??= new Map());
const rate = (g.__skMusicRate ??= new Map());

const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX = 30;

/** YouTube kotası Pasifik saatiyle gece yarısı sıfırlanır. */
export function quotaDay(now: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dailySearchLimit() {
  const n = Number(process.env.YOUTUBE_DAILY_SEARCH_LIMIT ?? 90);
  return Number.isInteger(n) && n >= 0 ? n : 90;
}

export function normalizeQuery(q: unknown): string | null {
  if (typeof q !== "string") return null;
  const s = q.normalize("NFC").replace(/\s+/g, " ").trim();
  const len = [...s].length;
  return len >= 2 && len <= 80 ? s : null;
}

export function getMusicProvider(): MusicSearchProvider | null {
  const key = process.env.YOUTUBE_API_KEY;
  return key ? createYouTubeProvider(key) : null;
}

export async function searchMusic(
  ctx: Ctx,
  provider: MusicSearchProvider | null,
  input: { q?: unknown; locale?: unknown; pageToken?: unknown },
  clientKey: string,
): Promise<MusicPage> {
  const q = normalizeQuery(input.q);
  if (!q) throw new AppError("invalid_input", { q: "length" });
  const locale = input.locale === "en" ? "en" : "tr";
  const pageToken = typeof input.pageToken === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(input.pageToken) ? input.pageToken : null;
  if (!provider) throw new AppError("search_unavailable", { reason: "not_configured" });

  const key = `${provider.name}|${locale}|${q.toLocaleLowerCase(locale)}|${pageToken ?? ""}`;
  const hit = cache.get(key);
  if (hit && ctx.now.getTime() - hit.at < CACHE_TTL_MS) return hit.page;

  // İstemci başına sınır (anahtar: sunucu sırrıyla özetlenmiş ağ adresi; ham IP saklanmaz).
  const ck = hmac(ctx.secrets.sessionSecret, `rl:music:${clientKey}`);
  const t = ctx.now.getTime();
  const hits = (rate.get(ck) ?? []).filter((x: number) => t - x < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) throw new AppError("too_many_requests");
  hits.push(t);
  rate.set(ck, hits);
  if (rate.size > 5000) rate.clear();

  // Ortak günlük kota: atomik artış; sınır aşılırsa arama durur, bağlantı yapıştırma devam eder.
  const limit = dailySearchLimit();
  if (limit === 0) throw new AppError("search_unavailable", { reason: "quota" });
  const used = await ctx.db.query(
    `insert into api_quota (provider, day, used) values ($1, $2, 1)
     on conflict (provider, day) do update set used = api_quota.used + 1 where api_quota.used < $3
     returning used`,
    [provider.name, quotaDay(ctx.now), limit],
  );
  if (!used.length) throw new AppError("search_unavailable", { reason: "quota" });

  try {
    const page = await provider.search(q, { locale, pageToken });
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: t, page });
    return page;
  } catch (e) {
    if (e instanceof SearchUnavailable) throw new AppError("search_unavailable", { reason: e.reason });
    throw e;
  }
}

export function clearMusicCache() {
  cache.clear();
  rate.clear();
}
