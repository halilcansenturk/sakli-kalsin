"use client";

import { useSyncExternalStore, type ComponentProps } from "react";

const noop = () => () => {};

/** Sunucu çıktısında ve hidrasyon tamamlanana kadar false; tarayıcıda React devraldıktan sonra true. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/**
 * JavaScript hazır olmadan kullanılamayan form. Sayfa yavaş yüklenirken (yavaş mobil ağ, ilk derleme)
 * kullanıcı yazıp "Gönder"e basarsa tarayıcı formu klasik yolla gönderir ve girilen her şey kaybolur.
 * Bunu önlemek için tüm alanlar hidrasyona kadar `fieldset disabled` ile kilitlidir; devre dışı
 * gönder düğmesi Enter ile örtük gönderimi de engeller. `display: contents` düzeni bozmaz.
 */
export function SafeForm({ children, ...props }: ComponentProps<"form">) {
  const ready = useHydrated();
  return (
    <form {...props} data-ready={ready ? "" : undefined}>
      <fieldset disabled={!ready} className="contents">
        {children}
      </fieldset>
    </form>
  );
}
