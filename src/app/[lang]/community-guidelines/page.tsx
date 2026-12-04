import type { Metadata } from "next";
import { lang } from "next/root-params";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { LegalPage, legalTitle } from "@/components/legal/LegalPage";

export async function generateMetadata(): Promise<Metadata> {
  const l = await lang();
  const locale = isLocale(l) ? l : defaultLocale;
  return { title: `${legalTitle("community-guidelines", locale)} — Saklı Kalsın` };
}

export default async function Page() {
  const l = await lang();
  return <LegalPage slug="community-guidelines" locale={isLocale(l) ? l : defaultLocale} />;
}
