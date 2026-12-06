"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

/**
 * Easter egg: her 30 saniyede bir, karların arasından altın bir kar tanesi süzülür.
 * Üstüne tıklayan küçük bir yeni yıl mesajı bulur.
 * - Kar katmanının aksine tıklanabilir; yalnız tanenin kendisi tıklamayı yakalar, sayfanın geri kalanı etkilenmez.
 * - Açılış sahnesinin (z-50) altında kalır; hareket azaltma tercihinde hiç görünmez (kar gibi).
 * - Rastgele konum yalnız tarayıcıda, ilk tanede seçilir (sunucu çıktısında yoktur, hydration farkı oluşmaz).
 */
const EVERY_MS = 30_000;

type Drop = { id: number; left: number; drift: number };

export function GoldenFlake() {
  const { dict } = useI18n();
  const [drop, setDrop] = useState<Drop | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0;
    const t = window.setInterval(() => {
      n += 1;
      setDrop({ id: n, left: 8 + Math.random() * 80, drift: Math.round(-40 + Math.random() * 80) });
    }, EVERY_MS);
    return () => window.clearInterval(t);
  }, []);

  const catchIt = () => {
    setDrop(null);
    dialog.current?.showModal();
  };

  return (
    <>
      {drop ? (
        <button
          key={drop.id}
          type="button"
          onClick={catchIt}
          onAnimationEnd={(e) => e.target === e.currentTarget && setDrop(null)}
          aria-label={dict.easterEgg.label}
          className="sk-golden"
          style={{ left: `${drop.left}%`, "--drift": `${drop.drift}px` } as CSSProperties}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- küçük dekoratif görsel, optimizasyon gerekmez */}
          <img src="/easter/golden-flake.webp" alt="" width={40} height={40} draggable={false} />
        </button>
      ) : null}

      <dialog
        ref={dialog}
        aria-labelledby="sk-egg-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(92vw,26rem)] rounded-3xl border border-accent/30 bg-night p-0 text-cream shadow-2xl backdrop:bg-black/70"
      >
        <div className="relative flex flex-col items-center gap-3 px-6 pt-8 pb-7 text-center">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label={dict.player.close}
            className="absolute top-3 right-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-cream focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- küçük dekoratif görsel */}
          <img src="/easter/golden-flake.webp" alt="" width={72} height={72} className="sk-star" />
          <h2 id="sk-egg-title" className="font-display text-2xl text-accent">
            {dict.easterEgg.title}
          </h2>
          <p className="text-base leading-relaxed text-cream/90">{dict.easterEgg.body}</p>
        </div>
      </dialog>
    </>
  );
}
