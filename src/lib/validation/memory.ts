import { z } from "zod";

/**
 * Hatıra doğrulaması — istemci ve sunucu aynı şemayı kullanır, sunucu son sözü söyler.
 * Faz 2: yazı + şarkı bağlantısı. Ses/fotoğraf Faz 3'te eklenecek.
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

const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/\r\n/g, "\n").trim())
    .refine((v) => cp(v) <= max, { message: tooLong })
    .transform((v) => (v === "" ? null : v));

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
    publicConsent: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    if (!v.message && !v.songUrl) ctx.addIssue({ code: "custom", message: "atLeastOne", path: ["message"] });
  });

export type MemoryInput = z.input<typeof memoryInputSchema>;
export type MemoryData = z.output<typeof memoryInputSchema>;
export type MemoryErrorCode = "senderTooLong" | "messageTooLong" | "songUrlInvalid" | "atLeastOne";

export function validateMemory(input: unknown):
  | { ok: true; data: MemoryData }
  | { ok: false; errors: Partial<Record<"senderName" | "message" | "songUrl", MemoryErrorCode>> } {
  const r = memoryInputSchema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  const errors: Partial<Record<"senderName" | "message" | "songUrl", MemoryErrorCode>> = {};
  for (const issue of r.error.issues) {
    const f = issue.path[0];
    if ((f === "senderName" || f === "message" || f === "songUrl") && !errors[f]) {
      errors[f] = issue.message as MemoryErrorCode;
    }
  }
  if (!Object.keys(errors).length) errors.message = "atLeastOne";
  return { ok: false, errors };
}
