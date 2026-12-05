import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFString, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import sharp from "sharp";
import type { Locale } from "@/lib/i18n/config";

/**
 * "Anı Defteri" PDF'i: telefonda tek dokunuşla açılan, yazdırılabilen, WhatsApp'tan gönderilebilen
 * hatıra defteri. Kapak + her hatıra için en az bir sayfa (A5).
 * - Yazı tipleri sitedekilerle aynı (Fraunces, Inter; SIL OFL 1.1, assets/fonts) ve PDF'e gömülür;
 *   standart PDF yazı tiplerinde Türkçe harfler (ş, ğ, ı, İ) yoktur.
 * - Yazı tipinde karşılığı olmayan karakterler (ör. emoji) atılır; bozuk kutu çizilmez.
 * - Fotoğraflar sharp ile JPEG'e çevrilir ve küçültülür (WebP'yi PDF desteklemez, dosya küçük kalsın).
 * - PDF ses çalamaz: ses kaydı olan hatırada süre ve nerede dinleneceği yazar.
 * - Bağlantılar yalnız http(s); tıklanabilir bağlantı notu (link annotation) olarak eklenir.
 */
export type BookEntry = {
  from: string;
  date: string;
  message: string | null;
  song: { title: string | null; artist: string | null; url: string; note: string | null } | null;
  audioDuration: string | null;
  /** Fotoğrafın ham baytlarını getirir (yalnız sırası gelince çağrılır). */
  photo: (() => Promise<Buffer | null>) | null;
};

const FONT_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "assets", "fonts");
const W = 420; // A5
const H = 595;
const M = 36;
const CW = W - 2 * M;

const C = {
  night: rgb(0x12 / 255, 0x1c / 255, 0x24 / 255),
  surface: rgb(0x1d / 255, 0x2b / 255, 0x35 / 255),
  cream: rgb(0xff / 255, 0xf5 / 255, 0xe6 / 255),
  muted: rgb(0xc2 / 255, 0xcc / 255, 0xd0 / 255),
  accent: rgb(0xfe / 255, 0xda / 255, 0x75 / 255),
  paper: rgb(0xfb / 255, 0xf3 / 255, 0xe4 / 255),
  ink: rgb(0x2b / 255, 0x24 / 255, 0x20 / 255),
  inkMuted: rgb(0x8a / 255, 0x7a / 255, 0x68 / 255),
  rule: rgb(0xe6 / 255, 0xd9 / 255, 0xc3 / 255),
  white: rgb(1, 1, 1),
  box: rgb(0x36 / 255, 0x57 / 255, 0x4b / 255),
  lid: rgb(0x2a / 255, 0x3a / 255, 0x44 / 255),
  ribbon: rgb(0xa8 / 255, 0x5d / 255, 0x57 / 255),
};

const L = {
  tr: {
    file: "Anı Defteri.pdf",
    download: "sakli-kalsin-ani-defteri.pdf",
    title: (name: string) => `${name} için bırakılan hatıralar`,
    meta: (n: number, opened: string) => `${opened} tarihinde açıldı · ${n} hatıra`,
    closing: "Bu defter artık senin. Başkalarının sesini, fotoğrafını ve yazısını paylaşmadan önce onlara sormayı unutma.",
    letter: "Mektup",
    song: "Şarkı",
    note: "Not",
    voice: "Ses kaydı",
    listen: "Dinle",
    cont: "devam",
    pdfTitle: (name: string) => `${name} için Anı Defteri`,
  },
  en: {
    file: "Memory Book.pdf",
    download: "sakli-kalsin-memory-book.pdf",
    title: (name: string) => `Memories left for ${name}`,
    meta: (n: number, opened: string) => `Opened on ${opened} · ${n} memories`,
    closing: "This book is yours now. Please ask people before sharing their voice, photos or words.",
    letter: "Letter",
    song: "Song",
    note: "Note",
    voice: "Voice recording",
    listen: "Listen",
    cont: "continued",
    pdfTitle: (name: string) => `Memory Book for ${name}`,
  },
} as const;

