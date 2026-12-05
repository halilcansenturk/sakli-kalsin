import "server-only";
import { Zip, ZipDeflate, ZipPassThrough } from "fflate";
import type { Locale } from "@/lib/i18n/config";
import { requireOwner } from "./boxes";
import { albumFileName, renderAlbum, type AlbumEntry } from "./export-album";
import { memoryBookDownloadName, memoryBookFileName, renderMemoryBook, type BookEntry } from "./memory-book";
import { unlocked, type Ctx } from "./context";
import { AppError } from "./errors";
import { LIMITS, rateLimit } from "./rate-limit";

/**
 * Ücretsiz ZIP arşivi (Bölüm 8.2).
 * - Yalnız kutu sahibi, yalnız açılıştan sonra, aktif kutu. Silinmiş hatıralar dahil edilmez.
 * - Düzen (5 Aralık 2026 ürün sahibi kararı): "Saklı Kalsın/" kökünde Beni Oku.txt, memories.json ve
 *   her gönderen için bir klasör. Klasörde Hatıra.txt (tarih, mektup, şarkı adı/sanatçı/bağlantı/not),
 *   Ses kaydı.<uzantı>, Fotoğraf.<uzantı>; aynı kişiden birden fazla hatıra "Hatıra 2.txt" diye sürer.
 *   İsimsizler "Anonim" klasöründe. Kökteki "Hatıra Albümü.html" hepsini internetsiz tek sayfada gösterir. Şarkılar yalnız metinde bağlantı olarak (telifli dosya yok).
 *   E-posta, token, IP, ziyaretçi kimliği, hatıra kimliği yok.
 * - Akış halinde üretilir (çekme tabanlı): bellekte en fazla bir medya dosyası tutulur; geçici
 *   depolama kullanılmaz, bu yüzden silinmesi gereken ZIP kalıntısı da oluşmaz.
 * - Kutu başına aynı anda bir indirme, 10 dakikada en fazla 3.
 */

// Eşzamanlılık süreç içidir (akış bu süreçte yaşar); pencere sınırı kalıcı ve ortaktır.
const running = new Set<string>();

