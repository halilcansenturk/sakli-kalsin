import { NextResponse } from "next/server";
import { resolveCampaign } from "@/lib/campaign";

/**
 * Geri sayım için sunucu saati. Yalnızca arayüz farkını hesaplamak içindir;
 * asıl tarih kilidi her özel okuma yolunda sunucuda ayrıca uygulanır.
 */
export async function GET() {
  const campaign = resolveCampaign();
  return NextResponse.json(
    {
      now: new Date().toISOString(),
      campaign: {
        key: campaign.key,
        unlockAt: campaign.unlockAt,
        submissionsCloseAt: campaign.submissionsCloseAt,
        timeZone: campaign.timeZone,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
