// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, deleteBox, deleteMemoryAsOwner, getOwnerView } from "@/lib/server/boxes";
import { deleteOwnMemory, editMemory, getSenderView, submitMemory } from "@/lib/server/memories";
import { MediaError, processAudio, processPhoto } from "@/lib/server/media";
import { authorizeMedia } from "@/lib/server/media-access";
import { createUploadIntent, receiveLocalUpload, sweepStorage } from "@/lib/server/uploads";
import { createLocalStorage, createMemoryStorage } from "@/lib/server/storage";
import { getCampaignStats } from "@/lib/server/stats";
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

const before = (offset = 0) => ctxAt(db, BEFORE.getTime() + offset, storage);
const after = () => ctxAt(db, UNLOCK + 60_000, storage);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return `${e.code}${e.details ? ":" + Object.values(e.details).join(",") : ""}`;
    if (e instanceof MediaError) return e.code;
    throw e;
  }
};

async function jpegWithGps(w = 3000, h = 2000) {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg()
    .withExif({ IFD0: { Make: "TestCam", Model: "X" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "41/1 0/1 0/1" } })
    .toBuffer();
}

async function upload(slug: string, kind: "audio" | "photo", data: Buffer, mime: string, ctx = before()) {
  const i = await createUploadIntent(ctx, { slug, kind, size: data.length, mime });
  await receiveLocalUpload(ctx, i.uploadId, i.uploadToken, data);
  return { uploadId: i.uploadId, uploadToken: i.uploadToken };
}

