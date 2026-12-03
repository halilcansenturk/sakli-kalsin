import "server-only";
import { Zip, ZipDeflate, ZipPassThrough } from "fflate";
import type { Locale } from "@/lib/i18n/config";
import { requireOwner } from "./boxes";
import { unlocked, type Ctx } from "./context";
import { AppError } from "./errors";

/**
 * Ücretsiz ZIP arşivi (Bölüm 8.2).
 * - Yalnız kutu sahibi, yalnız açılıştan sonra, aktif kutu. Silinmiş hatıralar dahil edilmez.
 * - İçerik: README.txt, memories.json, hatiralar.txt / memories.txt, songs.csv, audio/, photos/.
 *   E-posta, token, IP, ziyaretçi kimliği, hatıra kimliği yok. Telifli müzik dosyası yok (yalnız bağlantı).
 * - Akış halinde üretilir (çekme tabanlı): bellekte en fazla bir medya dosyası tutulur; geçici
 *   depolama kullanılmaz, bu yüzden silinmesi gereken ZIP kalıntısı da oluşmaz.
 * - Kutu başına aynı anda bir indirme, 10 dakikada en fazla 3.
 */

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 3;
const running = new Set<string>();
const recent = new Map<string, number[]>();

export function __resetExportLimits() {
  running.clear();
  recent.clear();
}

type Row = {
  sender_name: string | null;
  message: string | null;
  song_url: string | null;
  song_title: string | null;
  artist_name: string | null;
  song_note: string | null;
  audio_path: string | null;
  audio_mime: string | null;
  audio_duration_ms: number | null;
  photo_path: string | null;
  photo_mime: string | null;
  created_at: Date;
};

const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const TR_MAP: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };

