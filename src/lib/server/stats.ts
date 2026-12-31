import "server-only";
import { campaignId, type Ctx } from "./context";

export type CampaignStats = { boxCount: number; songCount: number; audioDurationMs: number; updatedAt: string };

/**
 * Gerçek toplulaştırılmış sayaçlar. Kişisel veri dönmez.
 * - Kutu: bugüne kadar oluşturulan toplam; sahibi kutusunu silince DÜŞMEZ. Kutuyla aynı transaction'da
 *   artan `box_created` olayından gelir. Duran kutu sayısının altına inmez (olay tablosu eksikse).
 * - Şarkı ve ses süresi: yalnız duran aktif hatıralar, kaynak tablolardan; silinen düşer.
 */
export async function getCampaignStats(ctx: Ctx): Promise<CampaignStats> {
  const cid = await campaignId(ctx);
  const [r] = await ctx.db.query<{ boxes: number; songs: number; audio_ms: number }>(
    `select
       greatest(
         (select coalesce(sum(count), 0)::int from event_counts where event = 'box_created'),
         (select count(*)::int from boxes where campaign_id = $1)) as boxes,
       (select count(*)::int from memories m join boxes b on b.id = m.box_id
         where b.campaign_id = $1 and b.status = 'active' and m.status = 'active' and m.song_url is not null) as songs,
       (select coalesce(sum(a.duration_ms), 0)::int from memories m
          join boxes b on b.id = m.box_id
          join media_assets a on a.id = m.audio_asset_id
         where b.campaign_id = $1 and b.status = 'active' and m.status = 'active') as audio_ms`,
    [cid],
  );
  return { boxCount: r.boxes, songCount: r.songs, audioDurationMs: r.audio_ms, updatedAt: ctx.now.toISOString() };
}

/**
 * Ana sayfa her 30 sn'de bir sorar; aynı süreçteki istekler kısa bir süre aynı sonucu paylaşır
 * (veritabanına ziyaretçi başına sorgu gitmez). Eşzamanlı istekler tek sorguyu bekler.
 */
const TTL_MS = 15_000;
let cached: { at: number; value: Promise<CampaignStats> } | null = null;

export function getCachedCampaignStats(ctx: Ctx, nowMs = Date.now()): Promise<CampaignStats> {
  if (cached && nowMs - cached.at < TTL_MS) return cached.value;
  const value = getCampaignStats(ctx);
  cached = { at: nowMs, value };
  value.catch(() => {
    if (cached?.value === value) cached = null; // hata önbelleğe alınmaz
  });
  return value;
}

export function __resetStatsCache() {
  cached = null;
}