export function memoryBookFileName(locale: Locale): string {
  return L[locale].file;
}
export function memoryBookDownloadName(locale: Locale): string {
  return L[locale].download;
}

let fontBytes: Record<string, Uint8Array> | null = null;
function loadFonts() {
  fontBytes ??= Object.fromEntries(
    ["Inter_400Regular", "Inter_600SemiBold", "Fraunces_400Regular", "Fraunces_600SemiBold"].map((n) => [
      n,
      new Uint8Array(readFileSync(path.join(FONT_DIR, `${n}.ttf`))),
    ]),
  );
  return fontBytes;
}

type Fonts = { sans: PDFFont; sansBold: PDFFont; serif: PDFFont; serifBold: PDFFont };

/** Her karakter = yazı tipinin kendi glifi ve genişliği (bkz. renderMemoryBook). */
export const MEMORY_BOOK_FONT_FEATURES: Record<string, boolean> = Object.fromEntries(
  ["ccmp", "locl", "mark", "mkmk", "liga", "clig", "dlig", "calt", "rlig", "kern", "rvrn", "ss01", "ss02"].map((f) => [f, false]),
);
const PLAIN = MEMORY_BOOK_FONT_FEATURES;

/** Yazı tipinde olmayan karakterleri atar (emoji vb.), satır sonlarını korur. */
function clean(font: PDFFont, s: string): string {
  const set = charSets.get(font) ?? new Set(font.getCharacterSet());
  charSets.set(font, set);
  return [...s.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ")]
    .filter((ch) => ch === "\n" || set.has(ch.codePointAt(0)!))
    .join("");
}
const charSets = new WeakMap<PDFFont, Set<number>>();

/** Metni verilen genişliğe sığacak satırlara böler; sığmayan uzun kelimeyi harf harf keser. */
export function wrap(text: string, measure: (s: string) => number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/ +/)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (measure(tryLine) <= maxWidth) {
        line = tryLine;
        continue;
      }
      if (line) out.push(line);
      line = "";
      let rest = word;
      while (measure(rest) > maxWidth) {
        let i = 1;
        const chars = [...rest];
        while (i < chars.length && measure(chars.slice(0, i + 1).join("")) <= maxWidth) i++;
        out.push(chars.slice(0, i).join(""));
        rest = chars.slice(i).join("");
      }
      line = rest;
    }
    out.push(line);
  }
  return out;
}

function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function listenLabel(locale: Locale, href: string): string {
  const host = new URL(href).hostname.replace(/^www\.|^m\.|^music\./, "");
  const platform = host.endsWith("spotify.com") ? "Spotify" : host === "youtu.be" || host.endsWith("youtube.com") ? "YouTube" : null;
  if (!platform) return L[locale].listen;
  return locale === "en" ? `Listen on ${platform}` : `${platform}'da dinle`;
}

/** Sol üst köşesi (x, top) olan yuvarlak köşeli dikdörtgen. */
function roundRect(page: PDFPage, x: number, top: number, w: number, h: number, r: number, opts: { color?: RGB; borderColor?: RGB; borderWidth?: number }) {
  const p = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  page.drawSvgPath(p, { x, y: top, ...opts });
}

function addLink(doc: PDFDocument, page: PDFPage, url: string, x: number, y: number, w: number, h: number) {
  const annot = doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [x, y, x + w, y + h],
    Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  });
  page.node.addAnnot(doc.context.register(annot));
}

async function toJpeg(data: Buffer): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  try {
    const { data: out, info } = await sharp(data, { failOn: "error" })
      .rotate()
      .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { bytes: new Uint8Array(out), width: info.width, height: info.height };
  } catch {
    return null; // bozuk görsel defteri durdurmaz
  }
}

