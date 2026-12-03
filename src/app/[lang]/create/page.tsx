import type { Metadata } from "next";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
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
      <p className="mt-2 mb-6 text-muted">{dict.create.intro}</p>
      <Card>
        <CreateBoxForm />
      </Card>
    </PageShell>
  );
}
