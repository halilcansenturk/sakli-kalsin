import { Suspense } from "react";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell } from "@/components/ui/PageShell";
import { AccessView } from "@/components/box/SecretLinkViews";

/** Gizli sahip bağlantısı. Token URL fragment'ındadır; sunucuya yalnız HTTPS POST ile gider. */
export default async function AccessPage({ params }: PageProps<"/[lang]/access/[slug]">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <Suspense>
        <AccessSlug params={params} />
      </Suspense>
    </PageShell>
  );
}

async function AccessSlug({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AccessView slug={slug} />;
}
