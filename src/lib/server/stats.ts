import "server-only";
import { campaignId, type Ctx } from "./context";

export type CampaignStats = { boxCount: number; songCount: number; audioDurationMs: number; updatedAt: string };

/**
 * Gerçek toplulaştırılmış sayaçlar: aktif kutular, aktif hatıralardaki şarkılar,
 * sunucuda ölçülmüş (doğrulanmış) toplam ses süresi. Kişisel veri dönmez.
 * Faz 5'te campaign_stats tablosu + reconciliation ile değiştirilecek.
 */
export async function getCampaignStats(ctx: Ctx): Promise<CampaignStats> {
  const cid = await campaignId(ctx);
  const [r] = await ctx.db.query<{ boxes: number; songs: number; audio_ms: number }>(
    `select
       (select count(*)::int from boxes where campaign_id = $1 and status = 'active') as boxes,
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
