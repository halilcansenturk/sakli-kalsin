import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Özel dosya deposu. Herkese açık okuma YOKTUR; dosyalar yalnız sunucu üzerinden,
 * yetki ve tarih kilidi kontrolünden sonra servis edilir.
 * - Production: Supabase Storage, private bucket `memory-media` (service role yalnız sunucuda).
 * - Geliştirme: `.data/storage` (DATABASE_URL gibi, açıkça geliştirme modu).
 * - Testler: bellek içi.
 */
export type UploadTarget = { url: string; method: "PUT"; headers: Record<string, string> };

export interface Storage {
  kind: "supabase" | "local" | "memory";
  /** Tarayıcının dosyayı doğrudan yükleyeceği kısa ömürlü, tek nesneye yetkili hedef. */
  createUploadTarget(objectPath: string, contentType: string, intentId: string): Promise<UploadTarget>;
  get(objectPath: string): Promise<Buffer | null>;
  put(objectPath: string, data: Buffer, contentType: string): Promise<void>;
  remove(objectPaths: string[]): Promise<void>;
  /**
   * Yetki ve tarih kontrolü GEÇTİKTEN sonra tarayıcının dosyayı doğrudan depodan alacağı, kısa ömürlü,
   * tek nesneye bağlı okuma adresi. Yoksa dosya sunucu üzerinden verilir (bellek içi test deposu).
   * Açılış gecesi yükü böylece uygulama sunucusundan depoya geçer.
   */
  signedReadUrl?(objectPath: string, contentType: string, seconds: number): Promise<string | null>;
}

export const BUCKET = "memory-media";

function assertPath(p: string) {
  if (!/^(staging|media)\/[A-Za-z0-9/_.-]{10,250}$/.test(p) || p.includes("..")) throw new Error("bad_object_path");
}

export function createMemoryStorage(): Storage & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    kind: "memory",
    objects,
    async createUploadTarget(p, contentType, intentId) {
      assertPath(p);
      return { url: `/api/uploads/${intentId}`, method: "PUT", headers: { "content-type": contentType } };
    },
    async get(p) {
      assertPath(p);
      return objects.get(p) ?? null;
    },
    async put(p, data) {
      assertPath(p);
      objects.set(p, Buffer.from(data));
    },
    async remove(paths) {
      for (const p of paths) objects.delete(p);
    },
  };
}

/** Yerel depo, Supabase'in imzalı okuma adresini taklit eder (yalnız geliştirme; production'da yerel depo yoktur). */
export type LocalStorage = Storage & {
  readSigned(objectPath: string, contentType: string, expires: number, sig: string, now: number): Promise<Buffer | null>;
};

export function createLocalStorage(root: string): LocalStorage {
  const file = (p: string) => {
    assertPath(p);
    return path.join(root, ...p.split("/"));
  };
  // İmza anahtarı yalnız bu süreçte yaşar; sunucu yeniden başlayınca eski adresler geçersizleşir.
  const key = randomBytes(32);
  const sign = (p: string, mime: string, exp: number) => createHmac("sha256", key).update([p, mime, exp].join("|")).digest("base64url");
  return {
    kind: "local",
    async signedReadUrl(p, contentType, seconds) {
      assertPath(p);
      const exp = Date.now() + seconds * 1000;
      const q = new URLSearchParams({ p, m: contentType, e: String(exp), s: sign(p, contentType, exp) });
      return `/api/dev-media?${q}`;
    },
    async readSigned(p, mime, exp, sig, now) {
      if (!(exp > now)) return null;
      const want = Buffer.from(sign(p, mime, exp));
      const got = Buffer.from(sig);
      if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
      return this.get(p);
    },
    async createUploadTarget(p, contentType, intentId) {
      assertPath(p);
      // Yerel modda yükleme bu uygulamanın kendi uç noktasına gider (yalnız geliştirme).
      return { url: `/api/uploads/${intentId}`, method: "PUT", headers: { "content-type": contentType } };
    },
    async get(p) {
      try {
        return await readFile(file(p));
      } catch {
        return null;
      }
    },
    async put(p, data) {
      const f = file(p);
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, data);
    },
    async remove(paths) {
      for (const p of paths) await rm(file(p), { force: true });
    },
  };
}

export async function createSupabaseStorage(url: string, serviceKey: string): Promise<Storage> {
  const { StorageClient } = await import("@supabase/storage-js");
  const client = new StorageClient(`${url.replace(/\/$/, "")}/storage/v1`, {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  });
  const bucket = () => client.from(BUCKET);
  return {
    kind: "supabase",
    async createUploadTarget(p, contentType) {
      assertPath(p);
      const { data, error } = await bucket().createSignedUploadUrl(p);
      if (error || !data) throw new Error("storage_sign_failed");
      return { url: data.signedUrl, method: "PUT", headers: { "content-type": contentType, "x-upsert": "false" } };
    },
    async signedReadUrl(p, _contentType, seconds) {
      assertPath(p);
      const { data, error } = await bucket().createSignedUrl(p, seconds);
      return error || !data ? null : data.signedUrl;
    },
    async get(p) {
      assertPath(p);
      const { data, error } = await bucket().download(p);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
    async put(p, data, contentType) {
      assertPath(p);
      const { error } = await bucket().upload(p, data, { contentType, upsert: false, cacheControl: "0" });
      if (error) throw new Error("storage_put_failed");
    },
    async remove(paths) {
      if (!paths.length) return;
      const { error } = await bucket().remove(paths);
      if (error) throw new Error("storage_remove_failed");
    },
  };
}

const g = globalThis as unknown as { __skStorage?: Promise<Storage> };

export function getStorage(): Promise<Storage> {
  if (!g.__skStorage) {
    g.__skStorage = (async () => {
      const url = process.env.SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (url && key) return createSupabaseStorage(url, key);
      if (process.env.NODE_ENV === "production") {
        throw new Error("SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY production'da zorunludur.");
      }
      console.warn("[sakli-kalsin] GELİŞTİRME MODU: Supabase Storage yok, dosyalar .data/storage altında.");
      return createLocalStorage(path.join(process.cwd(), ".data", "storage"));
    })();
  }
  return g.__skStorage;
}
