"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Mic, Square, RotateCcw, Trash2, ImagePlus, Search, X, Upload } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { api, type ApiResult } from "@/lib/api-client";
import { apiHuman } from "@/lib/human";

/* ------------------------------------------------------------------ */
/* Medya taslağı ve yükleme                                             */
/* ------------------------------------------------------------------ */

export type MediaRefPayload = { uploadId: string; uploadToken: string };

/** Formdaki tek bir medya alanının durumu. Dosyalar sessionStorage'a yazılmaz. */
export type MediaDraft =
  | { state: "none" }
  | { state: "existing"; id: string }
  | { state: "new"; blob: Blob; url: string; ref?: MediaRefPayload };

export const NO_MEDIA: MediaDraft = { state: "none" };

type IntentResponse = {
  uploadId: string;
  uploadToken: string;
  upload: { url: string; method: "PUT"; headers: Record<string, string> };
};

/** Dosyayı özel staging alanına yükler; hatıra gönderiminde referans olarak kullanılır. */
export async function uploadMedia(slug: string, kind: "audio" | "photo", blob: Blob): Promise<ApiResult<MediaRefPayload>> {
  const intent = await apiHuman<IntentResponse>("POST", "/api/uploads", { slug, kind, size: blob.size, mime: blob.type || "application/octet-stream" });
  if (!intent.ok) return intent;
  const { url, headers } = intent.data.upload;
  // Yerel geliştirme deposu kendi uç noktamızdır; token yalnız oraya gönderilir.
  const local = url.startsWith("/");
  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: local ? { ...headers, "x-upload-token": intent.data.uploadToken } : headers,
      body: blob,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
      return { ok: false, code: body.error ?? "internal", fields: body.fields };
    }
  } catch {
    return { ok: false, code: "network" };
  }
  return { ok: true, data: { uploadId: intent.data.uploadId, uploadToken: intent.data.uploadToken } };
}

/** Gönderim gövdesindeki medya değeri: koru, kaldır ya da yeni yükleme referansı. */
export function mediaPayload(d: MediaDraft): "keep" | null | MediaRefPayload {
  if (d.state === "existing") return "keep";
  if (d.state === "new" && d.ref) return d.ref;
  return null;
}

export const mediaUrl = (slug: string, id: string) => `/api/media/${id}?slug=${encodeURIComponent(slug)}`;

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const smallBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-4 text-sm font-semibold text-cream transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";

/* ------------------------------------------------------------------ */
/* Şarkı: arama + bağlantı + isteğe bağlı ayrıntılar                    */
/* ------------------------------------------------------------------ */

type SongResult = { id: string; title: string; artist: string; url: string; thumbnail: string | null };