export async function renderMemoryBook(opts: {
  locale: Locale;
  boxName: string;
  openedOn: string;
  /** Ses kaydının nerede dinleneceği (PDF tek başına mı, ZIP içinde mi). */
  voiceHint: string;
  entries: BookEntry[];
}): Promise<Uint8Array> {
  const t = L[opts.locale];
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fb = loadFonts();
  const f: Fonts = {
    // Yazı tipleri TAM gömülür: pdf-lib'in alt küme (subset) üretimi bileşik glifleri (ör. Inter'deki
    // rakamlar, ğ, ı) boş bırakıyor; tarih ve etiketler bozuk görünüyordu. Bedeli PDF başına ~800 KB.
    // OpenType düzen özellikleri de kapalı: pdf-lib glifleri tek tek yazar, düzenin değiştirdiği
    // glifleri (Fraunces'ın bağlamsal harfleri, ş'nin parçalara ayrılması, işaret kaydırma) ve kerning
    // ofsetlerini hesaba katmaz; açık kalınca harflerin arasında boşluklar oluşuyordu.
    sans: await doc.embedFont(fb.Inter_400Regular, { subset: false, features: PLAIN }),
    sansBold: await doc.embedFont(fb.Inter_600SemiBold, { subset: false, features: PLAIN }),
    serif: await doc.embedFont(fb.Fraunces_400Regular, { subset: false, features: PLAIN }),
    serifBold: await doc.embedFont(fb.Fraunces_600SemiBold, { subset: false, features: PLAIN }),
  };
  const boxName = clean(f.serifBold, opts.boxName);
  doc.setTitle(t.pdfTitle(boxName));
  doc.setCreator("Saklı Kalsın");
  doc.setProducer("Saklı Kalsın");
  doc.setLanguage(opts.locale === "en" ? "en-GB" : "tr-TR");

  drawCover(doc, f, t, boxName, opts);

  for (const m of opts.entries) {
    await drawEntry(doc, f, t, opts, m);
  }

  // Alt bilgi: marka ve sayfa numarası (kapak hariç).
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    if (i === 0) return;
    const label = `${i + 1} / ${pages.length}`;
    page.drawText("saklı kalsın", { x: M, y: 22, size: 8, font: f.sansBold, color: C.inkMuted });
    page.drawText(label, { x: W - M - f.sans.widthOfTextAtSize(label, 8), y: 22, size: 8, font: f.sans, color: C.inkMuted });
  });

  return doc.save({ useObjectStreams: true });
}

function drawCover(doc: PDFDocument, f: Fonts, t: (typeof L)[Locale], boxName: string, opts: { openedOn: string; entries: BookEntry[] }) {
  const page = doc.addPage([W, H]);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.night });
  // Hafif ışık halesi
  page.drawCircle({ x: W / 2, y: H * 0.62, size: 150, color: C.surface, opacity: 0.6 });

  page.drawText("saklı kalsın", { x: M, y: H - M - 14, size: 14, font: f.sansBold, color: C.cream });
  page.drawText(".", { x: M + f.sansBold.widthOfTextAtSize("saklı kalsın", 14), y: H - M - 14, size: 14, font: f.sansBold, color: C.accent });

  // Kutu çizimi (sitedeki hatıra kutusunun sade hâli)
  const bx = W / 2 - 70;
  const by = H * 0.5;
  page.drawRectangle({ x: bx, y: by, width: 140, height: 92, color: C.box });
  page.drawRectangle({ x: bx + 60, y: by, width: 20, height: 92, color: C.ribbon });
  page.drawRectangle({ x: bx - 8, y: by + 92, width: 156, height: 18, color: C.lid });
  page.drawRectangle({ x: bx + 58, y: by + 92, width: 24, height: 18, color: C.ribbon });
  page.drawEllipse({ x: W / 2 - 13, y: by + 116, xScale: 14, yScale: 8, color: C.accent });
  page.drawEllipse({ x: W / 2 + 13, y: by + 116, xScale: 14, yScale: 8, color: C.accent });
  page.drawCircle({ x: W / 2, y: by + 114, size: 5, color: C.ribbon });
  for (const [x, y, s] of [
    [bx - 20, by + 150, 3],
    [bx + 170, by + 140, 4],
    [bx + 120, by + 175, 2.5],
  ] as const) {
    page.drawCircle({ x, y, size: s, color: C.accent });
  }

  // Başlık
  const title = t.title(boxName);
  let y = by - 52;
  for (const line of wrap(title, (s) => f.serifBold.widthOfTextAtSize(s, 26), CW)) {
    page.drawText(line, { x: (W - f.serifBold.widthOfTextAtSize(line, 26)) / 2, y, size: 26, font: f.serifBold, color: C.cream });
    y -= 32;
  }
  const meta = t.meta(opts.entries.length, opts.openedOn);
  page.drawText(meta, { x: (W - f.sans.widthOfTextAtSize(meta, 10.5)) / 2, y: y - 4, size: 10.5, font: f.sans, color: C.muted });

  let cy = 70;
  for (const line of wrap(t.closing, (s) => f.sans.widthOfTextAtSize(s, 8.5), CW - 40).reverse()) {
    page.drawText(line, { x: (W - f.sans.widthOfTextAtSize(line, 8.5)) / 2, y: cy, size: 8.5, font: f.sans, color: C.muted });
    cy += 12;
  }
}

