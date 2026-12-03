import { z } from "zod";

/**
 * Hatıra doğrulaması — istemci ve sunucu aynı şemayı kullanır, sunucu son sözü söyler.
 * Bir hatıra = yazı, şarkı (bağlantı + isteğe bağlı ad/sanatçı/not), ses, fotoğraf; en az biri dolu.
 * Ses/fotoğraf burada yalnız referanstır (yükleme kimliği + tek kullanımlık token);
 * gerçek dosya doğrulaması sunucuda yapılır.
 */

export type SongSource = "spotify" | "youtube" | "youtube_music";

const SPOTIFY_TRACK = /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?track\/([A-Za-z0-9]{22})\/?$/;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Yalnızca https, izinli host ve yol şablonları. Kullanıcı adı/şifre, port,
 * `javascript:` veya açık yönlendirme kabul edilmez. Sonuç normalize resmi URL'dir.
 */
export function normalizeSongUrl(raw: string): { url: string; source: SongSource } | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();

  if (host === "open.spotify.com") {
    const m = u.pathname.match(SPOTIFY_TRACK);
    return m ? { url: `https://open.spotify.com/track/${m[1]}`, source: "spotify" } : null;
  }
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).replace(/\/$/, "");
    return YT_ID.test(id) ? { url: `https://www.youtube.com/watch?v=${id}`, source: "youtube" } : null;
  }
  if (host === "www.youtube.com" || host === "youtube.com" || host === "m.youtube.com") {
    const id = u.pathname === "/watch" ? u.searchParams.get("v") ?? "" : "";
    return YT_ID.test(id) ? { url: `https://www.youtube.com/watch?v=${id}`, source: "youtube" } : null;
  }
  if (host === "music.youtube.com") {
    const id = u.pathname === "/watch" ? u.searchParams.get("v") ?? "" : "";
    return YT_ID.test(id) ? { url: `https://music.youtube.com/watch?v=${id}`, source: "youtube_music" } : null;
  }
  return null;
}

const cp = (v: string) => [...v].length;

/** Spam kuralı: serbest metinde en fazla 2 bağlantı (şarkı bağlantısı ayrı alandır). */
export const MAX_LINKS_IN_TEXT = 2;
const linkCount = (v: string | null) => (v ? (v.match(/https?:\/\/|www\./gi) ?? []).length : 0);

const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/\r\n/g, "\n").trim())
    .refine((v) => cp(v) <= max, { message: tooLong })
    .transform((v) => (v === "" ? null : v));

/** Medya alanı: yeni yükleme, kaldır (null) veya mevcut olanı koru ("keep" / alan yok). */
const mediaRef = z
  .union([
    z.literal("keep"),
    z.null(),
    z.object({
      uploadId: z.string().uuid(),
      uploadToken: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/),
    }),
  ])
  .optional()
  .transform((v) => (v === undefined ? ("keep" as const) : v));

export type MediaRef = { uploadId: string; uploadToken: string } | null | "keep";

export const memoryInputSchema = z
  .object({
    senderName: optionalText(40, "senderTooLong").transform((v) => (v ? v.replace(/\s+/g, " ") : v)),
    message: optionalText(1500, "messageTooLong"),
    songUrl: z
      .string()
      .optional()
      .transform((v, ctx) => {
        const s = (v ?? "").trim();
        if (!s) return null;
        const n = normalizeSongUrl(s);
        if (!n) {
          ctx.addIssue({ code: "custom", message: "songUrlInvalid" });
          return z.NEVER;
        }
        return n.url;
      }),
    songTitle: optionalText(120, "songTitleTooLong").transform((v) => (v ? v.replace(/\s+/g, " ") : v)),
    artistName: optionalText(120, "artistTooLong").transform((v) => (v ? v.replace(/\s+/g, " ") : v)),
    songNote: optionalText(500, "songNoteTooLong"),
    audio: mediaRef,
    photo: mediaRef,
    publicConsent: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    if (linkCount(v.message) > MAX_LINKS_IN_TEXT) ctx.addIssue({ code: "custom", message: "tooManyLinks", path: ["message"] });
    if (linkCount(v.songNote) > MAX_LINKS_IN_TEXT) ctx.addIssue({ code: "custom", message: "tooManyLinks", path: ["songNote"] });
    if (!v.songUrl && (v.songTitle || v.artistName || v.songNote)) {
      ctx.addIssue({ code: "custom", message: "songUrlMissing", path: ["songUrl"] });
    }
  });

export type MemoryInput = z.input<typeof memoryInputSchema>;
export type MemoryData = z.output<typeof memoryInputSchema>;
export const MEMORY_FIELDS = [
  "senderName",
  "message",
  "songUrl",
  "songTitle",
  "artistName",
  "songNote",
  "audio",
  "photo",
] as const;
export type MemoryField = (typeof MEMORY_FIELDS)[number];
export type MemoryErrorCode =
  | "senderTooLong"
  | "messageTooLong"
  | "songUrlInvalid"
  | "songUrlMissing"
  | "songTitleTooLong"
  | "artistTooLong"
  | "songNoteTooLong"
  | "mediaInvalid"
  | "tooManyLinks"
  | "boxMediaFull"
  | "atLeastOne";

/**
 * "En az bir içerik" kuralı medya mevcut durumuna bağlıdır ("keep" sunucudaki kayda bakar),
 * bu yüzden ayrı bir adımda uygulanır: `hasAnyContent`.
 */
export function hasAnyContent(d: MemoryData, current?: { audio: boolean; photo: boolean }) {
  const audio = d.audio === "keep" ? !!current?.audio : d.audio !== null;
  const photo = d.photo === "keep" ? !!current?.photo : d.photo !== null;
  return !!(d.message || d.songUrl || audio || photo);
}

export function validateMemory(input: unknown):
  | { ok: true; data: MemoryData }
  | { ok: false; errors: Partial<Record<MemoryField, MemoryErrorCode>> } {
  const r = memoryInputSchema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  const errors: Partial<Record<MemoryField, MemoryErrorCode>> = {};
  for (const issue of r.error.issues) {
    const f = issue.path[0] as MemoryField;
    if ((MEMORY_FIELDS as readonly string[]).includes(f) && !errors[f]) {
      errors[f] = f === "audio" || f === "photo" ? "mediaInvalid" : (issue.message as MemoryErrorCode);
    }
  }
  if (!Object.keys(errors).length) errors.message = "atLeastOne";
  return { ok: false, errors };
}

/** API gövdesinden yalnız izinli alanları seçer (bilinmeyen alanlar yok sayılır). */
export function pickMemoryInput(body: Record<string, unknown>): Record<string, unknown> {
  const str = (k: string) => (typeof body[k] === "string" ? body[k] : undefined);
  const media = (k: string) => {
    const v = body[k];
    if (v === undefined || v === "keep") return "keep";
    if (v === null) return null;
    if (typeof v === "object" && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      return { uploadId: o.uploadId, uploadToken: o.uploadToken };
    }
    return v; // geçersiz tür → şema reddeder
  };
  return {
    senderName: str("senderName"),
    message: str("message"),
    songUrl: str("songUrl"),
    songTitle: str("songTitle"),
    artistName: str("artistName"),
    songNote: str("songNote"),
    audio: media("audio"),
    photo: media("photo"),
    publicConsent: body.publicConsent === true,
  };
}
