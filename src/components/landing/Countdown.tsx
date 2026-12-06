"use client";

import { useRef, useState } from "react";
import { countdownParts } from "@/lib/campaign";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n/config";
import { syncServerClock, useServerNow } from "@/lib/use-server-clock";

type Props = {
  /** Sunucu yapılandırmasından gelen açılış anı (UTC ISO). */
  unlockAt: string;
  timeZone: string;
  /** Sıfıra ulaşıldığında çağrılır; çağıran taraf sunucudan doğrulama yapmalıdır. */
  onReachedZero?: () => void;
  size?: "lg" | "sm";
};

/**
 * Gece yarısı herkes aynı saniyede sıfıra ulaşır. Saat doğrulaması ve sayfa yenilemesi bu kadar
 * rastgele bir süreye yayılır; böylece sunucuya tek bir dalga yerine birkaç saniyelik akış gelir.
 * Bekleme sırasında ekranda "Açılış doğrulanıyor" yazar. Yalnız ilk denemede beklenir.
 */
const ZERO_SPREAD_MS = 8_000;

export function Countdown({ unlockAt, timeZone, onReachedZero, size = "lg" }: Props) {
  const { dict, locale } = useI18n();
  const [verifying, setVerifying] = useState(false);
  const verifyingRef = useRef(false);
  const verifiedRef = useRef(false);
  const spreadRef = useRef(false);

  const { now, clock } = useServerNow(1000, (n, c) => {
    const t = Date.parse(c.unlockAt ?? unlockAt);
    if (n < t || verifyingRef.current || verifiedRef.current) return;
    // Geri sayım sıfırlandı: sunucu saatini yeniden doğrula, sonra haber ver.
    verifyingRef.current = true;
    setVerifying(true);
    const wait = spreadRef.current ? 0 : Math.random() * ZERO_SPREAD_MS;
    spreadRef.current = true;
    new Promise((r) => setTimeout(r, wait)).then(() => syncServerClock(true)).then((fresh) => {
      verifyingRef.current = false;
      if (fresh.status === "synced" && Date.now() + fresh.offsetMs >= t) {
        verifiedRef.current = true;
        setVerifying(false);
        onReachedZero?.();
      }
      // Doğrulanamazsa "Açılış doğrulanıyor" kalır; sonraki tikte yeniden denenir.
    });
  });
  const target = Date.parse(clock.unlockAt ?? unlockAt);
  const parts = now === null ? null : countdownParts(target, now);

  const dateLabel = new Intl.DateTimeFormat(intlLocale[locale], {
    dateStyle: "long",
    timeStyle: "short",
    timeZone,
  }).format(new Date(unlockAt));

  const units: { key: keyof typeof dict.countdown; value: number | null }[] = [
    { key: "days", value: parts?.days ?? null },
    { key: "hours", value: parts?.hours ?? null },
    { key: "minutes", value: parts?.minutes ?? null },
    { key: "seconds", value: parts?.seconds ?? null },
  ];

  const big = size === "lg";

  return (
    <section aria-label={dict.countdown.label} className="w-full">
      <ol
        className={`mx-auto grid grid-cols-4 ${big ? "max-w-md gap-2 sm:gap-3" : "max-w-xs gap-2"}`}
        // Ekran okuyucuya her saniye duyuru yapmamak için canlı bölge kullanılmaz.
      >
        {units.map((u) => (
          <li
            key={u.key}
            className={`flex flex-col items-center rounded-2xl border border-line bg-surface/80 ${big ? "px-1 py-3 sm:py-4" : "px-1 py-2"}`}
          >
            <span
              className={`font-display tabular-nums text-accent ${big ? "text-3xl sm:text-4xl" : "text-xl"}`}
              aria-hidden={u.value === null}
            >
              {u.value === null ? "––" : String(u.value).padStart(2, "0")}
            </span>
            <span className="mt-1 text-[11px] uppercase tracking-wider text-muted sm:text-xs">
              {dict.countdown[u.key] as string}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-center text-sm text-muted">
        {format(dict.countdown.unlockAt, { date: dateLabel })}{" "}
        <span className="whitespace-nowrap">({dict.common.tsiNote})</span>
      </p>
      <p role="status" className="mt-1 text-center text-xs text-muted">
        {verifying ? dict.countdown.verifying : clock.status === "unavailable" ? dict.countdown.clockUnavailable : ""}
      </p>
    </section>
  );
}