describe("medya doğrulama (sunucu)", () => {
  it("ses: gerçek süre ölçülür; 5 sn webm ve 59.8 sn parçalı mp4 (Safari) kabul", async () => {
    const a = await processAudio(fx("voice-5s.webm"));
    expect(a.mime).toBe("audio/webm");
    expect(a.durationMs).toBeGreaterThan(4900);
    expect(a.durationMs).toBeLessThan(5100);
    const s = await processAudio(fx("voice-60s-safari.mp4"));
    expect(s.mime).toBe("audio/mp4");
    expect(s.durationMs).toBeLessThanOrEqual(60_500);
  });

  it("ses: 70 sn reddedilir (istemci sayacı tek başına yeterli değil)", async () => {
    expect(await code(processAudio(fx("voice-70s.webm")))).toBe("audioTooLong");
  });

  it("ses: görüntü izi olan webm, rastgele bayt, fotoğraf ve boş dosya reddedilir", async () => {
    expect(await code(processAudio(fx("video.webm")))).toBe("mediaType");
    expect(await code(processAudio(Buffer.from("not audio at all, just text".repeat(20))))).toBe("mediaType");
    expect(await code(processAudio(await jpegWithGps(10, 10)))).toBe("mediaType");
    expect(await code(processAudio(Buffer.alloc(0)))).toBe("mediaMissing");
    expect(await code(processAudio(Buffer.alloc(5 * 1024 * 1024 + 1)))).toBe("mediaTooLarge");
  });

  it("fotoğraf: yeniden encode, uzun kenar 1280, EXIF/GPS temizlenir", async () => {
    const input = await jpegWithGps(3000, 2000);
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processPhoto(input);
    expect(out.mime).toBe("image/jpeg");
    expect(Math.max(out.width, out.height)).toBe(1280);
    const meta = await sharp(out.data).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(out.data.includes(Buffer.from("TestCam"))).toBe(false);
  });

  it("fotoğraf: küçük görsel büyütülmez; PNG şeffaflığı düzleştirilir", async () => {
    const png = await sharp({ create: { width: 300, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const out = await processPhoto(png);
    expect([out.width, out.height]).toEqual([300, 200]);
  });

  it("fotoğraf: SVG, HEIC, sahte uzantı ve 12 MP üstü reddedilir", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
    expect(await code(processPhoto(svg))).toBe("mediaType");
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypheic"), Buffer.alloc(64)]);
    expect(await code(processPhoto(heic))).toBe("photoHeic");
    expect(await code(processPhoto(fx("voice-5s.webm")))).toBe("mediaType");
    const huge = await sharp({ create: { width: 5000, height: 4000, channels: 3, background: "#888" } }).jpeg({ quality: 20 }).toBuffer();
    expect(await code(processPhoto(huge))).toBe("photoTooManyPixels");
  });
});

describe("yükleme yetkisi ve hatıraya bağlama", () => {
  it("dört tür tek hatırada; sayılar ve ses süresi istatistiği güncellenir", async () => {
    const b = await createBox(before(), { displayName: "Medya", email: "" }, null);
    const audio = await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm;codecs=opus");
    const photo = await upload(b.slug, "photo", await jpegWithGps(), "image/jpeg");
    const statsBefore = await getCampaignStats(before());
    const r = await submitMemory(before(), b.slug, undefined, {
      message: "Merhaba",
      songUrl: "https://youtu.be/dQw4w9WgXcQ",
      songTitle: "Şarkı",
      artistName: "Sanatçı",
      songNote: "Bunu dinlerken seni düşündüm",
      audio,
      photo,
    }, null);
    const view = await getOwnerView(before(), b.slug, b.ownerSessionToken);
    expect(view.counts).toEqual({ total: 1, message: 1, song: 1, audio: 1, photo: 1 });
    expect((await getCampaignStats(before())).audioDurationMs - statsBefore.audioDurationMs).toBeGreaterThan(4900);
    // Staging dosyaları silindi; yalnız kalıcı iki dosya kaldı.
    const objs = [...storage.objects.keys()].filter((k) => k.includes(view.state === "locked" ? "" : ""));
    expect(objs.some((k) => k.startsWith("staging/"))).toBe(false);
    const sv = await getSenderView(before(), b.slug, r.senderSessionToken);
    expect(sv.state === "editable" && sv.audio && sv.photo && sv.songNote).toBeTruthy();
  });

  it("yalnız ses (yazı/şarkı yok) geçerli bir hatıradır; hiçbir içerik yoksa reddedilir", async () => {
    const b = await createBox(before(), { displayName: "Ses", email: "" }, null);
    const audio = await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm");
    expect(await code(submitMemory(before(), b.slug, undefined, { audio }, null))).toBe("ok");
    expect(await code(submitMemory(before(), b.slug, undefined, { audio: null, photo: null }, null))).toBe("invalid_input:atLeastOne");
  });

  it("70 sn ses sunucuda reddedilir, hatıra oluşmaz, hak/yetki harcanmaz", async () => {
    const b = await createBox(before(), { displayName: "Uzun", email: "" }, null);
    const audio = await upload(b.slug, "audio", fx("voice-70s.webm"), "audio/webm");
    expect(await code(submitMemory(before(), b.slug, undefined, { message: "x", audio }, null))).toBe("invalid_input:audioTooLong");
    const [n] = await db.query("select count(*)::int as n from memories m join boxes b on b.id = m.box_id where b.public_slug = $1", [b.slug]);
    expect(n.n).toBe(0);
  });

  it("yükleme yetkisi tek kullanımlık; başka kutuya, başka türe ve süresi dolmuşken kullanılamaz", async () => {
    const b1 = await createBox(before(), { displayName: "Bir", email: "" }, null);
    const b2 = await createBox(before(), { displayName: "İki", email: "" }, null);
    const photo = await upload(b1.slug, "photo", await jpegWithGps(100, 100), "image/jpeg");
    expect(await code(submitMemory(before(), b2.slug, undefined, { photo }, null))).toBe("invalid_input:mediaInvalid");
    expect(await code(submitMemory(before(), b1.slug, undefined, { audio: photo }, null))).toBe("invalid_input:mediaInvalid");
    expect(await code(submitMemory(before(10 * 60 * 60_000), b1.slug, undefined, { photo }, null))).toBe("invalid_input:mediaInvalid");
    expect(await code(submitMemory(before(), b1.slug, undefined, { photo }, null))).toBe("ok");
    // Aynı yetki ikinci ziyaretçi tarafından tekrar kullanılamaz.
    expect(await code(submitMemory(before(), b1.slug, undefined, { photo }, null))).toBe("invalid_input:mediaInvalid");
  });

  it("yükleme yetkisi: boyut, tür ve yanlış token kontrolü", async () => {
    const b = await createBox(before(), { displayName: "Limit", email: "" }, null);
    expect(await code(createUploadIntent(before(), { slug: b.slug, kind: "photo", size: 6 * 1024 * 1024, mime: "image/jpeg" }))).toBe("invalid_input:mediaTooLarge");
    expect(await code(createUploadIntent(before(), { slug: b.slug, kind: "photo", size: 100, mime: "image/svg+xml" }))).toBe("invalid_input:mediaType");
    expect(await code(createUploadIntent(before(), { slug: b.slug, kind: "photo", size: 100, mime: "image/heic" }))).toBe("invalid_input:photoHeic");
    const i = await createUploadIntent(before(), { slug: b.slug, kind: "photo", size: 10, mime: "image/png" });
    expect(await code(receiveLocalUpload(before(), i.uploadId, "x".repeat(43), Buffer.alloc(10)))).toBe("unauthorized");
    expect(await code(receiveLocalUpload(before(), i.uploadId, i.uploadToken, Buffer.alloc(6 * 1024 * 1024)))).toBe("payload_too_large");
    expect(await code(createUploadIntent(ctxAt(db, UNLOCK + 1, storage), { slug: b.slug, kind: "photo", size: 10, mime: "image/png" }))).toBe("campaign_closed");
  });

  it("düzenleme: medya değiştirme bir hak harcar, eski dosya silinir; 'keep' değişiklik sayılmaz", async () => {
    const b = await createBox(before(), { displayName: "Düzen", email: "" }, null);
    const photo = await upload(b.slug, "photo", await jpegWithGps(200, 200), "image/jpeg");
    const r = await submitMemory(before(), b.slug, undefined, { message: "a", photo }, null);
    const v1 = await getSenderView(before(), b.slug, r.senderSessionToken);
    if (v1.state !== "editable" || !v1.photo) throw new Error("beklenmedik");
    const [oldRow] = await db.query<{ storage_path: string }>("select storage_path from media_assets where id = $1", [v1.photo.id]);

    const same = await editMemory(before(), b.slug, r.senderSessionToken, { expectedVersion: 1, memory: { message: "a", photo: "keep" } }, null);
    expect(same.changed).toBe(false);

    const newPhoto = await upload(b.slug, "photo", await jpegWithGps(300, 300), "image/jpeg");
    const e = await editMemory(before(), b.slug, r.senderSessionToken, { expectedVersion: 1, memory: { message: "a", photo: newPhoto } }, null);
    expect(e).toMatchObject({ changed: true, editsRemaining: 4 });
    expect(storage.objects.has(oldRow.storage_path)).toBe(false);

    // Fotoğrafı kaldırmak da bir düzenlemedir; yazı kaldığı için geçerli.
    const e2 = await editMemory(before(), b.slug, r.senderSessionToken, { expectedVersion: 2, memory: { message: "a", photo: null } }, null);
    expect(e2.editsRemaining).toBe(3);
    // Her şeyi kaldırmak düzenleme olarak yapılamaz (ayrı silme süreci var).
    expect(await code(editMemory(before(), b.slug, r.senderSessionToken, { expectedVersion: 3, memory: { message: "" } }, null))).toBe("invalid_input:atLeastOne");
  });

  it("tarih kilidi: sahip medyayı açılıştan önce okuyamaz, sonra okur; gönderici yalnız kendi dosyasını", async () => {
    const b = await createBox(before(), { displayName: "Kilit", email: "" }, null);
    const other = await createBox(before(), { displayName: "Başka", email: "" }, null);
    const audio = await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm");
    const r = await submitMemory(before(), b.slug, undefined, { audio }, null);
    const sv = await getSenderView(before(), b.slug, r.senderSessionToken);
    if (sv.state !== "editable" || !sv.audio) throw new Error("beklenmedik");
    const id = sv.audio.id;

    expect(await code(authorizeMedia(before(), b.slug, id, b.ownerSessionToken, undefined))).toBe("not_found");
    expect(await code(authorizeMedia(before(), b.slug, id, undefined, r.senderSessionToken))).toBe("ok");
    expect(await code(authorizeMedia(before(), other.slug, id, other.ownerSessionToken, undefined))).toBe("not_found");
    expect(await code(authorizeMedia(after(), other.slug, id, other.ownerSessionToken, undefined))).toBe("not_found");
    expect(await code(authorizeMedia(after(), b.slug, id, b.ownerSessionToken, undefined))).toBe("ok");
    // Kapanıştan sonra gönderici önizlemesi kapanır.
    expect(await code(authorizeMedia(after(), b.slug, id, undefined, r.senderSessionToken))).toBe("not_found");
    const open = await getOwnerView(after(), b.slug, b.ownerSessionToken);
    expect(open.state === "open" && open.memories[0].audio?.id).toBe(id);
  });

  it("yalnız açılmış kutunun sahibi doğrudan depo adresi alır; herkese açık ve gönderici sunucudan okur", async () => {
    const b = await createBox(before(), { displayName: "Kitle", email: "" }, null);
    const audio = await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm");
    const r = await submitMemory(before(), b.slug, undefined, { audio }, null);
    const sv = await getSenderView(before(), b.slug, r.senderSessionToken);
    if (sv.state !== "editable" || !sv.audio) throw new Error("beklenmedik");
    expect((await authorizeMedia(before(), b.slug, sv.audio.id, undefined, r.senderSessionToken)).audience).toBe("sender");
    expect((await authorizeMedia(after(), b.slug, sv.audio.id, b.ownerSessionToken, undefined)).audience).toBe("owner");
  });

  it("yerel imzalı okuma adresi: doğru imza okunur; değiştirilen, süresi dolan veya başka dosyaya taşınan imza reddedilir", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sk-storage-"));
    try {
      const local = createLocalStorage(dir);
      const p = "media/0123456789/abc.webm";
      await local.put(p, Buffer.from("ses"), "audio/webm");
      const url = await local.signedReadUrl!(p, "audio/webm", 60);
      const q = new URL(url!, "http://x").searchParams;
      const [m, e, sig] = [q.get("m")!, Number(q.get("e")), q.get("s")!];
      expect(q.get("p")).toBe(p);
      expect((await local.readSigned(p, m, e, sig, Date.now()))?.toString()).toBe("ses");
      expect(await local.readSigned(p, m, e, sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A"), Date.now())).toBeNull();
      expect(await local.readSigned(p, "text/html", e, sig, Date.now())).toBeNull();
      expect(await local.readSigned(p, m, e + 1000, sig, Date.now())).toBeNull();
      expect(await local.readSigned(p, m, e, sig, e + 1)).toBeNull();
      expect(await local.readSigned("media/0123456789/other.webm", m, e, sig, Date.now())).toBeNull();
      // Başka bir süreç (yeniden başlatılan sunucu) bu imzayı tanımaz.
      expect(await createLocalStorage(dir).readSigned(p, m, e, sig, Date.now())).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("silme: gönderici/sahip silmesi ve kutu silme dosyaları depodan kaldırır", async () => {
    const b = await createBox(before(), { displayName: "Sil", email: "" }, null);
    const r1 = await submitMemory(before(), b.slug, undefined, { photo: await upload(b.slug, "photo", await jpegWithGps(50, 50), "image/jpeg") }, null);
    const r2 = await submitMemory(before(), b.slug, undefined, { audio: await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm") }, null);
    await submitMemory(before(), b.slug, undefined, { photo: await upload(b.slug, "photo", await jpegWithGps(60, 60), "image/jpeg") }, null);
    const [boxRow] = await db.query<{ id: string }>("select id from boxes where public_slug = $1", [b.slug]);
    const files = () => [...storage.objects.keys()].filter((k) => k.includes(boxRow.id));
    expect(files().length).toBe(3);

    await deleteOwnMemory(before(), b.slug, r1.senderSessionToken);
    expect(files().length).toBe(2);
    await deleteMemoryAsOwner(after(), b.slug, b.ownerSessionToken, r2.memoryId);
    expect(files().length).toBe(1);
    // Yüklenmiş ama hiç gönderilmemiş bir staging dosyası da kutuyla birlikte silinir.
    await upload(b.slug, "audio", fx("voice-5s.webm"), "audio/webm");
    expect(files().length).toBe(2);
    await deleteBox(before(), b.slug, b.ownerSessionToken, b.slug);
    expect(files().length).toBe(0);
    const [q] = await db.query<{ n: number }>("select count(*)::int as n from storage_deletions");
    expect(q.n).toBe(0);
  });

  it("depo silmesi başarısız olursa kuyrukta kalır ve temizlik işi yeniden dener", async () => {
    const flaky = createMemoryStorage();
    let fail = true;
    const realRemove = flaky.remove.bind(flaky);
    flaky.remove = async (p) => {
      if (fail) throw new Error("network");
      return realRemove(p);
    };
    const ctx = ctxAt(db, BEFORE, flaky);
    const b = await createBox(ctx, { displayName: "Kuyruk", email: "" }, null);
    const photo = await upload(b.slug, "photo", await jpegWithGps(40, 40), "image/jpeg", ctx);
    await submitMemory(ctx, b.slug, undefined, { photo }, null);
    await deleteBox(ctx, b.slug, b.ownerSessionToken, b.slug);
    expect(flaky.objects.size).toBeGreaterThan(0);
    fail = false;
    await sweepStorage(ctx);
    expect(flaky.objects.size).toBe(0);
  });

  it("temizlik: süresi dolmuş yükleme yetkisinin staging dosyası silinir", async () => {
    const b = await createBox(before(), { displayName: "Süre", email: "" }, null);
    const i = await upload(b.slug, "photo", await jpegWithGps(20, 20), "image/jpeg");
    const [row] = await db.query<{ object_path: string }>("select object_path from upload_intents where id = $1", [i.uploadId]);
    expect(storage.objects.has(row.object_path)).toBe(true);
    await sweepStorage(ctxAt(db, BEFORE.getTime() + 2 * 3600_000, storage));
    expect(storage.objects.has(row.object_path)).toBe(false);
  });
});
