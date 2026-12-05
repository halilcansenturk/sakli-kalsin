"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { StarIcon } from "@/components/icons/MemoryIcons";

/**
 * 1 Ocak açılış sahnesi: kapak kalkar, altın ışık yayılır, birkaç yıldız parlar, sonra
 * hatıralar görünür. Sahne opak bir zemindir; oynarken hatıralar arkada çizilmez (bkz. OpenedView). Yalnız sunucu kilidi açtıktan SONRA (açılmış görünümde) oynar;
 * kilitliyken içerik zaten istemciye gelmez.
 *
 * - Bu tarayıcıda kutunun ilk açılışında bir kez oynar (gece yarısı açık sekmede de: sayfa
 *   sunucudan yenilenince açılmış görünüm gelir ve sahne başlar).
 * - Atlanabilir; sonradan "Açılışı yeniden oynat" ile tekrar izlenebilir.
 * - `prefers-reduced-motion` açıksa kendiliğinden oynamaz.
 */
const SEEN_KEY = (slug: string) => `sk_opened_${slug}`;
const DURATION_MS = 4200;

export type CeremonyPhase = "pending" | "playing" | "done";

/**
 * Aşama ilk çizimde "pending"dir: tarayıcı belleğine (localStorage) bakılana kadar hatıralar
 * gösterilmez. Böylece sahne oynayacaksa hatıralar bir an bile önce görünmez.
 */
export function useOpeningCeremony(slug: string) {
  const [phase, setPhase] = useState<CeremonyPhase>("pending");
  const checked = useRef(false);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    let seen = true;
    try {
      seen = localStorage.getItem(SEEN_KEY(slug)) === "1";
    } catch {
      /* depolama kapalı: sahneyi oynatmadan geç */
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!seen && !reduce) {
      setPhase("playing");
      return;
    }
    if (!seen) markSeen(slug);
    setPhase("done");
  }, [slug]);

  const finish = () => {
    markSeen(slug);
    setPhase("done");
  };
  return { phase, playing: phase === "playing", replay: () => setPhase("playing"), finish };
}

function markSeen(slug: string) {
  try {
    localStorage.setItem(SEEN_KEY(slug), "1");
  } catch {
    /* yok say */
  }
}

export function OpeningCeremony({ onDone }: { onDone: () => void }) {
  const { dict } = useI18n();
  const skipRef = useRef<HTMLButtonElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    skipRef.current?.focus();
    const t = setTimeout(() => done.current(), DURATION_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.opening.label}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night px-6"
    >
      <div className="relative w-full max-w-[18rem]" aria-hidden="true">
        <div className="sk-ceremony-glow absolute inset-x-[-30%] top-[-10%] h-[90%] rounded-full" />
        {[
          "left-[2%] top-[6%] h-4 w-4",
          "right-[4%] top-[0%] h-5 w-5 [animation-delay:.3s]",
          "left-[18%] top-[-14%] h-3 w-3 [animation-delay:.6s]",
          "right-[22%] top-[-18%] h-3.5 w-3.5 [animation-delay:.9s]",
        ].map((c, i) => (
          <StarIcon key={i} className={`sk-ceremony-star absolute ${c}`} />
        ))}
        <svg viewBox="0 0 200 130" className="relative w-full overflow-visible">
          <defs>
            <linearGradient id="skc-box" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#36574B" />
              <stop offset="1" stopColor="#24413A" />
            </linearGradient>
            <radialGradient id="skc-light" cx=".5" cy="1" r=".8">
              <stop offset="0" stopColor="#FEDA75" stopOpacity=".95" />
              <stop offset="1" stopColor="#FEDA75" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* kutudan yükselen ışık */}
          <path className="sk-ceremony-beam" d="M40 54L10 -40h180L160 54z" fill="url(#skc-light)" />
          <path d="M28 54h144v66a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" fill="url(#skc-box)" />
          <rect x="90" y="54" width="20" height="74" fill="#A85D57" />
          {/* kapak */}
          <g className="sk-ceremony-lid">
            <path d="M22 42h156v14H22z" fill="#2A3A44" />
            <rect x="88" y="42" width="24" height="14" fill="#A85D57" />
            <path d="M100 42c-12-14-28-12-24-2 3 6 14 4 24 2zm0 0c12-14 28-12 24-2-3 6-14 4-24 2z" fill="#FEDA75" />
          </g>
        </svg>
      </div>
      <p className="sk-ceremony-text mt-8 text-center font-display text-3xl text-cream">{dict.opening.title}</p>
      <p className="sk-ceremony-text mt-2 text-center text-muted [animation-delay:2.1s]">{dict.opening.subtitle}</p>
      <button
        ref={skipRef}
        type="button"
        onClick={() => done.current()}
        className="absolute right-4 bottom-6 inline-flex min-h-11 items-center rounded-full border border-line bg-surface/80 px-4 text-sm font-semibold text-cream hover:border-accent"
      >
        {dict.opening.skip}
      </button>
    </div>
  );
}

export function ReplayOpeningButton({ onClick }: { onClick: () => void }) {
  const { dict } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className="mx-auto inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted hover:text-cream"
    >
      <RotateCcw className="h-4 w-4" aria-hidden />
      {dict.opening.replay}
    </button>
  );
}
