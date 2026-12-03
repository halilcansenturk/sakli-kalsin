"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n/config";

type Stats = { boxCount: number; songCount: number; audioDurationMs: number; updatedAt: string };
type State = { status: "loading" } | { status: "ok"; stats: Stats } | { status: "error"; last: Stats | null };

const BASE_INTERVAL = 45_000;
const MAX_INTERVAL = 5 * 60_000;

/**
 * Gerçek toplulaştırılmış sayaçlar (/api/stats). Görünmeyen sekmede durur, hatada
 * üstel bekleme uygular. Veri yoksa sayı uydurmaz; son doğrulanmış değeri gösterir.
 */
export function LiveStats() {
  const { dict, locale } = useI18n();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let timer: number | undefined;
    let delay = BASE_INTERVAL;
    let last: Stats | null = null;
    let cancelled = false;

    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/stats", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const stats = (await res.json()) as Stats;
        last = stats;
        delay = BASE_INTERVAL;
        if (!cancelled) setState({ status: "ok", stats });
      } catch {
        delay = Math.min(delay * 2, MAX_INTERVAL);
        if (!cancelled) setState({ status: "error", last });
      }
    };
    const schedule = () => {
      timer = window.setTimeout(async () => {
        await load();
        if (!cancelled) schedule();
      }, delay);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        window.clearTimeout(timer);
        load().then(() => !cancelled && schedule());
      } else {
        window.clearTimeout(timer);
      }
    };
    load().then(() => !cancelled && schedule());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const nf = new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 1 });
  const stats = state.status === "ok" ? state.stats : state.status === "error" ? state.last : null;

  if (state.status === "loading") {
    return (
      <div className="grid grid-cols-3 gap-2" aria-busy="true" aria-label={dict.common.loading}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface" />
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <p role="status" className="rounded-2xl border border-line bg-surface/60 px-4 py-3 text-center text-sm text-muted">
        {dict.stats.unavailable}
      </p>
    );
  }

  const items = [
    { value: nf.format(stats.boxCount), label: dict.stats.boxes },
    { value: nf.format(stats.songCount), label: dict.stats.songs },
    { value: nf.format(stats.audioDurationMs / 60000), label: dict.stats.audioMinutes },
  ];
  const time = new Intl.DateTimeFormat(intlLocale[locale], { timeStyle: "short" }).format(new Date(stats.updatedAt));

  return (
    <div>
      <dl className="grid grid-cols-3 gap-2">
        {items.map((it) => (
          <div key={it.label} className="rounded-2xl border border-line bg-surface p-3 text-center">
            <dd className="font-display text-2xl text-accent tabular-nums">{it.value}</dd>
            <dt className="mt-1 text-xs text-muted">{it.label}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-center text-xs text-muted">
        {format(dict.stats.updatedAt, { time })}
        {state.status === "error" ? ` · ${dict.stats.unavailable}` : ""}
      </p>
    </div>
  );
}
