"use client";

import { useEffect, useState, type CSSProperties } from "react";

/**
 * Site geneli hafif kar yağışı. Kar SAYFAYA bağlıdır, ekrana değil: aşağı kaydırınca yukarıdaki kar
 * yerinde yağmaya devam eder, aşağıda da kendi karı yağar. Sayfa, ekran yüksekliğinde şeritlere
 * bölünür; her şeritte aynı yoğunlukta tane düşer (uzun sayfada kar seyrelmez).
 * - Tıklamaları engellemez; deterministik taneler (hydration farkı oluşmaz). Sunucu çıktısında tek şerit
 *   vardır, sayfa boyu tarayıcıda ölçülünce şerit sayısı artar.
 * - Çok uzun sayfalarda en fazla MAX_BANDS şerit çizilir (yüzlerce animasyonlu öğe olmasın).
 * - Hareket azaltma tercihinde CSS gizler.
 */
const PER_BAND = 20;
const MAX_BANDS = 14;

/**
 * Sabit tohumlu karıştırma (hydration için deterministik). Eski doğrusal formül ardışık tanelere
 * birbirine bağlı konum ve gecikme veriyordu; taneler ilk anda çizgiler hâlinde, sıralı görünüyordu.
 */
function rand(i: number, n: number): number {
  let t = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(n + 1, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 16), 0x7feb352d);
  t = Math.imul(t ^ (t >>> 15), 0x846ca68b);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

const FLAKES = Array.from({ length: PER_BAND * MAX_BANDS }, (_, i) => {
  const duration = 12 + rand(i, 3) * 14;
  return {
    left: `${(rand(i, 1) * 100).toFixed(2)}%`,
    size: `${(1.5 + rand(i, 2) * 3).toFixed(1)}px`,
    duration: `${duration.toFixed(1)}s`,
    // Düşüşün rastgele bir anından başlar: sayfa açıldığında taneler zaten her yüksekliğe dağılmıştır.
    delay: `${(-rand(i, 4) * duration).toFixed(1)}s`,
    drift: `${Math.round(-30 + rand(i, 5) * 60)}px`,
  };
});

export function Snow() {
  const [bands, setBands] = useState(1);

  useEffect(() => {
    const measure = () => {
      const page = document.documentElement.scrollHeight;
      const screen = window.innerHeight || 1;
      setBands(Math.min(MAX_BANDS, Math.max(1, Math.ceil(page / screen))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div className="sk-snow" aria-hidden="true">
      {Array.from({ length: bands }, (_, b) => (
        <div key={b} className="sk-snow-band" style={{ top: `${b * 100}vh` }}>
          {FLAKES.slice(b * PER_BAND, (b + 1) * PER_BAND).map((f, i) => (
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
      ))}
    </div>
  );
}