/** Güvenli dosya adı parçası: yalnız [a-z0-9-]; yol ayırıcı, nokta veya kontrol karakteri yok. */
export function safeName(name: string | null, fallback: string): string {
  const s = (name ?? "")
    .replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => TR_MAP[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return s || fallback;
}

/** CSV hücresi: formül enjeksiyonuna karşı (=, +, -, @, tab, CR ile başlayan) önek, tırnak kaçışı. */
export function csvCell(v: string | null | undefined): string {
  let s = v ?? "";
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const T = {
  tr: {
    anon: "Anonim",
    from: "Gönderen",
    date: "Tarih",
    message: "Yazı",
    song: "Şarkı",
    note: "Not",
    audio: "Ses kaydı",
    photo: "Fotoğraf",
    textFile: "hatiralar.txt",
    readme: (name: string, n: number) =>
      [
        `Saklı Kalsın — ${name} için bırakılan hatıralar`,
        "",
        `Bu arşivde ${n} hatıra var.`,
        "",
        "hatiralar.txt  — tüm hatıralar okunabilir metin olarak",
        "memories.json  — aynı içerik, makinece okunabilir biçimde",
        "songs.csv      — şarkıların başlıkları ve resmi bağlantıları (müzik dosyası içermez)",
        "audio/         — ses kayıtları",
        "photos/        — fotoğraflar",
        "",
        "Bu dosyalar artık senin cihazında; sitedeki kutunu silsen de burada kalırlar.",
        "Başkalarının sesini, fotoğrafını ve yazısını paylaşmadan önce onlara sormayı unutma.",
      ].join("\r\n"),
  },
  en: {
    anon: "Anonymous",
    from: "From",
    date: "Date",
    message: "Letter",
    song: "Song",
    note: "Note",
    audio: "Voice recording",
    photo: "Photo",
    textFile: "memories.txt",
    readme: (name: string, n: number) =>
      [
        `Saklı Kalsın — memories left for ${name}`,
        "",
        `This archive contains ${n} memories.`,
        "",
        "memories.txt   — all memories as readable text",
        "memories.json  — the same content, machine-readable",
        "songs.csv      — song titles and official links (no music files)",
        "audio/         — voice recordings",
        "photos/        — photos",
        "",
        "These files now live on your device; they stay even if you delete your box on the site.",
        "Please ask people before sharing their voice, photos or words.",
      ].join("\r\n"),
  },
} as const;

export type ExportHandle = { stream: ReadableStream<Uint8Array>; filename: string };

/** Yetki ve limit kontrolünden sonra ZIP akışını döndürür. */
export async function openExport(ctx: Ctx, slug: string, sessionToken: string | undefined): Promise<ExportHandle> {
  const box = await requireOwner(ctx, slug, sessionToken);
  if (!unlocked(ctx)) throw new AppError("locked");
  if (box.status !== "active") throw new AppError("not_found");

  const now = ctx.now.getTime();
  const times = (recent.get(box.id) ?? []).filter((t) => now - t < WINDOW_MS);
  if (running.has(box.id) || times.length >= MAX_PER_WINDOW) throw new AppError("too_many_requests");
  times.push(now);
  recent.set(box.id, times);

  const rows = await ctx.db.query<Row>(
    `select m.sender_name, m.message, m.song_url, m.song_title, m.artist_name, m.song_note,
            a.storage_path as audio_path, a.mime_type as audio_mime, a.duration_ms as audio_duration_ms,
            p.storage_path as photo_path, p.mime_type as photo_mime, m.created_at
       from memories m
       left join media_assets a on a.id = m.audio_asset_id
       left join media_assets p on p.id = m.photo_asset_id
      where m.box_id = $1 and m.status = 'active'
      order by m.created_at, m.id`,
    [box.id],
  );
  const locale: Locale = box.locale === "en" ? "en" : "tr";
  running.add(box.id);
  return { stream: buildZip(ctx, box.display_name, locale, rows, () => running.delete(box.id)), filename: "sakli-kalsin-hatiralar.zip" };
}

function buildZip(ctx: Ctx, displayName: string, locale: Locale, rows: Row[], release: () => void): ReadableStream<Uint8Array> {
  const t = T[locale];
  const enc = new TextEncoder();
  const df = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: ctx.campaign.timeZone,
  });

  // Dosya planı: önce metinler, sonra medya (her pull'da bir dosya).
  type Item = { name: string; text?: string; path?: string };
  const items: Item[] = [];
  const json: unknown[] = [];
  const txt: string[] = [];
  const csv: string[] = [["#", t.from, "title", "artist", "url", t.note].map(csvCell).join(",")];
  const used = new Set<string>();
  const unique = (name: string) => {
    let n = name;
    for (let i = 2; used.has(n); i++) n = name.replace(/(\.[a-z0-9]+)$/, `-${i}$1`);
    used.add(n);
    return n;
  };

  rows.forEach((r, i) => {
    const no = String(i + 1).padStart(3, "0");
    const who = r.sender_name ?? t.anon;
    const base = `${no}-${safeName(r.sender_name, locale === "en" ? "anonymous" : "anonim")}`;
    const audioFile = r.audio_path ? unique(`audio/${base}.${EXT[r.audio_mime ?? ""] ?? "bin"}`) : null;
    const photoFile = r.photo_path ? unique(`photos/${base}.${EXT[r.photo_mime ?? ""] ?? "bin"}`) : null;
    const date = df.format(new Date(r.created_at));
    json.push({
      number: i + 1,
      from: r.sender_name,
      anonymous: !r.sender_name,
      date: new Date(r.created_at).toISOString(),
      message: r.message,
      song: r.song_url ? { title: r.song_title, artist: r.artist_name, url: r.song_url, note: r.song_note } : null,
      audio: audioFile ? { file: audioFile, durationSeconds: Math.round((r.audio_duration_ms ?? 0) / 1000) } : null,
      photo: photoFile ? { file: photoFile } : null,
    });
    const lines = [`#${i + 1} — ${t.from}: ${who}`, `${t.date}: ${date}`];
    if (r.message) lines.push("", r.message);
    if (r.song_url) {
      lines.push("", `${t.song}: ${[r.song_title, r.artist_name].filter(Boolean).join(" — ") || r.song_url}`, r.song_url);
      if (r.song_note) lines.push(`${t.note}: ${r.song_note}`);
      csv.push([String(i + 1), who, r.song_title, r.artist_name, r.song_url, r.song_note].map(csvCell).join(","));
    }
    if (audioFile) lines.push("", `${t.audio}: ${audioFile}`);
    if (photoFile) lines.push("", `${t.photo}: ${photoFile}`);
    txt.push(lines.join("\r\n"));
    if (audioFile) items.push({ name: audioFile, path: r.audio_path! });
    if (photoFile) items.push({ name: photoFile, path: r.photo_path! });
  });

  const texts: Item[] = [
    { name: "README.txt", text: t.readme(displayName, rows.length) },
    { name: t.textFile, text: txt.join("\r\n\r\n────────────\r\n\r\n") },
    { name: "memories.json", text: JSON.stringify({ box: displayName, exportedAt: ctx.now.toISOString(), memories: json }, null, 2) },
    { name: "songs.csv", text: "﻿" + csv.join("\r\n") },
  ];
  const queue = [...texts, ...items];

  let zip: Zip;
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  let done = false;
  const finish = () => {
    if (!done) {
      done = true;
      release();
    }
  };

  return new ReadableStream<Uint8Array>({
    start(c) {
      ctrl = c;
      zip = new Zip((err, chunk, final) => {
        if (err) {
          finish();
          ctrl.error(err);
          return;
        }
        ctrl.enqueue(chunk);
        if (final) {
          finish();
          ctrl.close();
        }
      });
    },
    async pull() {
      try {
        const item = queue.shift();
        if (!item) {
          zip.end();
          return;
        }
        if (item.text !== undefined) {
          const f = new ZipDeflate(item.name, { level: 6 });
          zip.add(f);
          f.push(enc.encode(item.text), true);
          return;
        }
        const data = await ctx.storage.get(item.path!);
        const f = new ZipPassThrough(item.name); // ses/fotoğraf zaten sıkıştırılmış
        zip.add(f);
        f.push(data ? new Uint8Array(data) : new Uint8Array(0), true);
      } catch (e) {
        finish();
        ctrl.error(e);
      }
    },
    cancel() {
      finish();
      zip?.terminate();
    },
  });
}
