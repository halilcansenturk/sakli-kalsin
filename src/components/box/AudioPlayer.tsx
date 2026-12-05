"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

/**
 * Sade ses oynatıcı: sarı oynat/duraklat düğmesi, kaydın GERÇEK ses dalgasından çizilen çubuklar
 * (çalınan kısım sarı) ve "0:28 / 0:59" süre.
 * - Dalga, dosya OfflineAudioContext ile çözülerek hesaplanır (canlı AudioContext sayısı sınırına
 *   takılmaz). Çözülemezse (eski tarayıcı, desteklenmeyen biçim) düz ilerleme çubuğu gösterilir;
 *   uydurma dalga çizilmez.
 * - Konum, çubukların üzerindeki görünmez <input type="range"> ile değişir: dokun/sürükle, klavyede
 *   oklar (1 sn), Home/End. Ekran okuyucu "0:28 / 0:59" okur.
 * - Bir kayıt başlayınca sayfadaki diğer oynatıcılar duraklar.
 * - Tarayıcıların MediaRecorder WebM kayıtlarında süre "Infinity" gelebilir: o zaman sunucudaki süre
 *   (durationMs) ya da çözülen dalganın süresi kullanılır.
 */
const BARS = 36;
const PLAY_EVENT = "sk-audio-play";

function clock(s: number): string {
  const t = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

async function decodePeaks(src: string, signal: AbortSignal): Promise<{ peaks: number[]; duration: number } | null> {
  const OAC =
    typeof window !== "undefined"
      ? (window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext)
      : undefined;
  if (!OAC) return null;
  const res = await fetch(src, { signal, credentials: "same-origin" });
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  const ctx = new OAC(1, 1, 44100);
  const audio = await ctx.decodeAudioData(buf);
  const data = audio.getChannelData(0);
  const size = Math.floor(data.length / BARS) || 1;
  const raw: number[] = [];
  for (let b = 0; b < BARS; b++) {
    let sum = 0;
    const start = b * size;
    for (let i = start; i < start + size && i < data.length; i++) sum += data[i] * data[i];
    raw.push(Math.sqrt(sum / size));
  }
  const max = Math.max(...raw, 1e-6);
  return { peaks: raw.map((v) => Math.max(0.12, v / max)), duration: audio.duration };
}

export function AudioPlayer({ src, durationMs }: { src: string; durationMs?: number }) {
  const { dict } = useI18n();
  const audio = useRef<HTMLAudioElement>(null);
  const raf = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [wave, setWave] = useState<{ src: string; peaks: number[]; duration: number } | null>(null);

  // Dalga: kaynak değişince yeniden hesaplanır; sonuç kaynağa bağlı tutulur (eski kaynağın dalgası gösterilmez).
  useEffect(() => {
    const ctrl = new AbortController();
    decodePeaks(src, ctrl.signal)
      .then((r) => {
        if (r && !ctrl.signal.aborted) setWave({ src, ...r });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [src]);

  // Başka bir oynatıcı başlarsa bu duraklar.
  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== audio.current) audio.current?.pause();
    };
    window.addEventListener(PLAY_EVENT, onOther);
    return () => {
      window.removeEventListener(PLAY_EVENT, onOther);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, []);

  const peaks = wave?.src === src ? wave.peaks : null;
  const duration =
    mediaDuration > 0 ? mediaDuration : durationMs && durationMs > 0 ? durationMs / 1000 : wave?.src === src ? wave.duration : 0;
  const progress = duration > 0 ? Math.min(1, time / duration) : 0;

  const tick = () => {
    const a = audio.current;
    if (!a) return;
    setTime(a.currentTime);
    raf.current = requestAnimationFrame(tick);
  };
  const onPlay = () => {
    setPlaying(true);
    window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: audio.current }));
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  };
  const onStop = () => {
    setPlaying(false);
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (audio.current) setTime(audio.current.currentTime);
  };
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => {});
    else a.pause();
  };
  const seek = (s: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = s;
    setTime(s);
  };
  const readDuration = () => {
    const d = audio.current?.duration;
    if (d && Number.isFinite(d)) setMediaDuration(d);
  };

  const label = `${clock(time)} / ${clock(duration)}`;

  return (
    <div className="flex w-full min-w-0 max-w-96 items-center gap-3">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? dict.player.pause : dict.player.play}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-night shadow-md transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95"
      >
        {playing ? <Pause className="h-5 w-5" fill="currentColor" aria-hidden /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden />}
      </button>

      <div className="relative h-10 min-w-0 flex-1 rounded-md has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent">
        {peaks ? (
          <div className="flex h-full items-center gap-[2px]" aria-hidden="true">
            {peaks.map((p, i) => (
              <span
                key={i}
                className={`min-w-0 flex-1 rounded-full transition-colors ${(i + 0.5) / BARS <= progress ? "bg-accent" : "bg-cream/25"}`}
                style={{ height: `${Math.round(p * 100)}%` }}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center" aria-hidden="true">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream/20">
              <div className="h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        )}
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={1}
          value={Math.min(time, duration || 0)}
          disabled={!duration}
          onChange={(e) => seek(Number(e.currentTarget.value))}
          aria-label={dict.player.seek}
          aria-valuetext={label}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>

      <span className="shrink-0 text-xs text-muted tabular-nums">{label}</span>

      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={onPlay}
        onPause={onStop}
        onEnded={onStop}
        onLoadedMetadata={readDuration}
        onDurationChange={readDuration}
        className="hidden"
      >
        <track kind="captions" />
      </audio>
    </div>
  );
}

