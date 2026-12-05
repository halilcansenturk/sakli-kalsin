"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n";

/**
 * Beklenmeyen sunucu/istemci hatası. Ayrıntı gösterilmez; yalnız Next.js'in hata özeti (digest)
 * gösterilir. Bu kod yönetim panelindeki "Sunucu hataları" ve sunucu loglarıyla eşleşir.
 */
export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { dict } = useI18n();
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-4 pt-24 text-center">
      <h1 className="font-display text-3xl text-cream">{dict.errors.genericTitle}</h1>
      <p className="mt-2 text-muted">{dict.errors.genericBody}</p>
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
        <button type="button" onClick={reset} className="min-h-12 rounded-2xl bg-accent px-6 font-semibold text-night">
          {dict.errors.retry}
        </button>
        <Link href="/" className="inline-flex min-h-12 items-center rounded-2xl border border-line px-6 font-semibold text-cream hover:border-accent">
          {dict.common.home}
        </Link>
      </div>
      {error.digest ? (
        <p className="mt-6 text-xs text-muted">
          {format(dict.errors.code, { code: error.digest })}
        </p>
      ) : null}
    </main>
  );
}
