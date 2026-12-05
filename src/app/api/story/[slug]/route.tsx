import type { NextRequest } from "next/server";
import { getDictionary, format } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { possessive } from "@/lib/i18n/possessive";
import { ogSafeName, storyCard } from "@/lib/og/card";
import { requestContext } from "@/lib/server/context";
import { getPublicBox, isValidSlug } from "@/lib/server/boxes";

/**
 * GET /api/story/<slug>?lang=tr — Instagram hikâyesi için 1080×1920 PNG.
 * Paylaşım kartıyla aynı kural: YALNIZ görünen isim (hatıra, sayı, e-posta yok). Bilinmeyen,
 * silinmiş ya da askıya alınmış kutu genel görsele düşer; kutunun varlığı ayırt edilemez.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const l = req.nextUrl.searchParams.get("lang");
  const locale = isLocale(l) ? l : defaultLocale;
  const d = getDictionary(locale);
  const { slug } = await params;
  const box = isValidSlug(slug) ? await getPublicBox(await requestContext(), slug) : null;
  const name = box && box.closedReason !== "suspended" ? ogSafeName(box.displayName) : "";
  const heading = name ? format(d.publicBox.title, { owner: possessive(name, locale) }) : d.og.heading;
  const res = storyCard({ locale, heading, sub: name ? d.og.boxSub : d.og.sub, cta: d.og.storyCta });
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex");
  return res;
}
