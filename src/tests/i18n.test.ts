import { describe, expect, it } from "vitest";
import tr from "@/lib/i18n/dictionaries/tr";
import en from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n";
import { pickLocaleFromHeader } from "@/lib/i18n/config";
import { possessive, turkishGenitive } from "@/lib/i18n/possessive";

function keyPaths(obj: unknown, prefix = ""): string[] {
  if (Array.isArray(obj)) return obj.flatMap((v, i) => keyPaths(v, `${prefix}[${i}]`));
  if (obj && typeof obj === "object")
    return Object.entries(obj).flatMap(([k, v]) => keyPaths(v, prefix ? `${prefix}.${k}` : k));
  return [prefix];
}

function placeholders(s: string) {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe("sözlükler", () => {
  it("TR ve EN aynı anahtarlara sahip (eksik çeviri yok)", () => {
    expect(keyPaths(en).sort()).toEqual(keyPaths(tr).sort());
  });

  it("boş çeviri yok ve yer tutucular eşleşiyor", () => {
    const get = (o: unknown, path: string) =>
      path.split(/\.|\[|\]/).filter(Boolean).reduce<unknown>((acc, k) => (acc as Record<string, unknown>)[k], o);
    for (const path of keyPaths(tr)) {
      const a = get(tr, path) as string;
      const b = get(en, path) as string;
      expect(a.trim(), path).not.toBe("");
      expect(b.trim(), path).not.toBe("");
      expect(placeholders(b), path).toEqual(placeholders(a));
    }
  });

  it("Türkçe karakterler UTF-8 olarak korunur", () => {
    expect(tr.home.tagline).toBe("Zamanı geldiğinde aç.");
    expect("ı İ ş Ş ç Ç ğ Ğ ü Ü ö Ö").toMatch(/^[ıİşŞçÇğĞüÜöÖ ]+$/);
  });

  it("format yer tutucuları doldurur, bilinmeyenleri bırakır", () => {
    expect(format("Kalan: {count} {x}", { count: 3 })).toBe("Kalan: 3 {x}");
  });
});

describe("dil seçimi", () => {
  it("Accept-Language", () => {
    expect(pickLocaleFromHeader("en-US,en;q=0.9,tr;q=0.8")).toBe("en");
    expect(pickLocaleFromHeader("de-DE,tr;q=0.5")).toBe("tr");
    expect(pickLocaleFromHeader("de-DE")).toBe("tr");
    expect(pickLocaleFromHeader("tr;q=0.4,en;q=0.9")).toBe("en");
    expect(pickLocaleFromHeader(null)).toBe("tr");
  });
});

describe("iyelik eki", () => {
  it.each([
    ["Deniz", "Deniz'in"],
    ["Ayşe", "Ayşe'nin"],
    ["Can", "Can'ın"],
    ["Ufuk", "Ufuk'un"],
    ["Gül", "Gül'ün"],
    ["Ali", "Ali'nin"],
    ["Bora", "Bora'nın"],
    ["Ömür", "Ömür'ün"],
    ["Ilgaz", "Ilgaz'ın"],
  ])("%s → %s", (name, expected) => {
    expect(turkishGenitive(name)).toBe(expected);
  });

  it("İngilizce", () => {
    expect(possessive("Deniz", "en")).toBe("Deniz's");
    expect(possessive("James", "en")).toBe("James'");
  });
});
