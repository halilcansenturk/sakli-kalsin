"use client";

import { api, type ApiResult } from "./api-client";

/**
 * Tarayıcı tarafı bot doğrulaması (Cloudflare Turnstile). Bkz. lib/server/bot.ts.
 * - Site anahtarı yoksa (geliştirme) hiçbir şey yüklenmez; sunucu da doğrulamayı atlar.
 * - Gerekince Turnstile betiği ilk korunan istekte yüklenir (ana sayfada değil), görünmez
 *   modda çalışır; yalnız etkileşim gerekirse ekranın altında küçük bir kutu belirir.
 * - Başarılı doğrulama sunucudan 30 dk'lık HttpOnly geçiş çerezi alır; bu sürede tekrar sorulmaz.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY ?? "";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TIMEOUT_MS = 90_000;

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let passedUntil = 0;
let inflight: Promise<boolean> | null = null;
let scriptLoad: Promise<Turnstile> | null = null;

function loadScript(): Promise<Turnstile> {
  scriptLoad ??= new Promise<Turnstile>((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    s.onerror = () => {
      scriptLoad = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return scriptLoad;
}

function container(): HTMLElement {
  let el = document.getElementById("sk-human-check");
  if (!el) {
    el = document.createElement("div");
    el.id = "sk-human-check";
    el.className = "fixed inset-x-0 bottom-4 z-50 flex justify-center";
    document.body.appendChild(el);
  }
  return el;
}

async function challenge(): Promise<boolean> {
  let ts: Turnstile;
  try {
    ts = await loadScript();
  } catch {
    return false;
  }
  const token = await new Promise<string | null>((resolve) => {
    const holder = document.createElement("div");
    container().appendChild(holder);
    let id = "";
    const done = (v: string | null) => {
      clearTimeout(timer);
      try {
        ts.remove(id);
      } catch {
        /* zaten kaldırıldı */
      }
      holder.remove();
      resolve(v);
    };
    const timer = setTimeout(() => done(null), TIMEOUT_MS);
    id = ts.render(holder, {
      sitekey: SITE_KEY,
      action: "human",
      appearance: "interaction-only",
      language: document.documentElement.lang === "en" ? "en" : "tr",
      callback: (t: string) => done(t),
      "error-callback": () => done(null),
      "expired-callback": () => done(null),
      "timeout-callback": () => done(null),
    });
  });
  if (!token) return false;
  const r = await api<{ expiresAt?: string }>("POST", "/api/human", { token });
  if (!r.ok) return false;
  passedUntil = r.data.expiresAt ? Date.parse(r.data.expiresAt) : Date.now() + 25 * 60_000;
  return true;
}

/** Geçerli bir geçiş yoksa doğrulama yapar. Eşzamanlı çağrılar tek doğrulamayı bekler. */
export async function ensureHuman(force = false): Promise<boolean> {
  if (!SITE_KEY) return true;
  if (!force && passedUntil - Date.now() > 60_000) return true;
  inflight ??= challenge().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Korunan uçlara istek: önce doğrulama; sunucu geçişi reddederse bir kez yeniden doğrular. */
export async function apiHuman<T>(
  method: "POST" | "PATCH",
  url: string,
  body?: unknown,
  idemKey?: string,
): Promise<ApiResult<T>> {
  if (!(await ensureHuman())) return { ok: false, code: "human_required" };
  const r = await api<T>(method, url, body, idemKey);
  if (r.ok || r.code !== "human_required") return r;
  passedUntil = 0;
  if (!(await ensureHuman(true))) return r;
  return api<T>(method, url, body, idemKey);
}
