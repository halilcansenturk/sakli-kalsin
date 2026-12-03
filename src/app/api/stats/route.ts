import { NextResponse } from "next/server";
import { requestContext } from "@/lib/server/context";
import { getCachedCampaignStats } from "@/lib/server/stats";

/** Toplulaştırılmış gerçek sayaçlar (Bölüm 10.1). Kişisel veri yok; kısa CDN önbelleği. */
export async function GET() {
  try {
    const stats = await getCachedCampaignStats(await requestContext());
    return NextResponse.json(stats, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json({ error: "stats_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
