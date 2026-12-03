import type { CSSProperties } from "react";

/**
 * Site geneli hafif kar yağışı: sabit katman, tıklamaları engellemez. Deterministik
 * taneler (hydration farkı oluşmaz). Reduced motion'da CSS gizler.
 */
const FLAKES = Array.from({ length: 24 }, (_, i) => {
  const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280;
  return {
    left: `${(r(1) * 100).toFixed(2)}%`,
    size: `${(1.5 + r(2) * 3).toFixed(1)}px`,
    duration: `${(12 + r(3) * 14).toFixed(1)}s`,
    delay: `${(-r(4) * 20).toFixed(1)}s`,
    drift: `${Math.round(-30 + r(5) * 60)}px`,
  };
});

export function Snow() {
  return (
    <div className="sk-snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          style={
            {
              left: f.left,
              "--s": f.size,
              "--d": f.duration,
              "--delay": f.delay,
              "--drift": f.drift,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
