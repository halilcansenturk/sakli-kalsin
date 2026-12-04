"use client";

import Link from "next/link";
import { Fragment } from "react";
import { useI18n } from "@/lib/i18n/client";

const HREF = { terms: "/terms", privacy: "/privacy", guidelines: "/community-guidelines" } as const;
type Key = keyof typeof HREF;

/** `{terms}`, `{privacy}`, `{guidelines}` yer tutucularını ilgili yasal sayfa bağlantısına çevirir (yeni sekmede, form verisi kaybolmaz). */
export function LegalText({ text, className }: { text: string; className?: string }) {
  const { dict } = useI18n();
  const parts = text.split(/\{(terms|privacy|guidelines)\}/);
  return (
    <p className={className}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Link key={i} href={HREF[p as Key]} target="_blank" className="underline underline-offset-2 hover:text-accent">
            {dict.legal.inline[p as Key]}
          </Link>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </p>
  );
}
