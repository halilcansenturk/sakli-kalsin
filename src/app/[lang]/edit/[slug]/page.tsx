import { Suspense } from "react";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell } from "@/components/ui/PageShell";
import { EditMemoryView } from "@/components/box/SecretLinkViews";

/** Göndericinin kendi hatırasını düzenlemesi (gizli bağlantı veya mevcut oturum). */
export default async function EditPage({ params }: PageProps<"/[lang]/edit/[slug]">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <h1 className="mb-5 font-display text-4xl text-cream">{dict.edit.title}</h1>
      <Suspense>
        <EditSlug params={params} />
      </Suspense>
    </PageShell>
  );
}

async function EditSlug({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <EditMemoryView slug={slug} />;
}