/** Akış: imleç yukarıdan aşağı iner; yer kalmazsa yeni sayfa ("devam") açılır. */
async function drawEntry(doc: PDFDocument, f: Fonts, t: (typeof L)[Locale], opts: { locale: Locale; voiceHint: string }, m: BookEntry) {
  const from = clean(f.serifBold, m.from) || "—";
  let page!: PDFPage;
  let y = 0;
  const BOTTOM = 48;

  const newPage = (continued: boolean) => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.paper });
    y = H - M;
    if (continued) {
      const head = `${from} · ${t.cont}`;
      page.drawText(head, { x: M, y: y - 10, size: 10, font: f.sansBold, color: C.inkMuted });
      y -= 30;
      return;
    }
    // Uzun isim tek satıra sığacak kadar küçülür (en çok 40 karakter).
    const size = Math.max(12, Math.min(22, (22 * CW) / Math.max(1, f.serifBold.widthOfTextAtSize(from, 22))));
    page.drawText(from, { x: M, y: y - 22, size, font: f.serifBold, color: C.ink });
    page.drawText(m.date, { x: M, y: y - 40, size: 9, font: f.sans, color: C.inkMuted });
    page.drawLine({ start: { x: M, y: y - 52 }, end: { x: W - M, y: y - 52 }, thickness: 0.8, color: C.rule });
    y -= 70;
  };
  const ensure = (h: number) => {
    if (y - h < BOTTOM) newPage(true);
  };
  const label = (text: string, color: RGB = C.inkMuted) => {
    ensure(16);
    page.drawText(text.toLocaleUpperCase(opts.locale), { x: M, y: y - 8, size: 7.5, font: f.sansBold, color });
    y -= 18;
  };

  newPage(false);

  // Fotoğraf: polaroid
  if (m.photo) {
    const raw = await m.photo();
    const jpg = raw ? await toJpeg(raw) : null;
    if (jpg) {
      const img: PDFImage = await doc.embedJpg(jpg.bytes);
      const maxW = CW - 60;
      const maxH = 250;
      const s = Math.min(maxW / jpg.width, maxH / jpg.height, 1.5);
      const iw = jpg.width * s;
      const ih = jpg.height * s;
      const fw = iw + 20;
      const fh = ih + 40;
      ensure(fh + 16);
      const fx = (W - fw) / 2;
      page.drawRectangle({ x: fx + 2, y: y - fh - 3, width: fw, height: fh, color: C.rule }); // gölge
      page.drawRectangle({ x: fx, y: y - fh, width: fw, height: fh, color: C.white, borderColor: C.rule, borderWidth: 0.6 });
      page.drawImage(img, { x: fx + 10, y: y - 10 - ih, width: iw, height: ih });
      y -= fh + 22;
    }
  }

  // Mektup
  if (m.message) {
    const text = clean(f.serif, m.message);
    if (text.trim()) {
      label(t.letter);
      const size = 12;
      const lead = 18;
      for (const line of wrap(text, (s) => f.serif.widthOfTextAtSize(s, size), CW)) {
        ensure(lead);
        if (line) page.drawText(line, { x: M, y: y - size, size, font: f.serif, color: C.ink });
        y -= lead;
      }
      y -= 14;
    }
  }

  // Şarkı: koyu kart, tıklanabilir
  if (m.song) {
    const href = safeUrl(m.song.url);
    const name = clean(f.sansBold, [m.song.title, m.song.artist].filter(Boolean).join(" · "));
    const note = m.song.note ? clean(f.sans, `${t.note}: ${m.song.note}`) : "";
    const tx = M + 62;
    const tw = CW - 62 - 16;
    const nameLines = name ? wrap(name, (s) => f.sansBold.widthOfTextAtSize(s, 11), tw) : [];
    const noteLines = note ? wrap(note, (s) => f.sans.widthOfTextAtSize(s, 9), tw) : [];
    const h = 16 + 14 + nameLines.length * 15 + (href ? 16 : 0) + (noteLines.length ? 6 + noteLines.length * 13 : 0) + 12;
    ensure(h + 14);
    roundRect(page, M, y, CW, h, 14, { color: C.night });
    // plak
    const cx = M + 32;
    const cy = y - Math.min(h / 2, 34);
    page.drawCircle({ x: cx, y: cy, size: 20, color: rgb(0.07, 0.07, 0.07) });
    page.drawCircle({ x: cx, y: cy, size: 14, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 0.6 });
    page.drawCircle({ x: cx, y: cy, size: 6, color: C.accent });
    let ty = y - 16;
    page.drawText(t.song.toLocaleUpperCase(opts.locale), { x: tx, y: ty - 7, size: 7.5, font: f.sansBold, color: C.muted });
    ty -= 14;
    for (const line of nameLines) {
      page.drawText(line, { x: tx, y: ty - 11, size: 11, font: f.sansBold, color: C.cream });
      ty -= 15;
    }
    if (href) {
      const link = `${listenLabel(opts.locale, href)} ↗`;
      page.drawText(link, { x: tx, y: ty - 11, size: 10, font: f.sansBold, color: C.accent });
      addLink(doc, page, href, M, y - h, CW, h);
      ty -= 16;
    }
    if (noteLines.length) {
      ty -= 6;
      for (const line of noteLines) {
        page.drawText(line, { x: tx, y: ty - 9, size: 9, font: f.sans, color: C.muted });
        ty -= 13;
      }
    }
    y -= h + 16;
  }

  // Ses kaydı: PDF çalamaz, nerede dinleneceği yazar
  if (m.audioDuration) {
    const hint = wrap(opts.voiceHint, (s) => f.sans.widthOfTextAtSize(s, 9), CW - 28);
    const h = 16 + 14 + hint.length * 13 + 10;
    ensure(h + 10);
    roundRect(page, M, y, CW, h, 14, { borderColor: C.rule, borderWidth: 1 });
    page.drawText(`${t.voice.toLocaleUpperCase(opts.locale)} · ${m.audioDuration}`, { x: M + 14, y: y - 23, size: 7.5, font: f.sansBold, color: C.inkMuted });
    let ty = y - 30;
    for (const line of hint) {
      page.drawText(line, { x: M + 14, y: ty - 9, size: 9, font: f.sans, color: C.ink });
      ty -= 13;
    }
    y -= h + 10;
  }
}