export function SongSearch({ onPick }: { onPick: (r: SongResult) => void }) {
  const { dict, locale } = useI18n();
  const id = useId();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<SongResult[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Ortak günlük kota sınırlı olduğundan arama her tuşta değil, Ara/Enter ile yapılır.
  const run = async (pageToken?: string) => {
    const query = q.trim();
    if ([...query].length < 2) {
      setMsg(dict.song.minChars);
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await api<{ results: SongResult[]; nextPageToken: string | null }>("POST", "/api/music/search", {
      q: query,
      locale,
      pageToken,
    });
    setBusy(false);
    if (!r.ok) {
      const reason = r.fields?.reason as keyof typeof dict.song.unavailable | undefined;
      setMsg(r.code === "search_unavailable" && reason && dict.song.unavailable[reason] ? dict.song.unavailable[reason] : (dict.api[r.code as keyof typeof dict.api] ?? dict.api.internal));
      if (!pageToken) setResults(null);
      return;
    }
    setResults((prev) => (pageToken && prev ? [...prev, ...r.data.results] : r.data.results));
    setNext(r.data.nextPageToken);
    if (!pageToken && !r.data.results.length) setMsg(dict.song.noResults);
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-q`} className="text-sm font-semibold text-cream">
        {dict.song.searchLabel}
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-q`}
          type="search"
          enterKeyHint="search"
          maxLength={80}
          value={q}
          placeholder={dict.song.searchPlaceholder}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void run();
            }
          }}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-night px-3 text-cream placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
        />
        <button type="button" onClick={() => void run()} disabled={busy} className={smallBtn}>
          <Search className="h-4 w-4" aria-hidden />
          <span>{busy ? dict.song.searching : dict.song.searchButton}</span>
        </button>
      </div>
      <p role="status" className={msg ? "text-sm text-muted" : "sr-only"}>
        {msg ?? ""}
      </p>
      {results?.length ? (
        <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto rounded-xl border border-line bg-night/60 p-1" aria-label={dict.song.searchLabel}>
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(r);
                  setResults(null);
                  setQ("");
                }}
                className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent"
              >
                {r.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element -- YouTube küçük görseli, optimize edilmez
                  <img src={r.thumbnail} alt="" width={64} height={48} referrerPolicy="no-referrer" loading="lazy" className="h-12 w-16 shrink-0 rounded object-cover" />
                ) : (
                  <span className="h-12 w-16 shrink-0 rounded bg-surface" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-cream">{r.title}</span>
                  <span className="block truncate text-xs text-muted">{r.artist}</span>
                </span>
                <span className="text-xs font-semibold text-accent">{dict.song.choose}</span>
              </button>
            </li>
          ))}
          {next ? (
            <li>
              <button type="button" disabled={busy} onClick={() => void run(next)} className="w-full p-2 text-sm text-accent underline underline-offset-4">
                {dict.song.more}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
      {results?.length ? <p className="text-xs text-muted">{dict.song.source}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ses kaydı                                                            */
/* ------------------------------------------------------------------ */

const MAX_RECORD_MS = 60_000;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm", "audio/aac"];

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
}

export function AudioField({
  slug,
  value,
  onChange,
  error,
}: {
  slug: string;
  value: MediaDraft;
  onChange: (d: MediaDraft) => void;
  error?: string | null;
}) {
  const { dict } = useI18n();
  const id = useId();
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timers = useRef<{ tick?: ReturnType<typeof setInterval>; stop?: ReturnType<typeof setTimeout> }>({});
  const startedAt = useRef(0);
  const urls = useRef<string[]>([]);

  const releaseMic = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    clearInterval(timers.current.tick);
    clearTimeout(timers.current.stop);
  };

  const stop = () => {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  };

  useEffect(() => {
    // Sekme kapanır/arka plana geçerse kaydı durdur; bileşen kapanınca mikrofonu ve blob URL'lerini bırak.
    const onHide = () => {
      if (rec.current?.state === "recording") {
        setMsg(dict.audio.interrupted);
        stop();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    const owned = urls.current;
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      if (rec.current?.state === "recording") rec.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      owned.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [dict.audio.interrupted]);

  const setBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    onChange({ state: "new", blob, url });
  };

  const start = async () => {
    setMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMsg(dict.audio.unsupported);
      return;
    }
    try {
      // İzin yalnız kullanıcı "Kaydı başlat"a bastığında istenir.
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setMsg(name === "NotAllowedError" || name === "SecurityError" ? dict.audio.permissionDenied : name === "NotFoundError" ? dict.audio.noMic : dict.audio.failed);
      return;
    }
    const mime = pickMime();
    let r: MediaRecorder;
    try {
      r = mime ? new MediaRecorder(stream.current, { mimeType: mime, audioBitsPerSecond: 64_000 }) : new MediaRecorder(stream.current);
    } catch {
      releaseMic();
      setMsg(dict.audio.unsupported);
      return;
    }
    const chunks: Blob[] = [];
    r.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    r.onstop = () => {
      releaseMic();
      setRecording(false);
      const type = (r.mimeType || mime || "audio/webm").split(";")[0];
      if (chunks.length) setBlob(new Blob(chunks, { type }));
    };
    r.onerror = () => {
      releaseMic();
      setRecording(false);
      setMsg(dict.audio.failed);
    };
    rec.current = r;
    r.start(250);
    startedAt.current = performance.now();
    setElapsed(0);
    setRecording(true);
    timers.current.tick = setInterval(() => setElapsed(performance.now() - startedAt.current), 250);
    timers.current.stop = setTimeout(stop, MAX_RECORD_MS);
  };

  const remaining = Math.max(0, MAX_RECORD_MS - elapsed);

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border border-line p-4" aria-describedby={`${id}-hint`}>
      <legend className="px-1 text-sm font-semibold text-cream">{dict.publicBox.audioLabel}</legend>
      <p id={`${id}-hint`} className="text-xs text-muted">
        {dict.audio.limit} {dict.audio.reminder}
      </p>

      {recording ? (
        <div className="flex items-center gap-3" role="status" aria-live="polite">
          <span className="h-3 w-3 animate-pulse rounded-full bg-error motion-reduce:animate-none" aria-hidden />
          <span className="font-mono text-cream tabular-nums">
            {dict.audio.recording} {fmtTime(elapsed)} / 1:00
          </span>
          <span className="sr-only">{Math.ceil(remaining / 1000)}</span>
          <button type="button" onClick={stop} className={smallBtn}>
            <Square className="h-4 w-4" aria-hidden /> {dict.audio.stop}
          </button>
        </div>
      ) : value.state === "none" ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void start()} className={smallBtn}>
            <Mic className="h-4 w-4" aria-hidden /> {dict.audio.record}
          </button>
          <label className={`${smallBtn} cursor-pointer`}>
            <Upload className="h-4 w-4" aria-hidden /> {dict.audio.uploadInstead}
            <input
              type="file"
              accept="audio/webm,audio/ogg,audio/mp4,audio/x-m4a,audio/mpeg,audio/aac,.m4a,.mp3,.ogg,.webm"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) setBlob(f);
              }}
            />
          </label>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted">{value.state === "existing" ? dict.audio.existing : dict.audio.preview}</p>
          <AudioPlayer src={value.state === "existing" ? mediaUrl(slug, value.id) : value.url} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void start()} className={smallBtn}>
              <RotateCcw className="h-4 w-4" aria-hidden /> {dict.audio.rerecord}
            </button>
            <button type="button" onClick={() => onChange(NO_MEDIA)} className={smallBtn}>
              <Trash2 className="h-4 w-4" aria-hidden /> {dict.audio.remove}
            </button>
          </div>
        </div>
      )}
      <p role="alert" className={msg || error ? "text-sm text-error" : "sr-only"}>
        {error ?? msg ?? ""}
      </p>
    </fieldset>
  );
}

