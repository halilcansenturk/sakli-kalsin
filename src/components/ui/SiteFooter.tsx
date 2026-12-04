"use client";

import Link from "next/link";
import { brand } from "@/lib/brand";
import { useI18n } from "@/lib/i18n/client";

const LINKS = ["privacy", "terms", "community-guidelines", "contact"] as const;

/** Altbilgi: marka ve yasal sayfa bağlantıları (her sayfada). */
export function SiteFooter() {
  const { dict } = useI18n();
  return (
    <footer className="mt-auto border-t border-line/60">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-3 px-4 py-6 text-center text-xs text-muted sm:px-6">
        <p className="font-display text-base text-cream">
          {brand.wordmark.slice(0, -1)}
          <span className="text-accent">.</span>
        </p>
        <nav aria-label={dict.legal.footer}>
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            {LINKS.map((l) => (
              <li key={l}>
                <Link href={`/${l}`} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-accent hover:underline">
                  {dict.legal.links[l]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p>© 2026 {brand.name}</p>
      </div>
    </footer>
  );
}
