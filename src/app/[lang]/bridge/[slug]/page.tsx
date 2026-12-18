import type { Metadata } from "next";
import { Suspense } from "react";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell } from "@/components/ui/PageShell";
import { BridgeView } from "@/components/box/BridgeViews";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Alan adı köprüsü dönüşü. Paket URL fragment'ındadır; sunucuya yalnız HTTPS POST ile gider. */
export default async function BridgePage({ params }: PageProps<"/[lang]/bridge/[slug]">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <Suspense>
        <BridgeSlug params={params} />
      </Suspense>
    </PageShell>
  );
}

async function BridgeSlug({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <BridgeView slug={slug} />;
}