/* ------------------------------------------------------------------ */
/* Fotoğraf                                                             */
/* ------------------------------------------------------------------ */

const CLIENT_MAX_EDGE = 2048;

/**
 * Tarayıcıda küçült ve JPEG'e çevir (yükleme boyutu + iOS HEIC → JPEG). Sunucu yine de
 * kendi doğrulamasını ve yeniden encode'unu yapar; bu adım yalnız kolaylık içindir.
 */
async function prepareImage(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, CLIENT_MAX_EDGE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c2d = canvas.getContext("2d");
    if (!c2d) throw new Error("no2d");
    c2d.fillStyle = "#fff";
    c2d.fillRect(0, 0, w, h);
    c2d.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
    if (blob) return blob;
  } catch {
    /* tarayıcı çözemedi: orijinali gönder, sunucu karar verir */
  }
  return file;
}

export function PhotoField({
  slug,
  value,
  onChange,
  error,
}: {
  slug: string;
  value: MediaDraft;
  onChange: (d: MediaDraft) => void;
  error?: string | null;
}) {
  const { dict } = useI18n();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const owned = urls.current;
    return () => owned.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const pick = async (file: File) => {
    setBusy(true);
    const blob = await prepareImage(file);
    setBusy(false);
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    onChange({ state: "new", blob, url });
  };

  const src = value.state === "existing" ? mediaUrl(slug, value.id) : value.state === "new" ? value.url : null;

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border border-line p-4" aria-describedby={`${id}-hint`}>
      <legend className="px-1 text-sm font-semibold text-cream">{dict.publicBox.photoLabel}</legend>
      <p id={`${id}-hint`} className="text-xs text-muted">
        {dict.photo.reminder}
      </p>
      {src ? (
        <div className="flex flex-col gap-2">
          {value.state === "existing" ? <p className="text-xs text-muted">{dict.photo.existing}</p> : null}
          {/* eslint-disable-next-line @next/next/no-img-element -- özel blob/yetkili medya, optimize edilmez */}
          <img src={src} alt={dict.photo.alt} className="max-h-72 w-auto self-start rounded-lg border-8 border-b-[28px] border-cream bg-cream object-contain shadow-lg" />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <label className={`${smallBtn} cursor-pointer`} aria-busy={busy}>
          <ImagePlus className="h-4 w-4" aria-hidden /> {busy ? dict.photo.processing : src ? dict.photo.replace : dict.photo.choose}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void pick(f);
            }}
          />
        </label>
        {src ? (
          <button type="button" onClick={() => onChange(NO_MEDIA)} className={smallBtn}>
            <Trash2 className="h-4 w-4" aria-hidden /> {dict.photo.remove}
          </button>
        ) : null}
      </div>
      <p role="alert" className={error ? "text-sm text-error" : "sr-only"}>
        {error ?? ""}
      </p>
    </fieldset>
  );
}