export function __resetExportLimits() {
  running.clear();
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

/**
 * Klasör/dosya adı parçası (kullanıcı girdisi): Türkçe karakterler korunur, yol ayırıcı, Windows'un
 * yasakladığı karakterler (<>:"/\\|?*), kontrol ve yön karakterleri atılır; baştaki nokta ve sondaki
 * nokta/boşluk silinir; Windows'un ayrılmış adları (CON, NUL, COM1…) önekle zararsızlaştırılır.
 */
export function folderName(name: string | null, fallback: string): string {
  let s = (name ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[<>:"/\\|?*]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+/, "")
    .replace(/[. ]+$/, "");
  s = [...s].slice(0, 40).join("").trim();
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = `_${s}`;
  return s || fallback;
}

const T = {
  tr: {
    root: "Saklı Kalsın",
    anon: "Anonim",
    readmeFile: "Beni Oku.txt",
    memory: "Hatıra",
    audio: "Ses kaydı",
    photo: "Fotoğraf",
    from: "Gönderen",
    letter: "Mektup",
    song: "Şarkı",
    note: "Not",
    attached: "Bu hatırayla birlikte",
    memoryHeading: "Saklı Kalsın · Hatıra",
    voiceHintZip: "Ses kaydı bu arşivde, gönderenin klasöründe. Hatıra Albümü'nden de dinleyebilirsin.",
    voiceHintStandalone: "PDF ses çalamaz. Dinlemek için kutunu sitede aç ya da tüm hatıralarını ZIP olarak indir.",
    readme: (name: string, memories: number, people: number) =>
      [
        "Saklı Kalsın",
        `${name} için bırakılan hatıralar`,
        "",
        `Bu arşivde ${people} klasörde ${memories} hatıra var.`,
        "",
        "Hatıra Albümü.html dosyasını çift tıkla: tüm hatıralar internetsiz, tek sayfada açılır.",
        "",
        "Her kişinin hatıraları kendi klasöründe. Yazılar ve şarkılar Hatıra.txt dosyasında,",
        "ses kayıtları ve fotoğraflar hemen yanında. İsim bırakmayanlar Anonim klasöründe.",
        "Şarkılar yalnız bağlantı olarak yer alır; müzik dosyası yoktur.",
        "memories.json aynı içeriği bilgisayarların okuyabileceği biçimde tutar.",
        "",
        "Bu dosyalar artık senin cihazında; sitedeki kutun silinse de burada kalırlar.",
        "Başkalarının sesini, fotoğrafını ve yazısını paylaşmadan önce onlara sormayı unutma.",
      ].join("\r\n"),
  },
  en: {
    root: "Saklı Kalsın",
    anon: "Anonymous",
    readmeFile: "Read Me.txt",
    memory: "Memory",
    audio: "Voice recording",
    photo: "Photo",
    from: "From",
    letter: "Letter",
    song: "Song",
    note: "Note",
    attached: "Comes with",
    memoryHeading: "Saklı Kalsın · Memory",
    voiceHintZip: "The recording is in this archive, in the sender's folder. You can also play it from the Memory Album.",
    voiceHintStandalone: "PDFs can't play sound. To listen, open your box on the site or download all memories as a ZIP.",
    readme: (name: string, memories: number, people: number) =>
      [
        "Saklı Kalsın",
        `Memories left for ${name}`,
        "",
        `This archive holds ${memories} memories in ${people} folders.`,
        "",
        "Double-click Memory Album.html: every memory opens on one page, no internet needed.",
        "",
        "Each person's memories are in their own folder. Letters and songs are in Memory.txt,",
        "with voice recordings and photos right next to it. Unnamed memories are in Anonymous.",
        "Songs are included as links only; there are no music files.",
        "memories.json holds the same content in a machine-readable form.",
        "",
        "These files now live on your device; they stay even if your box on the site is deleted.",
        "Please ask people before sharing their voice, photos or words.",
      ].join("\r\n"),
  },
} as const;

/** "0:42" biçiminde süre. */
function duration(ms: number | null): string {
  const s = Math.round((ms ?? 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export type ExportHandle = { stream: ReadableStream<Uint8Array>; filename: string };

/** Yetki ve limit kontrolünden sonra ZIP akışını döndürür. */
export async function openExport(ctx: Ctx, slug: string, sessionToken: string | undefined): Promise<ExportHandle> {
  const box = await openedOwnBox(ctx, slug, sessionToken);
  if (running.has(box.id)) throw new AppError("too_many_requests");
  await rateLimit(ctx, LIMITS.exportBox, box.id);

  const rows = await loadRows(ctx, box.id);
  const locale: Locale = box.locale === "en" ? "en" : "tr";
  running.add(box.id);
  return { stream: buildZip(ctx, box.display_name, locale, rows, () => running.delete(box.id)), filename: "sakli-kalsin-hatiralar.zip" };
}

/** Yalnız kutu sahibi, yalnız açılıştan sonra, yalnız aktif kutu. */
async function openedOwnBox(ctx: Ctx, slug: string, sessionToken: string | undefined) {
  const box = await requireOwner(ctx, slug, sessionToken);
  if (!unlocked(ctx)) throw new AppError("locked");
  if (box.status !== "active") throw new AppError("not_found");
  return box;
}

async function loadRows(ctx: Ctx, boxId: string): Promise<Row[]> {
  return ctx.db.query<Row>(
    `select m.sender_name, m.message, m.song_url, m.song_title, m.artist_name, m.song_note,
            a.storage_path as audio_path, a.mime_type as audio_mime, a.duration_ms as audio_duration_ms,
            p.storage_path as photo_path, p.mime_type as photo_mime, m.created_at
       from memories m
       left join media_assets a on a.id = m.audio_asset_id
       left join media_assets p on p.id = m.photo_asset_id
      where m.box_id = $1 and m.status = 'active'
      order by m.created_at, m.id`,
    [boxId],
  );
}

const dateFormat = (ctx: Ctx, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: ctx.campaign.timeZone });
const openedOnText = (ctx: Ctx, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", { dateStyle: "long", timeZone: ctx.campaign.timeZone }).format(new Date(ctx.campaign.unlockAt));

function bookEntries(ctx: Ctx, locale: Locale, rows: Row[]): BookEntry[] {
  const df = dateFormat(ctx, locale);
  return rows.map((r) => ({
    from: r.sender_name ?? T[locale].anon,
    date: df.format(new Date(r.created_at)),
    message: r.message,
    song: r.song_url ? { title: r.song_title, artist: r.artist_name, url: r.song_url, note: r.song_note } : null,
    audioDuration: r.audio_path ? duration(r.audio_duration_ms) : null,
    photo: r.photo_path ? () => ctx.storage.get(r.photo_path!) : null,
  }));
}

export type MemoryBookFile = { bytes: Uint8Array; filename: string };

/**
 * Anı Defteri (PDF) tek başına: telefonda tek dokunuşla açılır. ZIP ile aynı yetki kuralları;
 * PDF bellekte üretilir (kutu başına en çok 20 fotoğraf, küçültülmüş), bu yüzden ayrı ve sıkı bir sınır.
 */
export async function openMemoryBook(ctx: Ctx, slug: string, sessionToken: string | undefined): Promise<MemoryBookFile> {
  const box = await openedOwnBox(ctx, slug, sessionToken);
  await rateLimit(ctx, LIMITS.memoryBook, box.id);
  const locale: Locale = box.locale === "en" ? "en" : "tr";
  const rows = await loadRows(ctx, box.id);
  const bytes = await renderMemoryBook({
    locale,
    boxName: box.display_name,
    openedOn: openedOnText(ctx, locale),
    voiceHint: T[locale].voiceHintStandalone,
    entries: bookEntries(ctx, locale, rows),
  });
  return { bytes, filename: memoryBookDownloadName(locale) };
}

function buildZip(ctx: Ctx, displayName: string, locale: Locale, rows: Row[], release: () => void): ReadableStream<Uint8Array> {
  const t = T[locale];
  const enc = new TextEncoder();
  const df = dateFormat(ctx, locale);

  // Kişi klasörleri: aynı isim (büyük/küçük harf farkı gözetmeden) tek klasörde toplanır.
  const folderOf = rows.map((r) => folderName(r.sender_name, t.anon));
  const key = (f: string) => f.toLocaleLowerCase(locale);
  const canonical = new Map<string, string>();
  const perFolder = new Map<string, number>();
  for (const f of folderOf) {
    if (!canonical.has(key(f))) canonical.set(key(f), f);
    perFolder.set(key(f), (perFolder.get(key(f)) ?? 0) + 1);
  }
  const seen = new Map<string, number>();

  // Dosya planı: önce metinler, sonra medya (her pull'da bir dosya).
  type Item = { name: string; text?: string; path?: string; make?: () => Promise<Uint8Array>; mtime: Date };
  const texts: Item[] = [];
  const media: Item[] = [];
  const json: unknown[] = [];
  const album: AlbumEntry[] = [];

  rows.forEach((r, i) => {
    const k = key(folderOf[i]);
    const dir = `${t.root}/${canonical.get(k)}`;
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    // Klasörde tek hatıra varsa numara yok; birden fazlaysa "Hatıra.txt", "Hatıra 2.txt"...
    const suffix = (perFolder.get(k) ?? 1) > 1 && n > 1 ? ` ${n}` : "";
    const created = new Date(r.created_at);
    const audioFile = r.audio_path ? `${t.audio}${suffix}.${EXT[r.audio_mime ?? ""] ?? "bin"}` : null;
    const photoFile = r.photo_path ? `${t.photo}${suffix}.${EXT[r.photo_mime ?? ""] ?? "bin"}` : null;

    const lines = [t.memoryHeading, "", `${t.from}: ${r.sender_name ?? t.anon}`, df.format(created)];
    if (r.message) lines.push("", `— ${t.letter} —`, "", r.message);
    if (r.song_url) {
      lines.push("", `— ${t.song} —`, "");
      const label = [r.song_title, r.artist_name].filter(Boolean).join(" · ");
      if (label) lines.push(label);
      lines.push(r.song_url);
      if (r.song_note) lines.push("", `${t.note}: ${r.song_note}`);
    }
    const extras = [audioFile ? `${audioFile} (${duration(r.audio_duration_ms)})` : null, photoFile].filter(Boolean);
    if (extras.length) lines.push("", `${t.attached}: ${extras.join(", ")}`);
    texts.push({ name: `${dir}/${t.memory}${suffix}.txt`, text: lines.join("\r\n") + "\r\n", mtime: created });
    if (audioFile) media.push({ name: `${dir}/${audioFile}`, path: r.audio_path!, mtime: created });
    if (photoFile) media.push({ name: `${dir}/${photoFile}`, path: r.photo_path!, mtime: created });

    const rel = (f: string) => `${canonical.get(k)}/${f}`;
    album.push({
      from: r.sender_name ?? t.anon,
      date: df.format(created),
      message: r.message,
      song: r.song_url ? { title: r.song_title, artist: r.artist_name, url: r.song_url, note: r.song_note } : null,
      audio: audioFile ? { file: rel(audioFile), duration: duration(r.audio_duration_ms) } : null,
      photo: photoFile ? { file: rel(photoFile) } : null,
    });
    json.push({
      number: i + 1,
      from: r.sender_name,
      anonymous: !r.sender_name,
      date: created.toISOString(),
      message: r.message,
      song: r.song_url ? { title: r.song_title, artist: r.artist_name, url: r.song_url, note: r.song_note } : null,
      audio: audioFile ? { file: `${canonical.get(k)}/${audioFile}`, durationSeconds: Math.round((r.audio_duration_ms ?? 0) / 1000) } : null,
      photo: photoFile ? { file: `${canonical.get(k)}/${photoFile}` } : null,
    });
  });

  const now = ctx.now;
  const openedOn = openedOnText(ctx, locale);
  const queue: Item[] = [
    { name: `${t.root}/${albumFileName(locale)}`, text: renderAlbum({ locale, boxName: displayName, openedOn, entries: album }), mtime: now },
    {
      name: `${t.root}/${memoryBookFileName(locale)}`,
      make: () =>
        renderMemoryBook({ locale, boxName: displayName, openedOn, voiceHint: t.voiceHintZip, entries: bookEntries(ctx, locale, rows) }),
      mtime: now,
    },
    { name: `${t.root}/${t.readmeFile}`, text: t.readme(displayName, rows.length, canonical.size) + "\r\n", mtime: now },
    ...texts,
    { name: `${t.root}/memories.json`, text: JSON.stringify({ box: displayName, exportedAt: now.toISOString(), memories: json }, null, 2), mtime: now },
    ...media,
  ];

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
          f.mtime = item.mtime;
          zip.add(f);
          f.push(enc.encode(item.text), true);
          return;
        }
        const data = item.make ? await item.make() : await ctx.storage.get(item.path!);
        const f = new ZipPassThrough(item.name); // ses/fotoğraf/PDF zaten sıkıştırılmış
        f.mtime = item.mtime;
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
