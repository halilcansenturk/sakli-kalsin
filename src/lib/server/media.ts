import "server-only";
import { fileTypeFromBuffer } from "file-type";
import { parseBuffer } from "music-metadata";
import sharp from "sharp";

/**
 * Sunucu tarafı medya doğrulaması. İstemcinin bildirdiği tür/süre/boyuta güvenilmez:
 * gerçek dosya imzası, gerçek süre ve gerçek piksel sayısı burada ölçülür.
 */

export const MEDIA_LIMITS = {
  audio: { maxBytes: 5 * 1024 * 1024, maxDurationMs: 60_000, toleranceMs: 500 },
  // Giriş: en fazla 12 MP sınıfı (4096×3072). Çıkış: uzun kenar en fazla 1280 px (ücretsiz depo kotası için).
  photo: { maxBytes: 5 * 1024 * 1024, maxInputPixels: 4096 * 3072, maxEdge: 1280 },
} as const;

export const AUDIO_MIMES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg"] as const;
export const PHOTO_INPUT_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;

export type MediaErrorCode =
  | "mediaTooLarge"
  | "mediaType"
  | "audioTooLong"
  | "audioUnreadable"
  | "photoHeic"
  | "photoTooManyPixels"
  | "photoUnreadable"
  | "mediaMissing";

export class MediaError extends Error {
  constructor(public code: MediaErrorCode) {
    super(code);
    this.name = "MediaError";
  }
}

export type ProcessedAudio = { data: Buffer; mime: (typeof AUDIO_MIMES)[number]; ext: string; durationMs: number };
export type ProcessedPhoto = { data: Buffer; mime: "image/jpeg"; ext: "jpg"; width: number; height: number };

const AUDIO_BY_EXT: Record<string, { mime: ProcessedAudio["mime"]; ext: string; codecs: RegExp }> = {
  webm: { mime: "audio/webm", ext: "webm", codecs: /^(opus|vorbis)$/i },
  opus: { mime: "audio/ogg", ext: "ogg", codecs: /^(opus)$/i },
  ogg: { mime: "audio/ogg", ext: "ogg", codecs: /^(opus|vorbis)$/i },
  m4a: { mime: "audio/mp4", ext: "m4a", codecs: /^mpeg-4\/aac$/i },
  mp4: { mime: "audio/mp4", ext: "m4a", codecs: /^mpeg-4\/aac$/i },
  mp3: { mime: "audio/mpeg", ext: "mp3", codecs: /^mpeg 1 layer 3$/i },
};

/** Ses dosyası saklanmadan önce: imza, codec, görüntü izi yokluğu ve GERÇEK süre ≤ 60 sn. */
export async function processAudio(buf: Buffer): Promise<ProcessedAudio> {
  const L = MEDIA_LIMITS.audio;
  if (!buf.length) throw new MediaError("mediaMissing");
  if (buf.length > L.maxBytes) throw new MediaError("mediaTooLarge");
  const type = await fileTypeFromBuffer(buf);
  const spec = type ? AUDIO_BY_EXT[type.ext] : undefined;
  if (!spec) throw new MediaError("mediaType");
  let meta;
  try {
    meta = await parseBuffer(buf, { mimeType: type!.mime, size: buf.length }, { duration: true, skipCovers: true });
  } catch {
    throw new MediaError("audioUnreadable");
  }
  const f = meta.format;
  if (f.hasVideo || f.hasAudio === false) throw new MediaError("mediaType");
  if (!f.codec || !spec.codecs.test(f.codec)) throw new MediaError("mediaType");
  const seconds = f.duration;
  // Süre ölçülemiyorsa dosya kabul edilmez (şartname: doğrulanamayan süre = yayın yok).
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) throw new MediaError("audioUnreadable");
  const durationMs = Math.round(seconds * 1000);
  if (durationMs > L.maxDurationMs + L.toleranceMs) throw new MediaError("audioTooLong");
  return { data: buf, mime: spec.mime, ext: spec.ext, durationMs: Math.max(1, durationMs) };
}

sharp.cache(false);
sharp.concurrency(1);

/**
 * Fotoğraf: yalnız JPEG/PNG/WebP (raster). Çözme sırasında piksel sınırı uygulanır,
 * EXIF yönü uygulanır, uzun kenar 1280 px'e indirilir ve JPEG olarak YENİDEN encode edilir.
 * Çıktıda EXIF/GPS/ICC dahil hiçbir metadata kalmaz; orijinal saklanmaz.
 */
export async function processPhoto(buf: Buffer): Promise<ProcessedPhoto> {
  const L = MEDIA_LIMITS.photo;
  if (!buf.length) throw new MediaError("mediaMissing");
  if (buf.length > L.maxBytes) throw new MediaError("mediaTooLarge");
  const type = await fileTypeFromBuffer(buf);
  if (type && /^(heic|heif|avif)$/.test(type.ext)) throw new MediaError("photoHeic");
  if (!type || !(PHOTO_INPUT_MIMES as readonly string[]).includes(type.mime)) throw new MediaError("mediaType");
  try {
    const meta = await sharp(buf, { limitInputPixels: L.maxInputPixels, failOn: "error" }).metadata();
    if (!meta.width || !meta.height) throw new MediaError("photoUnreadable");
    if (meta.width * meta.height > L.maxInputPixels) throw new MediaError("photoTooManyPixels");
    if ((meta.pages ?? 1) > 1) throw new MediaError("mediaType"); // animasyonlu görseller yok
    const { data, info } = await sharp(buf, { limitInputPixels: L.maxInputPixels, failOn: "error" })
      .rotate()
      .resize({ width: L.maxEdge, height: L.maxEdge, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { data, mime: "image/jpeg", ext: "jpg", width: info.width, height: info.height };
  } catch (e) {
    if (e instanceof MediaError) throw e;
    if (e instanceof Error && /pixel limit/i.test(e.message)) throw new MediaError("photoTooManyPixels");
    throw new MediaError("photoUnreadable");
  }
}
