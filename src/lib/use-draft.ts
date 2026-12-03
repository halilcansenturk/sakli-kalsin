"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Form taslağını sekme oturumu boyunca sessionStorage'da tutar. Dil değişimi,
 * sayfa yenileme veya yavaş ağ sonrası girdiler korunur. Gizli bilgi saklanmamalıdır.
 *
 * Depoya yalnızca kullanıcı bir değeri değiştirdiğinde yazılır; böylece ilk
 * yüklemedeki boş başlangıç değeri kayıtlı taslağın üzerine yazılmaz.
 */
export function useDraft<T extends Record<string, string | boolean>>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const current = useRef(value);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<T>;
        current.current = { ...current.current, ...parsed };
        setValue(current.current);
      }
    } catch {
      /* depolama kapalı olabilir; taslak olmadan devam edilir */
    }
  }, [key]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved = typeof next === "function" ? (next as (prev: T) => T)(current.current) : next;
      current.current = resolved;
      setValue(resolved);
      try {
        window.sessionStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        /* yok say */
      }
    },
    [key],
  );

  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* yok say */
    }
  }, [key]);

  return [value, update, clear] as const;
}
