import { getDictionary, format } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { possessive } from "@/lib/i18n/possessive";
import { OG_SIZE, OG_TYPE, ogCard, ogSafeName } from "@/lib/og/card";
import { requestContext } from "@/lib/server/context";
import { getPublicBox, isValidSlug } from "@/lib/server/boxes";

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Saklı Kalsın";

/**
 * Kutuya özel paylaşım görseli: YALNIZ görünen isim (hatıra, sayı, e-posta yok).
 * Bilinmeyen/silinmiş kutu genel görsele düşer; kutunun var olup olmadığı ayırt edilemez.
 */
export default async function Image({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const l = (await params).lang;
  const locale = isLocale(l) ? l : defaultLocale;
  const d = getDictionary(locale);
  const { slug } = await params;
  const box = isValidSlug(slug) ? await getPublicBox(await requestContext(), slug) : null;
  const name = box && box.closedReason !== "suspended" ? ogSafeName(box.displayName) : "";
  if (!name) return ogCard({ locale, heading: d.og.heading, sub: d.og.sub });
  return ogCard({ locale, heading: format(d.publicBox.title, { owner: possessive(name, locale) }), sub: d.og.boxSub });
}
