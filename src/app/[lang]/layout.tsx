import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import "../globals.css";
import { getDictionary } from "@/lib/i18n";
import { isLocale, locales } from "@/lib/i18n/config";
import { I18nProvider } from "@/lib/i18n/client";
import { GoldenFlake } from "@/components/landing/GoldenFlake";
import { Snow } from "@/components/landing/Snow";
import { AmbientMusicProvider } from "@/components/ui/AmbientMusic";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["SOFT", "WONK"],
});

export async function generateStaticParams() {
  return locales.map((l) => ({ lang: l }));
}

export async function generateMetadata(): Promise<Metadata> {
  const l = await lang();
  if (!isLocale(l)) return {};
  const dict = getDictionary(l);
  return {
    title: dict.meta.title,
    description: dict.meta.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    openGraph: {
      title: dict.meta.title,
      description: dict.meta.description,
      type: "website",
      siteName: "Saklı Kalsın",
      locale: l === "en" ? "en_GB" : "tr_TR",
    },
    twitter: { card: "summary_large_image", title: dict.meta.title, description: dict.meta.description },
  };
}

export const viewport: Viewport = {
  themeColor: "#121C24",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const l = await lang();
  if (!isLocale(l)) notFound();
  const dict = getDictionary(l);
  return (
    <html lang={l} className={`${inter.variable} ${fraunces.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-night"
        >
          {dict.common.skipToContent}
        </a>
        <Snow />
        <I18nProvider locale={l} dict={dict}>
          <AmbientMusicProvider>{children}</AmbientMusicProvider>
          <GoldenFlake />
        </I18nProvider>
      </body>
    </html>
  );
}
