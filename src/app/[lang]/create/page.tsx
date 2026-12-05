import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { lang } from "next/root-params";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { currentPhase } from "@/lib/server/phase";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell, Card } from "@/components/ui/PageShell";
import { CreateBoxForm } from "@/components/forms/CreateBoxForm";

export async function generateMetadata(): Promise<Metadata> {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return { title: `${dict.create.title} — Saklı Kalsın` };
}

export default async function CreatePage() {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <h1 className="font-display text-4xl leading-tight text-cream">{dict.create.title}</h1>
      <Suspense fallback={<Card className="mt-6 min-h-64">{null}</Card>}>
        <CreateGate dict={dict} />
      </Suspense>
    </PageShell>
  );
}

/** Kapanıştan sonra form hiç gösterilmez (API de reddeder; burada kullanıcı boşuna doldurmasın). */
async function CreateGate({ dict }: { dict: Dictionary }) {
  const { phase } = await currentPhase();
  if (phase !== "collecting") {
    // Bitti aşamasında kutular silinmiştir: kurtarma bağlantısı ve "hatıralarına ulaşabilir" yanıltıcı olur.
    const ended = phase === "ended";
    return (
      <Card className="mt-6 text-center">
        <p className="font-display text-2xl text-cream">{ended ? dict.home.ended.title : dict.home.closedTitle}</p>
        <p className="mt-2 text-muted">{ended ? dict.home.ended.body : dict.home.closedBody}</p>
        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          {ended ? null : (
            <Link href="/recover" className="inline-flex min-h-12 items-center rounded-2xl border border-line px-6 font-semibold text-cream hover:border-accent">
              {dict.home.opened.recoverCta}
            </Link>
          )}
          <Link href="/" className="inline-flex min-h-12 items-center rounded-2xl bg-accent px-6 font-semibold text-night">
            {dict.common.home}
          </Link>
        </div>
      </Card>
    );
  }
  return (
    <>
      {/* "Kutun 1 Ocak'ta açılacak" yalnız toplama döneminde doğru; kapanıştan sonra gösterilmez. */}
      <p className="mt-2 mb-6 text-muted">{dict.create.intro}</p>
      <Card>
        <CreateBoxForm />
      </Card>
    </>
  );
}
