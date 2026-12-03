"use client";

import { useI18n } from "@/lib/i18n/client";

export default function ErrorScreen({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { dict } = useI18n();
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-4 pt-24 text-center">
      <h1 className="font-display text-3xl text-cream">{dict.errors.genericTitle}</h1>
      <p className="mt-2 text-muted">{dict.errors.genericBody}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-8 min-h-12 rounded-2xl bg-accent px-6 font-semibold text-night"
      >
        {dict.errors.retry}
      </button>
    </main>
  );
}
