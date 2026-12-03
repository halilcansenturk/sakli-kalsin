"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { LOCALE_COOKIE, type Locale } from "./config";
import type { Dictionary } from "./index";

type I18nValue = { locale: Locale; dict: Dictionary };

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ locale, dict, children }: I18nValue & { children: ReactNode }) {
  return <I18nContext.Provider value={{ locale, dict }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n, I18nProvider içinde kullanılmalı.");
  return value;
}

/**
 * Dili değiştirir: tercih bir yıl saklanan bir çerezde tutulur, ardından aynı URL
 * yeni dille yeniden yüklenir. Form taslakları sessionStorage'da tutulduğu için
 * (useDraft) girdiler kaybolmaz.
 *
 * Neden tam yenileme: istemci yönlendiricisi (Cache Components + Activity) eski
 * dildeki ağacı gizli tutup yenisini yanına bağlar; aynı form `id`'leri iki kez
 * DOM'da olur ve etiket/ekran okuyucu ilişkileri gizli kopyaya gider.
 */
export function useSwitchLocale() {
  const [pending, setPending] = useState(false);
  const switchLocale = (next: Locale) => {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    setPending(true);
    window.location.reload();
  };
  return { switchLocale, pending };
}
