import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, siteOrigin } from "@/lib/seo/site";

/** Yalnız tanıtım ve yasal sayfalar. Dil, çerez/Accept-Language ile seçildiğinden URL'ler öneksizdir. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  if (!origin) return [];
  return PUBLIC_PAGES.map((p) => ({
    url: `${origin}${p === "/" ? "" : p}`,
    changeFrequency: p === "/" ? "daily" : "monthly",
    priority: p === "/" ? 1 : p === "/create" ? 0.8 : 0.3,
  }));
}
