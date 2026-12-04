import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { OG_SIZE, OG_TYPE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Saklı Kalsın";

/** Site geneli paylaşım görseli (dil başına build'de üretilir). */
export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const l = (await params).lang;
  const locale = isLocale(l) ? l : defaultLocale;
  const d = getDictionary(locale);
  return ogCard({ locale, heading: d.og.heading, sub: d.og.sub });
}
