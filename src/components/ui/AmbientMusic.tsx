"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Music, X } from "lucide-react";
import { brand } from "@/lib/brand";
import { useI18n } from "@/lib/i18n/client";

/**
 * İsteğe bağlı arka plan müziği. Varsayılan KAPALI; hiçbir zaman kendiliğinden başlamaz
 * ve tercih saklanmaz. Açılınca YouTube'un resmi oynatıcısı görünür bir panelde
 * (en az 200×200 px, YouTube API kuralı) çalar; kapatınca oynatıcı kaldırılır.
 * Ses, arka plan müziği olarak kısık başlar (AMBIENT_VOLUME).
 *
 * brand.ambientMusic.file tanımlıysa (lisanslı yerel dosya) YouTube kullanılmaz: dosya
 * görünmez bir <audio> ile döngüde ve kısık sesle çalar. Tarayıcılar sesli oynatmayı
 * yalnız kullanıcı etkileşimiyle başlattığı için play() düğme tıklamasında çağrılır.
 */
const AMBIENT_VOLUME = 20;
const Ctx = createContext<{ on: boolean; toggle: () => void } | null>(null);

export function AmbientMusicProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const file = brand.ambientMusic.file;

  const toggle = () => {
    if (!file) return setOn((v) => !v);
    const el = audio.current;
    if (!el) return;
    if (on) {
      el.pause();
      setOn(false);
      return;
    }
    el.volume = AMBIENT_VOLUME / 100;
    el.play().then(
      () => setOn(true),
      () => setOn(false),
    );
  };

  return (
    <Ctx.Provider value={{ on, toggle }}>
      {children}
      {file ? (
        <audio ref={audio} src={file} loop preload="none" hidden aria-hidden="true" />
      ) : on ? (
        <MusicPanel onClose={() => setOn(false)} />
      ) : null}
    </Ctx.Provider>
  );
}

export function MusicToggle() {
  const { dict } = useI18n();
  const m = useContext(Ctx);
  if (!m) return null;
  return (
    <button
      type="button"
      onClick={m.toggle}
      aria-pressed={m.on}
      aria-label={m.on ? dict.music.off : dict.music.on}
      title={m.on ? dict.music.off : dict.music.on}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        m.on ? "border-accent bg-accent text-night" : "border-line bg-surface/70 text-cream hover:border-accent"
      }`}
    >
      <Music className={`h-5 w-5 ${m.on ? "motion-safe:animate-pulse" : ""}`} aria-hidden />
    </button>
  );
}

function MusicPanel({ onClose }: { onClose: () => void }) {
  const { dict } = useI18n();
  const { videoId, title, artist } = brand.ambientMusic;
  const frame = useRef<HTMLIFrameElement>(null);
  const src =
    `https://www.youtube-nocookie.com/embed/${videoId}` +
    `?autoplay=1&loop=1&playlist=${videoId}&rel=0&playsinline=1&modestbranding=1&enablejsapi=1`;
  // Oynatıcı hazır olana kadar komut yok sayılabilir; birkaç kez gönderilir.
  const lowerVolume = () => {
    for (const ms of [0, 400, 1200, 2500, 5000]) {
      setTimeout(() => {
        frame.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: "setVolume", args: [AMBIENT_VOLUME] }),
          "https://www.youtube-nocookie.com",
        );
      }, ms);
    }
  };
  return (
    <aside
      aria-label={dict.music.nowPlaying}
      className="fixed bottom-4 right-4 z-40 w-[232px] rounded-2xl border border-line bg-surface/95 p-3 shadow-2xl backdrop-blur"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted">{dict.music.nowPlaying}</p>
          <p className="truncate text-sm font-semibold text-cream">{title}</p>
          <p className="truncate text-xs text-muted">{artist}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={dict.music.off}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-cream hover:bg-night/60 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {/* Özel sayfalar no-referrer gönderir; YouTube gömülü oynatıcısı kimlik için Referer ister. */}
      <iframe
        ref={frame}
        onLoad={lowerVolume}
        src={src}
        title={`${title} — ${artist}`}
        width={208}
        height={208}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        className="block h-[208px] w-[208px] rounded-lg bg-night"
      />
      <p className="mt-2 text-[11px] leading-snug text-muted">{dict.music.note}</p>
    </aside>
  );
}
