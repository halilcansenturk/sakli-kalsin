"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

const BOX = "mx-auto mt-16 flex w-full max-w-2xl flex-col gap-1";
// Yer ayırma: reklam yüklenirken sayfa kaymasın (CLS).
const AREA = "min-h-[280px] w-full overflow-hidden rounded-2xl border border-line/60 bg-surface/40";

function Label() {
  const { dict } = useI18n();
  return <p className="text-center text-[11px] uppercase tracking-widest text-muted">{dict.ads.label}</p>;
}

/** Geliştirme/test: gerçek reklam isteği yok, açıkça işaretli yer tutucu. */
export function AdPlaceholder() {
  const { dict } = useI18n();
  return (
    <aside aria-label={dict.ads.label} className={BOX}>
      <Label />
      <div className={`${AREA} flex items-center justify-center border-dashed text-sm text-muted`}>{dict.ads.placeholder}</div>
    </aside>
  );
}

type AdsQueue = unknown[] & { push: (x: unknown) => void };

/**
 * Gerçek AdSense birimi (yalnız production + bayrak + kimlikler). Rıza reddi, reklam engelleyici veya
 * doldurulmayan reklamda alan tamamen gizlenir; temel deneyim etkilenmez.
 */
export function AdUnit({ client, slot }: { client: string; slot: string }) {
  const { dict } = useI18n();
  const ins = useRef<HTMLModElement>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      const w = window as unknown as { adsbygoogle?: AdsQueue };
      (w.adsbygoogle = w.adsbygoogle ?? ([] as unknown as AdsQueue)).push({});
    } catch {
      window.setTimeout(() => setHidden(true), 0);
    }
    const t = window.setTimeout(() => {
      const status = ins.current?.getAttribute("data-ad-status");
      if (status !== "filled") setHidden(true);
    }, 8000);
    return () => window.clearTimeout(t);
  }, []);

  if (hidden) return null;
  return (
    <aside aria-label={dict.ads.label} className={BOX}>
      <Script
        id="adsbygoogle"
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`}
        strategy="afterInteractive"
        crossOrigin="anonymous"
        onError={() => setHidden(true)}
      />
      <Label />
      <div className={AREA}>
        <ins
          ref={ins}
          className="adsbygoogle"
          style={{ display: "block" }}
          data-ad-client={client}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
