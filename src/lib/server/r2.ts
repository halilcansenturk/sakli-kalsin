import "server-only";
import { createHash, createHmac } from "node:crypto";
import type { Storage, UploadTarget } from "./storage";

/**
 * Cloudflare R2 (S3 uyumlu) özel dosya deposu.
 * - Kova private'tır; her erişim AWS Signature V4 ile imzalı, kısa ömürlü adreslerle yapılır.
 * - Sunucu da kendi okuma/yazma/silme isteklerini aynı imzalı adreslerle yapar (SDK bağımlılığı yok).
 * - Tarayıcı yüklemesi: imzaya içerik türü VE içerik boyu dahildir; tarayıcı bildirdiğinden farklı
 *   boyda ya da türde dosya gönderemez. Asıl doğrulama yine kesinleştirmede (media.ts) yapılır.
 * - R2 indirme trafiğinden ücret almaz; açılış gecesi medya trafiği bu yüzden buraya yönlendirilir.
 */

const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hmac = (key: Buffer | string, s: string) => createHmac("sha256", key).update(s, "utf8").digest();

export type PresignInput = {
  method: "GET" | "PUT" | "DELETE";
  host: string;
  /** Kodlanmamış yol, ör. `/kova/media/a/b.jpg`. Her parça ayrı kodlanır. */
  path: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  expiresSeconds: number;
  now: Date;
  /** Host dışında imzaya katılacak başlıklar (küçük harf ad → değer). */
  headers?: Record<string, string>;
  service?: string;
};

/** AWS SigV4 sorgu imzalı adres (presigned URL). AWS'nin belgelenmiş örneğiyle test edilir. */
export function presignUrl(i: PresignInput): string {
  const service = i.service ?? "s3";
  const amzDate = i.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${i.region}/${service}/aws4_request`;
  const headers: Record<string, string> = { host: i.host, ...(i.headers ?? {}) };
  const names = Object.keys(headers)
    .map((h) => h.toLowerCase())
    .sort();
  const signedHeaders = names.join(";");
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const query: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${i.accessKeyId}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(i.expiresSeconds)],
    ["X-Amz-SignedHeaders", signedHeaders],
  ];
  const canonicalQuery = query
    .map(([k, v]) => [enc(k), enc(v)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonicalPath = i.path
    .split("/")
    .map((seg) => enc(seg))
    .join("/");
  const canonicalHeaders = names.map((n) => `${n}:${lower[n]}\n`).join("");
  const canonicalRequest = [i.method, canonicalPath, canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${i.secretAccessKey}`, day);
  const kSigning = hmac(hmac(hmac(kDate, i.region), service), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");
  return `https://${i.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Testler için; varsayılan global fetch. */
  fetch?: typeof fetch;
  /** Testler için; varsayılan gerçek saat. */
  now?: () => Date;
};

/** Sunucunun kendi isteklerinin imza ömrü (istek hemen yapılır). */
const SERVER_SIGN_SECONDS = 60;
/** Tarayıcı yükleme adresinin ömrü (yükleme yetkisi INTENT_MINUTES ile ayrıca sınırlıdır). */
const UPLOAD_SIGN_SECONDS = 15 * 60;

export function r2Origin(accountId: string): string {
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

export function createR2Storage(cfg: R2Config, assertPath: (p: string) => void): Storage {
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? (() => new Date());
  const sign = (method: PresignInput["method"], p: string, expiresSeconds: number, headers?: Record<string, string>) =>
    presignUrl({
      method,
      host,
      path: `/${cfg.bucket}/${p}`,
      region: "auto",
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      expiresSeconds,
      now: now(),
      headers,
    });

  return {
    kind: "r2",
    async createUploadTarget(p, contentType, _intentId, size): Promise<UploadTarget> {
      assertPath(p);
      if (!(Number.isInteger(size) && size > 0)) throw new Error("bad_upload_size");
      // Tarayıcı `content-length` başlığını kendisi koyar; imzada olduğu için boy değiştirilemez.
      const url = sign("PUT", p, UPLOAD_SIGN_SECONDS, { "content-type": contentType, "content-length": String(size) });
      return { url, method: "PUT", headers: { "content-type": contentType } };
    },
    async get(p) {
      assertPath(p);
      const res = await doFetch(sign("GET", p, SERVER_SIGN_SECONDS));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`storage_get_failed:${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    },
    async put(p, data, contentType) {
      assertPath(p);
      const res = await doFetch(sign("PUT", p, SERVER_SIGN_SECONDS, { "content-type": contentType }), {
        method: "PUT",
        headers: { "content-type": contentType },
        body: new Uint8Array(data),
      });
      if (!res.ok) throw new Error(`storage_put_failed:${res.status}`);
    },
    async remove(paths) {
      for (const p of paths) {
        assertPath(p);
        const res = await doFetch(sign("DELETE", p, SERVER_SIGN_SECONDS), { method: "DELETE" });
        // S3'te olmayan nesneyi silmek de 204 döner; 404 da "zaten yok" sayılır.
        if (!res.ok && res.status !== 404) throw new Error(`storage_remove_failed:${res.status}`);
      }
    },
    async signedReadUrl(p, _contentType, seconds) {
      assertPath(p);
      return sign("GET", p, seconds);
    },
  };
}
