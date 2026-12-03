import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell, Card } from "@/components/ui/PageShell";
import { PublicMemoriesView } from "@/components/box/Views";
import { requestContext } from "@/lib/server/context";
import { isValidSlug } from "@/lib/server/boxes";
import { getPublicMemories } from "@/lib/server/public-box";

// Sahip açsa bile arama motorlarına kapalı: hatıralar kişisel içeriktir.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Herkese açık hatıralar. Her istekte görünürlük kontrol edilir; gizlenince anında kapanır. */
export default async function PublicMemoriesPage({ params }: PageProps<"/[lang]/h/[slug]/memories">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <Suspense
        fallback={
          <Card className="text-center text-muted">
            <p role="status">{dict.common.loading}</p>
          </Card>
        }
      >
        <Content params={params} notPublic={dict.publicMemories.notPublic} cta={dict.publicMemories.cta} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ params, notPublic, cta }: { params: Promise<{ slug: string }>; notPublic: string; cta: string }) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const view = await getPublicMemories(await requestContext(), slug);
  if (view.state === "hidden") {
    return (
      <Card className="flex flex-col items-center gap-4 text-center">
        <p className="text-muted">{notPublic}</p>
        <Link href="/" className="font-semibold text-accent underline underline-offset-4">
          {cta}
        </Link>
      </Card>
    );
  }
  return <PublicMemoriesView slug={slug} displayName={view.displayName} memories={view.memories} nextCursor={view.nextCursor} />;
}
