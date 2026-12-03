import type { Metadata } from "next";
import { Suspense } from "react";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell } from "@/components/ui/PageShell";
import { UnsubscribeView } from "@/components/email/EmailViews";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Hatırlatmayı kapatma. GET hiçbir şeyi değiştirmez; kapatma düğmeyle POST edilir. */
export default async function Page({ searchParams }: PageProps<"/[lang]/unsubscribe">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <Suspense>
        <Query searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Query({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const query = new URLSearchParams({ b: one("b"), v: one("v"), s: one("s") }).toString();
  return <UnsubscribeView query={query} />;
}
