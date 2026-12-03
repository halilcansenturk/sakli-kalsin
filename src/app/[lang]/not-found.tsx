import Link from "next/link";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell } from "@/components/ui/PageShell";
import { EnvelopeIcon } from "@/components/icons/MemoryIcons";

export default async function NotFound() {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <div className="flex flex-col items-center pt-10 text-center">
        <EnvelopeIcon className="h-24 w-24 -rotate-6 opacity-80" />
        <h1 className="mt-6 font-display text-3xl text-cream">{dict.errors.notFoundTitle}</h1>
        <p className="mt-2 text-muted">{dict.errors.notFoundBody}</p>
        <Link href="/" className="mt-8 inline-flex min-h-12 items-center rounded-2xl bg-accent px-6 font-semibold text-night">
          {dict.common.home}
        </Link>
      </div>
    </PageShell>
  );
}
