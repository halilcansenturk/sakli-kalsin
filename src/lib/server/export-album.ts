import "server-only";
import type { Locale } from "@/lib/i18n/config";

/**
 * ZIP içindeki "Hatıra Albümü.html": internetsiz açılan, tüm hatıraları sitedeki gibi gösteren tek sayfa.
 * - Dış kaynak yok (yazı tipi, betik, görsel servisi); medya ZIP'teki göreli dosyalardan gelir.
 * - Tüm kullanıcı metni HTML'e kaçışlanır; bağlantılar yalnız http(s). Betik çalıştırılamaz (CSP).
 */
export type AlbumEntry = {
  from: string;
  date: string;
  message: string | null;
  song: { title: string | null; artist: string | null; url: string; note: string | null } | null;
  /** ZIP köküne ("Saklı Kalsın/") göre dosya yolu. */
  audio: { file: string; duration: string } | null;
  photo: { file: string } | null;
};

const L = {
  tr: {
    file: "Hatıra Albümü.html",
    title: (name: string) => `${name} için bırakılan hatıralar`,
    meta: (n: number, opened: string) => `${opened} tarihinde açıldı · ${n} hatıra`,
    letter: "Mektup",
    song: "Şarkı",
    listen: "Dinle",
    note: "Not",
    voice: "Ses kaydı",
    photo: "Fotoğraf",
    footer: "Bu sayfa ve dosyalar artık senin cihazında. Başkalarının sesini, fotoğrafını ve yazısını paylaşmadan önce onlara sormayı unutma.",
    noAudio: "Tarayıcın bu ses dosyasını oynatamıyor; klasördeki dosyayı açabilirsin.",
  },
  en: {
    file: "Memory Album.html",
    title: (name: string) => `Memories left for ${name}`,
    meta: (n: number, opened: string) => `Opened on ${opened} · ${n} memories`,
    letter: "Letter",
    song: "Song",
    listen: "Listen",
    note: "Note",
    voice: "Voice recording",
    photo: "Photo",
    footer: "This page and its files now live on your device. Please ask people before sharing their voice, photos or words.",
    noAudio: "Your browser can't play this recording; open the file in the folder instead.",
  },
} as const;

