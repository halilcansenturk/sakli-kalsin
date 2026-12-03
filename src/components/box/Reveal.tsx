"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Açılmış hatıra kartlarının açılış hareketleri (yalnız CSS, kütüphane yok).
 * Kart ekrana girince bir kez oynar. `prefers-reduced-motion` açıksa hareketler
 * anında son hâline geçer (globals.css). JS yoksa içerik doğrudan görünür.
 */
export type RevealPhase = "idle" | "wait" | "play";

export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [phase, setPhase] = useState<RevealPhase>("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setPhase("play");
            io.disconnect();
          } else setPhase((p) => (p === "idle" ? "wait" : p));
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, phase };
}

/** Zarf: ön kapak kapanır gibi katlanır, arka kapak açılır, mektup yukarı çıkar. */
export function EnvelopeOpening({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path className="sk-env-backflap" d="M6 24L32 6l26 18z" fill="#B98F68" />
      <rect x="6" y="24" width="52" height="34" rx="4" fill="#B98F68" />
      <g className="sk-env-letter">
        <rect x="12" y="12" width="40" height="30" rx="2" fill="#FFFDF8" stroke="#43515A" strokeOpacity=".35" />
        <path d="M17 20h24M17 25h30M17 30h20" stroke="#A85D57" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
      </g>
      <path d="M6 30l26 14 26-14v24a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#D9B98F" />
      <g className="sk-env-frontflap">
        <path d="M6 24l26 18 26-18z" fill="#E3C79F" stroke="#8C6A4A" strokeOpacity=".5" strokeLinejoin="round" />
        <circle cx="32" cy="38" r="4.5" fill="#A85D57" />
      </g>
    </svg>
  );
}

/** Plak: kılıfından sağa kayarak çıkar, sonra yavaşça döner. */
export function VinylOpening({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 64" className={`overflow-visible ${className}`} aria-hidden="true">
      <g className="sk-vinyl-out">
        <g className="sk-vinyl-spin">
          <circle cx="44" cy="32" r="20" fill="#121C24" stroke="#7D8B92" strokeWidth="1.5" />
          <circle cx="44" cy="32" r="15" stroke="#43515A" strokeWidth="1.2" fill="none" />
          <circle cx="44" cy="32" r="11" stroke="#43515A" strokeWidth="1.2" fill="none" />
          <circle cx="44" cy="32" r="6" fill="#FEDA75" />
          <path d="M44 26v3" stroke="#121C24" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="44" cy="32" r="1.5" fill="#121C24" />
        </g>
      </g>
      <rect x="2" y="10" width="44" height="44" rx="4" fill="#36574B" />
      <path d="M9 20h20M9 26h14" stroke="#FFF5E6" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
