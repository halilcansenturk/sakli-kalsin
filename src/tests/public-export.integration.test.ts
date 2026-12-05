// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, deleteMemoryAsOwner } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import { reportMemoryAsOwner } from "@/lib/server/reports";
import { authorizeMedia } from "@/lib/server/media-access";
import { createUploadIntent, receiveLocalUpload } from "@/lib/server/uploads";
import { createMemoryStorage } from "@/lib/server/storage";
import { getOwnerSharing, getPublicMemories, isBoxPublic, setVisibility } from "@/lib/server/public-box";
import { PDFDict, PDFDocument, PDFName, PDFString } from "pdf-lib";
import { __resetExportLimits, folderName, openExport, openMemoryBook } from "@/lib/server/export";
import fontkit from "@pdf-lib/fontkit";
import { MEMORY_BOOK_FONT_FEATURES, wrap } from "@/lib/server/memory-book";
import { escapeHtml, fileHref, renderAlbum } from "@/lib/server/export-album";
import { __resetStatsCache, getCachedCampaignStats, getCampaignStats } from "@/lib/server/stats";
import { BEFORE, UNLOCK, ctxAt, freshDb } from "./helpers/db";

const fx = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));

let db: Db;
const storage = createMemoryStorage();
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});
beforeEach(() => __resetExportLimits());

const before = (offset = 0) => ctxAt(db, BEFORE.getTime() + offset, storage);
const after = (plus = 60_000) => ctxAt(db, UNLOCK + plus, storage);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return `${e.code}${e.details ? ":" + Object.values(e.details).join(",") : ""}`;
    throw e;
  }
};

async function upload(slug: string, kind: "audio" | "photo", data: Buffer, mime: string) {
  const i = await createUploadIntent(before(), { slug, kind, size: data.length, mime });
  await receiveLocalUpload(before(), i.uploadId, i.uploadToken, data);
  return { uploadId: i.uploadId, uploadToken: i.uploadToken };
}

/** İki izinli (biri ses+foto), bir izinsiz, bir şikâyetli hatıralı kutu. */
async function fullBox(name = "Ayşe") {
  const b = await createBox(before(), { displayName: name, email: "" }, null);
  const audio = await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm");
  const jpg = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#c84" } }).jpeg().toBuffer();
  const photo = await upload(b.slug, "photo", jpg, "image/jpeg");
  const rich = await submitMemory(
    before(1000),
    b.slug,
    undefined,
    { senderName: "Çağrı Öz", message: "Izinli mesaj", songUrl: "https://youtu.be/dQw4w9WgXcQ", songTitle: "=HYPERLINK(\"x\")", artistName: "Sanatçı", audio, photo, publicConsent: true },
    null,
  );
  const plain = await submitMemory(before(2000), b.slug, undefined, { message: "Ikinci izinli", publicConsent: true }, null);
  const secret = await submitMemory(before(3000), b.slug, undefined, { senderName: "Gizli", message: "Izinsiz mesaj" }, null);
  const reported = await submitMemory(before(4000), b.slug, undefined, { message: "Sikayetli mesaj", publicConsent: true }, null);
  await reportMemoryAsOwner(after(), b.slug, b.ownerSessionToken, { memoryId: reported.memoryId, reason: "spam" });
  return { b, rich, plain, secret, reported };
}

const assetIds = async (memoryId: string) =>
  (await db.query<{ audio: string; photo: string }>("select audio_asset_id as audio, photo_asset_id as photo from memories where id = $1", [memoryId]))[0];

async function readZip(stream: ReadableStream<Uint8Array>) {
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  return unzipSync(buf);
}