/* ------------------------------------------------------------------ */
/* Oynatıcılar                                                          */
/* ------------------------------------------------------------------ */

/**
 * Ses oynatıcı: erişilebilir native kontroller + yalnız GERÇEK oynatma sırasında
 * Web Audio analyser'dan çizilen dalga. Otomatik başlamaz; durunca çizim ve bağlam durur.
 */
export function AudioPlayer({ src }: { src: string }) {
  const { dict } = useI18n();
  const audio = useRef<HTMLAudioElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const graph = useRef<{ ctx: AudioContext; analyser: AnalyserNode } | null>(null);
  const raf = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      void graph.current?.ctx.close().catch(() => {});
      graph.current = null;
    };
  }, []);

  const draw = () => {
    const g = graph.current;
    const c = canvas.current;
    if (!g || !c) return;
    const data = new Uint8Array(g.analyser.frequencyBinCount);
    g.analyser.getByteFrequencyData(data);
    const c2d = c.getContext("2d");
    if (!c2d) return;
    const { width, height } = c;
    c2d.clearRect(0, 0, width, height);
    const bars = 32;
    const step = Math.floor(data.length / bars);
    const accent = getComputedStyle(c).color;
    c2d.fillStyle = accent;
    for (let i = 0; i < bars; i++) {
      const v = data[i * step] / 255;
      const bh = Math.max(2, v * height);
      c2d.fillRect(i * (width / bars) + 1, (height - bh) / 2, width / bars - 2, bh);
    }
    raf.current = requestAnimationFrame(draw);
  };

  const onPlay = () => {
    setPlaying(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !audio.current) return;
    try {
      if (!graph.current) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const source = ctx.createMediaElementSource(audio.current);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        graph.current = { ctx, analyser };
      }
      void graph.current.ctx.resume();
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(draw);
    } catch {
      /* dalga isteğe bağlıdır; native oynatıcı çalışmaya devam eder */
    }
  };
  const onStop = () => {
    setPlaying(false);
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
  };

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvas}
        width={320}
        height={48}
        aria-label={dict.player.waveform}
        role="img"
        className={`h-12 w-full max-w-80 text-accent ${playing ? "" : "opacity-30"}`}
      />
      {/* Kaynak aynı köken (yetkili medya uç noktası) veya blob; Web Audio için CORS gerekmez. */}
      <audio ref={audio} src={src} controls preload="metadata" onPlay={onPlay} onPause={onStop} onEnded={onStop} className="w-full max-w-80">
        <track kind="captions" />
      </audio>
    </div>
  );
}

/** Polaroid fotoğraf; tıklayınca büyür (native dialog, Esc ile kapanır). */
export function PolaroidPhoto({ src, width, height }: { src: string; width: number; height: number }) {
  const { dict } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-label={dict.player.enlarge}
        className="-rotate-2 self-start rounded-sm bg-cream p-2 pb-8 shadow-xl transition-transform hover:rotate-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- yetkili özel medya */}
        <img src={src} alt={dict.photo.alt} width={width} height={height} loading="lazy" className="max-h-64 w-auto object-contain" />
      </button>
      <dialog
        ref={dialog}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto max-h-[92vh] max-w-[92vw] rounded-lg bg-cream p-3 backdrop:bg-black/80"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- yetkili özel medya */}
        <img src={src} alt={dict.photo.alt} width={width} height={height} className="max-h-[80vh] w-auto object-contain" />
        <form method="dialog" className="mt-2 text-center">
          <button className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-night">
            <X className="h-4 w-4" aria-hidden /> {dict.player.close}
          </button>
        </form>
      </dialog>
    </>
  );
}
