import tr, { type Dictionary } from "./dictionaries/tr";
import en from "./dictionaries/en";
import type { Locale } from "./config";

export type { Dictionary };

export const dictionaries: Record<Locale, Dictionary> = { tr, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** `{name}` gibi yer tutucuları doldurur. Değerler düz metindir; HTML çalıştırılmaz. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