export function albumFileName(locale: Locale): string {
  return L[locale].file;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Göreli dosya yolu → href: her parça ayrı kodlanır (boşluk, Türkçe karakter, # ve ? güvenli). */
export function fileHref(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** "Spotify'da dinle" / "Listen on YouTube"; bilinmeyen platformda yalnız "Dinle". */
function listenLabel(locale: Locale, href: string): string {
  const host = new URL(href).hostname.replace(/^www\.|^m\.|^music\./, "");
  const platform = host.endsWith("spotify.com") ? "Spotify" : host === "youtu.be" || host.endsWith("youtube.com") ? "YouTube" : null;
  if (!platform) return L[locale].listen;
  return locale === "en" ? `Listen on ${platform}` : `${platform}'da dinle`;
}

function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function renderAlbum(opts: { locale: Locale; boxName: string; openedOn: string; entries: AlbumEntry[] }): string {
  const t = L[opts.locale];
  const e = escapeHtml;
  const cards = opts.entries
    .map((m, i) => {
      const parts: string[] = [];
      if (m.photo) {
        // Polaroidler sırayla hafif sağa/sola eğik.
        const tilt = i % 2 ? "1.2deg" : "-1.2deg";
        parts.push(
          `<figure class="polaroid" style="--tilt:${tilt}"><img src="${e(fileHref(m.photo.file))}" alt="${e(`${t.photo} · ${m.from}`)}" loading="lazy"></figure>`,
        );
      }
      if (m.message) parts.push(`<div class="letter"><span class="label">${t.letter}</span><p>${e(m.message)}</p></div>`);
      if (m.song) {
        const href = safeUrl(m.song.url);
        const label = [m.song.title, m.song.artist].filter(Boolean).join(" · ");
        parts.push(
          `<div class="song"><span class="disc" aria-hidden="true"></span><div><span class="label">${t.song}</span>` +
            (label ? `<strong>${e(label)}</strong>` : "") +
            (href ? `<a href="${e(href)}" target="_blank" rel="noopener noreferrer">${e(listenLabel(opts.locale, href))} ↗</a>` : "") +
            (m.song.note ? `<p class="note">${t.note}: ${e(m.song.note)}</p>` : "") +
            `</div></div>`,
        );
      }
      if (m.audio) {
        parts.push(
          `<div class="voice"><span class="label">${t.voice} · ${e(m.audio.duration)}</span>` +
            `<audio controls preload="metadata" src="${e(fileHref(m.audio.file))}">${t.noAudio}</audio></div>`,
        );
      }
      return `<article class="card"><header><h2>${e(m.from)}</h2><time>${e(m.date)}</time></header>${parts.join("")}</article>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="${opts.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${e(t.title(opts.boxName))} · Saklı Kalsın</title>
<style>
  :root { --night:#121c24; --surface:#1d2b35; --line:#43515a; --cream:#fff5e6; --muted:#c2ccd0; --accent:#feda75; --paper:#fbf3e4; --ink:#2b2420; }
  * { box-sizing: border-box; }
  body { margin:0; background: radial-gradient(circle at 50% 0%, #2a3d4a 0%, var(--night) 60%) fixed; color:var(--cream);
         font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 720px; margin: 0 auto; padding: 48px 20px 64px; }
  .brand { font-weight:600; letter-spacing:-.01em; font-size:20px; }
  .brand span { color: var(--accent); }
  h1 { font-family: Georgia, "Times New Roman", serif; font-weight: 600; font-size: clamp(30px, 6vw, 44px); line-height:1.15; margin: 28px 0 8px; }
  .meta { color: var(--muted); margin: 0 0 36px; }
  .card { background: rgb(29 43 53 / .85); border: 1px solid var(--line); border-radius: 22px; padding: 22px; margin: 0 0 22px; display:flex; flex-direction:column; gap:16px; }
  .card header { display:flex; justify-content:space-between; align-items:baseline; gap:12px; flex-wrap:wrap; }
  .card h2 { font-family: Georgia, serif; font-size: 22px; margin:0; }
  time { color: var(--muted); font-size: 14px; }
  .label { display:block; font-size: 12px; letter-spacing:.08em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
  .letter { background: var(--paper); color: var(--ink); border-radius: 14px; padding: 18px 20px; box-shadow: 0 10px 24px rgb(0 0 0 / .25); }
  .letter .label { color: #8a7a68; }
  .letter p { margin:0; white-space: pre-wrap; font-family: Georgia, serif; font-size: 17px; overflow-wrap:anywhere; }
  .polaroid { margin: 0 auto; background:#fff; padding: 12px 12px 40px; border-radius: 4px; transform: rotate(var(--tilt)); box-shadow: 0 14px 30px rgb(0 0 0 / .35); max-width: 420px; }
  .polaroid img { display:block; width:100%; height:auto; border-radius: 2px; }
  .song { display:flex; gap:14px; align-items:center; background: var(--night); border:1px solid var(--line); border-radius: 16px; padding: 14px 16px; }
  .song strong { display:block; overflow-wrap:anywhere; }
  .song a { color: var(--accent); font-weight: 600; text-decoration: none; }
  .song a:hover { text-decoration: underline; }
  .note { margin: 6px 0 0; color: var(--muted); white-space: pre-wrap; overflow-wrap:anywhere; }
  .disc { flex: none; width: 46px; height: 46px; border-radius: 50%; background: radial-gradient(circle, var(--accent) 0 18%, #111 19% 30%, #2a2a2a 31% 33%, #111 34% 100%); }
  .voice audio { width: 100%; }
  footer { color: var(--muted); font-size: 14px; text-align:center; margin-top: 40px; }
  @media print {
    body { background: #fff; color: #000; }
    .card { background: #fff; border-color: #ccc; break-inside: avoid; }
    .meta, time, .label, footer, .note { color: #555; }
    .song { background: #fff; }
    .voice { display:none; }
  }
</style>
</head>
<body>
<main>
<div class="brand">saklı kalsın<span>.</span></div>
<h1>${e(t.title(opts.boxName))}</h1>
<p class="meta">${e(t.meta(opts.entries.length, opts.openedOn))}</p>
${cards}
<footer>${t.footer}</footer>
</main>
</body>
</html>
`;
}