describe("kutuyu herkese açma", () => {
  it("açılıştan önce açılamaz; sonra açık onay ister; gizlemek her zaman mümkün", async () => {
    const { b } = await fullBox();
    const tok = b.ownerSessionToken;
    expect(await code(setVisibility(before(), b.slug, tok, "public", true))).toBe("locked");
    expect(await code(setVisibility(after(), b.slug, tok, "public", undefined))).toBe("invalid_input:required");
    expect(await code(setVisibility(after(), b.slug, tok, "public", "true"))).toBe("invalid_input:required");
    expect(await code(setVisibility(after(), b.slug, tok, "herkes", true))).toBe("invalid_input:invalid");
    expect(await code(setVisibility(after(), b.slug, undefined, "public", true))).toBe("unauthorized");
    expect(await code(setVisibility(before(), b.slug, tok, "private", undefined))).toBe("ok");
    expect((await getPublicMemories(after(), b.slug)).state).toBe("hidden");
    const s = await setVisibility(after(), b.slug, tok, "public", true);
    expect(s).toEqual({ visibility: "public", consentCount: 2 });
    expect(await getOwnerSharing(after(), b.slug, tok)).toEqual(s);
    expect(await isBoxPublic(after(), b.slug)).toBe(true);
    expect(await isBoxPublic(before(), b.slug)).toBe(false);
  });

  it("herkese açık liste yalnız izinli ve şikâyetsiz hatıraları, kimliksiz döndürür", async () => {
    const { b, rich, plain } = await fullBox("Liste");
    await setVisibility(after(), b.slug, b.ownerSessionToken, "public", true);
    const v = await getPublicMemories(after(), b.slug);
    if (v.state !== "public") throw new Error("public olmalı");
    expect(v.displayName).toBe("Liste");
    expect(v.memories.map((m) => m.message)).toEqual(["Izinli mesaj", "Ikinci izinli"]);
    const json = JSON.stringify(v);
    for (const leak of ["Izinsiz mesaj", "Sikayetli mesaj", rich.memoryId, plain.memoryId, "publicConsent", "editCount", "email"]) {
      expect(json).not.toContain(leak);
    }
    expect(Object.keys(v.memories[0]).sort()).toEqual(
      ["artistName", "audio", "createdAt", "message", "photo", "ref", "senderName", "songNote", "songTitle", "songUrl"].sort(),
    );
    // Silinen hatıra listeden hemen düşer.
    await deleteMemoryAsOwner(after(), b.slug, b.ownerSessionToken, plain.memoryId);
    const v2 = await getPublicMemories(after(), b.slug);
    expect(v2.state === "public" && v2.memories.length).toBe(1);
    // Açılıştan önce (saat geri alınsa bile) gizli.
    expect((await getPublicMemories(before(), b.slug)).state).toBe("hidden");
    expect((await getPublicMemories(after(), "gecersiz/../slug")).state).toBe("hidden");
  });

  it("herkese açık medya yalnız açıkken, yalnız izinli hatırada; gizleyince anında kesilir", async () => {
    const { b, rich, secret } = await fullBox("Medya");
    const ids = await assetIds(rich.memoryId);
    expect(await code(authorizeMedia(after(), b.slug, ids.audio, undefined, undefined))).toBe("not_found");
    await setVisibility(after(), b.slug, b.ownerSessionToken, "public", true);
    expect(await code(authorizeMedia(after(), b.slug, ids.audio, undefined, undefined))).toBe("ok");
    expect(await code(authorizeMedia(after(), b.slug, ids.photo, undefined, undefined))).toBe("ok");
    expect(await code(authorizeMedia(before(), b.slug, ids.photo, undefined, undefined))).not.toBe("ok");
    // İzinsiz hatıranın medyası olmasa da başka kutunun slug'ıyla erişim yok.
    const other = await fullBox("Diğer");
    expect(await code(authorizeMedia(after(), other.b.slug, ids.audio, undefined, undefined))).toBe("not_found");
    expect(secret.memoryId).toBeTruthy();
    await setVisibility(after(), b.slug, b.ownerSessionToken, "private", undefined);
    expect(await code(authorizeMedia(after(), b.slug, ids.audio, undefined, undefined))).toBe("not_found");
    expect((await getPublicMemories(after(), b.slug)).state).toBe("hidden");
  });
});

