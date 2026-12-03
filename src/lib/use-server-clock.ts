"use client";

import { useEffect, useRef, useState } from "react";

export type ServerClock = {
  /** Sunucu saati - cihaz saati (ms). Cihaz saatini değiştirmek geri sayımı etkilemez. */
  offsetMs: number;
  status: "loading" | "synced" | "unavailable";
  unlockAt: string | null;
  submissionsCloseAt: string | null;
};

let cached: Promise<ServerClock> | null = null;

async function fetchClock(): Promise<ServerClock> {
  const started = Date.now();
  const res = await fetch("/api/time", { cache: "no-store" });
  if (!res.ok) throw new Error("time_unavailable");
  const data = (await res.json()) as {
    now: string;
    campaign: { unlockAt: string; submissionsCloseAt: string };
  };
  const ended = Date.now();
  const serverNow = Date.parse(data.now) + (ended - started) / 2;
  return {
    offsetMs: serverNow - ended,
    status: "synced",
    unlockAt: data.campaign.unlockAt,
    submissionsCloseAt: data.campaign.submissionsCloseAt,
  };
}

export function syncServerClock(force = false): Promise<ServerClock> {
  if (!cached || force) {
    cached = fetchClock().catch(() => {
      cached = null;
      return { offsetMs: 0, status: "unavailable", unlockAt: null, submissionsCloseAt: null };
    });
  }
  return cached;
}

export function useServerClock(): ServerClock {
  const [clock, setClock] = useState<ServerClock>({
    offsetMs: 0,
    status: "loading",
    unlockAt: null,
    submissionsCloseAt: null,
  });
  useEffect(() => {
    let alive = true;
    syncServerClock().then((c) => alive && setClock(c));
    return () => {
      alive = false;
    };
  }, []);
  return clock;
}

/**
 * Sunucu saatine göre "şimdi" (ms). İlk render'da null döner (hydration farkı olmaz),
 * sonra her `intervalMs`'de güncellenir. `onTick` her tikte güncel değeri alır.
 */
export function useServerNow(intervalMs = 1000, onTick?: (now: number, clock: ServerClock) => void): {
  now: number | null;
  clock: ServerClock;
} {
  const clock = useServerClock();
  const [now, setNow] = useState<number | null>(null);
  const tickRef = useRef(onTick);
  useEffect(() => {
    tickRef.current = onTick;
  });
  useEffect(() => {
    const tick = () => {
      const n = Date.now() + clock.offsetMs;
      setNow(n);
      tickRef.current?.(n, clock);
    };
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [clock, intervalMs]);
  return { now, clock };
}
