import "server-only";
import { io } from "next/cache";
import { campaignPhase, resolveCampaign, type Campaign, type CampaignPhase } from "@/lib/campaign";

/** İstek anındaki kampanya aşaması (sunucu saati). Sayfalar bunu Suspense içinde çağırır. */
export async function currentPhase(): Promise<{ campaign: Campaign; phase: CampaignPhase }> {
  await io();
  const campaign = resolveCampaign();
  return { campaign, phase: campaignPhase(campaign, Date.now()) };
}