describe("ZIP indirme", () => {
  it("yalnız sahip, yalnız açılıştan sonra", async () => {
    const { b } = await fullBox("Yetki");
    expect(await code(openExport(before(), b.slug, b.ownerSessionToken))).toBe("locked");
    expect(await code(openExport(after(), b.slug, undefined))).toBe("unauthorized");
    expect(await code(openExport(after(), b.slug, "x".repeat(43)))).toBe("unauthorized");
  });

  it("kişi klasörlerinde tüm aktif hatıraları ve medyayı içerir; e-posta/kimlik içermez", async () => {
    const { b, rich, secret, reported } = await fullBox("Arşiv");
    await deleteMemoryAsOwner(after(), b.slug, b.ownerSessionToken, reported.memoryId);
    const { stream, filename } = await openExport(after(), b.slug, b.ownerSessionToken);
    expect(filename).toMatch(/\.zip$/);
    const files = await readZip(stream);
    const names = Object.keys(files).sort();
    const R = "Saklı Kalsın";
    expect(names).toEqual(
      [
        `${R}/Anonim/Hatıra.txt`,
        `${R}/Anı Defteri.pdf`,
        `${R}/Beni Oku.txt`,
        `${R}/Hatıra Albümü.html`,
        `${R}/Gizli/Hatıra.txt`,
        `${R}/memories.json`,
        `${R}/Çağrı Öz/Fotoğraf.jpg`,
        `${R}/Çağrı Öz/Hatıra.txt`,
        `${R}/Çağrı Öz/Ses kaydı.webm`,
      ].sort(),
    );
    const json = JSON.parse(strFromU8(files[`${R}/memories.json`]));
    expect(json.memories).toHaveLength(3); // silinen dahil değil, izinsiz dahil
    expect(json.memories.map((m: { message: string }) => m.message)).toEqual(["Izinli mesaj", "Ikinci izinli", "Izinsiz mesaj"]);
    expect(json.memories[0].audio.file).toBe("Çağrı Öz/Ses kaydı.webm");
    const text = names.filter((n) => /\.(txt|json)$/.test(n)).map((n) => strFromU8(files[n])).join("\n");
    for (const leak of [rich.memoryId, secret.memoryId, b.ownerSessionToken, "Sikayetli mesaj", "@"]) expect(text).not.toContain(leak);
    const memo = strFromU8(files[`${R}/Çağrı Öz/Hatıra.txt`]);
    expect(memo).toContain("Gönderen: Çağrı Öz");
    expect(memo).toContain("Izinli mesaj");
    expect(memo).toMatch(/https:\/\/\S+dQw4w9WgXcQ/); // şarkı yalnız metinde bağlantı olarak (normalize edilmiş)
    expect(memo).toContain("Bu hatırayla birlikte: Ses kaydı.webm (0:05), Fotoğraf.jpg");
    expect(strFromU8(files[`${R}/Beni Oku.txt`])).toContain("3 klasörde 3 hatıra");
    // Albüm: göreli, kodlanmış medya yolları; dış kaynak ve betik yok.
    const album = strFromU8(files[`${R}/Hatıra Albümü.html`]);
    expect(album).toContain(`src="${encodeURIComponent("Çağrı Öz")}/${encodeURIComponent("Fotoğraf.jpg")}"`);
    expect(album).toContain(`src="${encodeURIComponent("Çağrı Öz")}/${encodeURIComponent("Ses kaydı.webm")}"`);
    expect(album).toContain("Izinli mesaj");
    expect(album).not.toMatch(/<script|<link|@import|src="https?:/);
    for (const leak of [rich.memoryId, b.ownerSessionToken, "Sikayetli mesaj"]) expect(album).not.toContain(leak);
    const audio = files[`${R}/Çağrı Öz/Ses kaydı.webm`];
    expect(audio).toEqual(new Uint8Array(fx("voice-5s.webm")).subarray(0, audio.length));
    expect(audio.length).toBeGreaterThan(1000);
    const meta = await sharp(Buffer.from(files[`${R}/Çağrı Öz/Fotoğraf.jpg`])).metadata();
    expect(meta.format).toBe("jpeg");
  });

  it("Anı Defteri (PDF): yalnız sahip ve açılıştan sonra; Türkçe metin, fotoğraf ve bağlantı içerir", async () => {
    const { b, reported } = await fullBox("Defter");
    await deleteMemoryAsOwner(after(), b.slug, b.ownerSessionToken, reported.memoryId);
    expect(await code(openMemoryBook(before(), b.slug, b.ownerSessionToken))).toBe("locked");
    expect(await code(openMemoryBook(after(), b.slug, undefined))).toBe("unauthorized");
    const { bytes, filename } = await openMemoryBook(after(), b.slug, b.ownerSessionToken);
    expect(filename).toBe("sakli-kalsin-ani-defteri.pdf");
    expect(strFromU8(bytes.subarray(0, 5))).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    // Kapak + 3 hatıra (silinen yok); fotoğraflı, şarkılı ve sesli hatıra ikinci sayfaya taşabilir.
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(4);
    expect(pdf.getPageCount()).toBeLessThanOrEqual(5);
    expect(pdf.getTitle()).toBe("Defter için Anı Defteri");
    // Fotoğraf gömülü, şarkı bağlantısı tıklanabilir.
    expect(strFromU8(bytes, true)).toContain("/Subtype /Image");
    const annots = pdf.getPages()[1].node.Annots();
    expect(annots?.size()).toBe(1);
    const link = pdf.context.lookup(annots!.get(0)) as PDFDict;
    const action = link.lookup(PDFName.of("A"), PDFDict);
    expect(action.lookup(PDFName.of("URI"), PDFString).decodeText()).toMatch(/^https:\/\/\S+dQw4w9WgXcQ/);
  });

  it("Anı Defteri: emoji ve uzun metin sayfayı bozmaz, metin sayfalara bölünür", async () => {
    const b = await createBox(before(), { displayName: "Uzun", email: "" }, null);
    const long = Array.from({ length: 60 }, (_, i) => `${i + 1}. İyi ki varsın 🎉`).join("\n"); // 1500 sınırının altında, çok satır
    await submitMemory(before(1000), b.slug, undefined, { senderName: "Şükrü 😀", message: long.slice(0, 1500) }, null);
    const { bytes } = await openMemoryBook(after(), b.slug, b.ownerSessionToken);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(2);
  });

  it("Anı Defteri yazı tipleri: düzen özellikleri kapalıyken her harf kendi glifiyle yazılır (harf arası boşluk yok)", () => {
    const text = "Yılbaşında bu şarkıyı birlikte dinleyelim mi? Geçen kış balkonda çay içerken çalmıştı, hatırlıyor musun? İĞÜŞÖÇ 25 Aralık 2026 00:00";
    for (const name of ["Fraunces_400Regular", "Fraunces_600SemiBold", "Inter_400Regular", "Inter_600SemiBold"]) {
      const font = fontkit.create(readFileSync(path.join(process.cwd(), "assets", "fonts", `${name}.ttf`)));
      const laid = font.layout(text, MEMORY_BOOK_FONT_FEATURES).glyphs.map((g) => g.id);
      const direct = [...text].map((c) => font.glyphForCodePoint(c.codePointAt(0)!).id);
      expect(laid, name).toEqual(direct);
    }
  });

  it("satır kaydırma: genişliği aşmaz, uzun kelimeyi böler", () => {
    const measure = (s: string) => s.length;
    expect(wrap("bir iki üç dört", measure, 7)).toEqual(["bir iki", "üç dört"]);
    expect(wrap("abcdefghij", measure, 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrap("a\n\nb", measure, 10)).toEqual(["a", "", "b"]);
  });

  it("aynı isimden birden fazla hatıra tek klasörde numaralanır", async () => {
    const b = await createBox(before(), { displayName: "Toplu", email: "" }, null);
    await submitMemory(before(1000), b.slug, undefined, { senderName: "Deniz", message: "Bir" }, null);
    await submitMemory(before(2000), b.slug, undefined, { senderName: "deniz", message: "İki" }, null);
    await submitMemory(before(3000), b.slug, undefined, { message: "İsimsiz" }, null);
    const files = await readZip((await openExport(after(), b.slug, b.ownerSessionToken)).stream);
    const names = Object.keys(files).filter((n) => n.endsWith("Hatıra.txt") || /Hatıra \d\.txt$/.test(n)).sort();
    expect(names).toEqual(["Saklı Kalsın/Anonim/Hatıra.txt", "Saklı Kalsın/Deniz/Hatıra 2.txt", "Saklı Kalsın/Deniz/Hatıra.txt"]);
    expect(strFromU8(files["Saklı Kalsın/Deniz/Hatıra 2.txt"])).toContain("İki");
  });

  it("aynı anda tek indirme; 10 dakikada en fazla 3", async () => {
    const { b } = await fullBox("Limit");
    const tok = b.ownerSessionToken;
    const first = await openExport(after(), b.slug, tok);
    expect(await code(openExport(after(), b.slug, tok))).toBe("too_many_requests"); // ilki bitmeden
    await readZip(first.stream);
    await readZip((await openExport(after(1000), b.slug, tok)).stream);
    await readZip((await openExport(after(2000), b.slug, tok)).stream);
    expect(await code(openExport(after(3000), b.slug, tok))).toBe("too_many_requests");
    expect(await code(openExport(after(11 * 60_000), b.slug, tok))).toBe("ok");
  });

  it("iptal edilen indirme kilidi bırakır", async () => {
    const { b } = await fullBox("İptal");
    const h = await openExport(after(), b.slug, b.ownerSessionToken);
    await h.stream.cancel();
    expect(await code(openExport(after(500), b.slug, b.ownerSessionToken))).toBe("ok");
  });

  it("albüm kullanıcı metnini kaçışlar; yalnız http(s) bağlantıya izin verir", () => {
    const html = renderAlbum({
      locale: "tr",
      boxName: "<b>Kutu</b>",
      openedOn: "1 Ocak 2027",
      entries: [
        {
          from: `<img src=x onerror=alert(1)>`,
          date: "1 Ocak",
          message: `"><script>alert(1)</script>`,
          song: { title: "a&b", artist: null, url: "javascript:alert(1)", note: null },
          audio: null,
          photo: { file: `Ali/"x#?.jpg` },
        },
      ],
    });
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>Kutu</b>");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("a&amp;b");
    expect(html).toContain(`src="Ali/%22x%23%3F.jpg"`);
    expect(html).toContain("script-src 'none'");
    expect(escapeHtml(`<'"&>`)).toBe("&lt;&#39;&quot;&amp;&gt;");
    expect(fileHref("Çağrı Öz/Ses kaydı.webm")).toBe(`${encodeURIComponent("Çağrı Öz")}/${encodeURIComponent("Ses kaydı.webm")}`);
  });

  it("klasör adı güvenli: yol, ayrılmış ad ve gizli karakter yok", () => {
    expect(folderName("../../etc/Şükrü", "x")).toBe("etc Şükrü");
    expect(folderName("a\\b:c*d?", "x")).toBe("a b c d");
    expect(folderName("CON", "x")).toBe("_CON");
    expect(folderName("  ...  ", "Anonim")).toBe("Anonim");
    expect(folderName("Ali‮.", "x")).toBe("Ali");
    expect(folderName(null, "Anonim")).toBe("Anonim");
    expect([...folderName("a".repeat(80), "x")]).toHaveLength(40);
  });
});

describe("istatistikler", () => {
  it("kaynak tablolarla tutarlı: silinen hatıra/kutu düşer", async () => {
    const s0 = await getCampaignStats(before());
    const b = await createBox(before(), { displayName: "Sayaç", email: "" }, null);
    const m = await submitMemory(before(), b.slug, undefined, { songUrl: "https://youtu.be/dQw4w9WgXcQ" }, null);
    const s1 = await getCampaignStats(before());
    expect(s1.boxCount - s0.boxCount).toBe(1);
    expect(s1.songCount - s0.songCount).toBe(1);
    await deleteMemoryAsOwner(after(), b.slug, b.ownerSessionToken, m.memoryId);
    expect((await getCampaignStats(after())).songCount).toBe(s0.songCount);
    const direct = await db.query<{ n: number }>("select count(*)::int as n from boxes where status = 'active'");
    expect((await getCampaignStats(after())).boxCount).toBe(direct[0].n);
  });

  it("kısa önbellek: süre içinde aynı sonucu verir, sonra yeniler", async () => {
    __resetStatsCache();
    const t = 1_000_000;
    const a = await getCachedCampaignStats(before(), t);
    await createBox(before(), { displayName: "Önbellek", email: "" }, null);
    expect((await getCachedCampaignStats(before(), t + 5_000)).boxCount).toBe(a.boxCount);
    expect((await getCachedCampaignStats(before(), t + 16_000)).boxCount).toBe(a.boxCount + 1);
    __resetStatsCache();
  });
});
