import type { Locale } from "./config";

const BACK_UNROUNDED = "aı";
const FRONT_UNROUNDED = "ei";
const BACK_ROUNDED = "ou";
const FRONT_ROUNDED = "öü";
const VOWELS = "aıeioöuüâîû";

/**
 * Türkçe ilgi hâli eki (Deniz'in, Ayşe'nin, Can'ın, Ufuk'un, Gül'ün).
 * Kullanıcı adı takma ad olabildiği için ünlü yoksa "'in" varsayılır.
 */
export function turkishGenitive(name: string): string {
  const lower = name.toLocaleLowerCase("tr-TR");
  let lastVowel = "";
  for (let i = lower.length - 1; i >= 0; i--) {
    if (VOWELS.includes(lower[i])) {
      lastVowel = lower[i].replace("â", "a").replace("î", "i").replace("û", "u");
      break;
    }
  }
  const lastLetter = [...lower].reverse().find((ch) => /\p{L}/u.test(ch)) ?? "";
  const endsWithVowel = lastLetter !== "" && VOWELS.includes(lastLetter);
  let vowel = "i";
  if (BACK_UNROUNDED.includes(lastVowel)) vowel = "ı";
  else if (FRONT_UNROUNDED.includes(lastVowel)) vowel = "i";
  else if (BACK_ROUNDED.includes(lastVowel)) vowel = "u";
  else if (FRONT_ROUNDED.includes(lastVowel)) vowel = "ü";
  return `${name}'${endsWithVowel ? "n" : ""}${vowel}n`;
}

export function possessive(name: string, locale: Locale): string {
  if (locale === "tr") return turkishGenitive(name);
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}
