import type { Metadata } from "next";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell } from "@/components/ui/PageShell";
import { RecoverConfirmView } from "@/components/email/EmailViews";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Kurtarma bağlantısı. Token (varsa) URL fragment'ındadır ve yalnız kullanıcının açık onayıyla POST edilir. */
export default async function Page() {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <RecoverConfirmView />
    </PageShell>
  );
}
