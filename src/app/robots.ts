import type { MetadataRoute } from "next";
import { DISALLOW, siteOrigin } from "@/lib/seo/site";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: { userAgent: "*", allow: "/", disallow: DISALLOW },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
