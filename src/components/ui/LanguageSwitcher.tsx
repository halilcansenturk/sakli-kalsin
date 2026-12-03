"use client";

import { useI18n, useSwitchLocale } from "@/lib/i18n/client";
import { locales } from "@/lib/i18n/config";

export function LanguageSwitcher() {
  const { locale, dict } = useI18n();
  const { switchLocale, pending } = useSwitchLocale();
  return (
    <div role="group" aria-label={dict.common.language} className="flex rounded-full border border-line bg-surface/70 p-1">
      {locales.map((l) => {
        const active = l === locale;
        return (
          <button
            key={l}
            type="button"
            lang={l}
            aria-pressed={active}
            disabled={pending}
            onClick={() => !active && switchLocale(l)}
            className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold uppercase transition-colors ${
              active ? "bg-accent text-night" : "text-muted hover:text-cream"
            }`}
          >
            <span className="sr-only">{dict.common.languageNames[l]}</span>
            <span aria-hidden="true">{l}</span>
          </button>
        );
      })}
    </div>
  );
}
