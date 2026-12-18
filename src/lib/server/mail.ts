import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

/**
 * E-posta gönderici soyutlaması.
 * - resend: RESEND_API_KEY + MAIL_FROM tanımlıysa gerçek gönderim (Idempotency-Key ile).
 * - sink: geliştirmede gerçek gönderim YOK; mesaj `.data/mail-sink/` altına dosya olarak yazılır.
 * - disabled: production'da yapılandırma eksikse hiçbir şey gönderilmez, işler kuyrukta bekler.
 * - memory: testler.
 */
export type OutgoingMail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Aynı iş tekrar denenirse sağlayıcı ikinci kez göndermesin. */
  idempotencyKey: string;
  headers?: Record<string, string>;
};

export type MailErrorKind = "transient" | "permanent" | "not_configured";
export class MailError extends Error {
  constructor(
    public kind: MailErrorKind,
    public code: string,
  ) {
    super(code);
  }
}

export type Mailer = { kind: "resend" | "sink" | "memory" | "disabled"; send(m: OutgoingMail): Promise<{ id: string }> };

export function createResendMailer(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): Mailer {
  return {
    kind: "resend",
    async send(m) {
      let res: Response;
      try {
        res = await fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": m.idempotencyKey,
          },
          body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text, headers: m.headers }),
          signal: AbortSignal.timeout(15_000),
        });
      } catch {
        // Belirsiz durum: aynı Idempotency-Key ile yeniden denemek güvenli.
        throw new MailError("transient", "network");
      }
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as { id?: unknown };
        return { id: typeof body.id === "string" ? body.id : "unknown" };
      }
      if (res.status === 429 || res.status >= 500) throw new MailError("transient", `http_${res.status}`);
      throw new MailError("permanent", `http_${res.status}`);
    },
  };
}

export function createSinkMailer(dir = path.join(process.cwd(), ".data", "mail-sink")): Mailer {
  return {
    kind: "sink",
    async send(m) {
      const id = `sink-${Date.now()}-${randomUUID().slice(0, 8)}`;
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, `${id}.json`), JSON.stringify({ ...m, note: "GELİŞTİRME — gönderilmedi" }, null, 2));
      await writeFile(path.join(dir, `${id}.html`), m.html);
      console.info(`[mail-sink] gönderilmedi, dosyaya yazıldı: ${id} — konu: ${m.subject}`);
      return { id };
    },
  };
}

export function createDisabledMailer(): Mailer {
  return {
    kind: "disabled",
    async send() {
      throw new MailError("not_configured", "not_configured");
    },
  };
}

export type MemoryMailer = Mailer & {
  sent: OutgoingMail[];
  /** Sonraki gönderimlerde hata üretmek için (testler). */
  failWith: MailError | null;
};
export function createMemoryMailer(): MemoryMailer {
  const seen = new Map<string, string>();
  const mailer: MemoryMailer = {
    kind: "memory",
    sent: [],
    failWith: null,
    async send(m) {
      if (mailer.failWith) throw mailer.failWith;
      // Sağlayıcı gibi: aynı idempotency anahtarı ikinci kez gönderilmez.
      const prior = seen.get(m.idempotencyKey);
      if (prior) return { id: prior };
      const id = `mem-${mailer.sent.length + 1}`;
      seen.set(m.idempotencyKey, id);
      mailer.sent.push(m);
      return { id };
    },
  };
  return mailer;
}

let cached: Mailer | null = null;
export function getMailer(): Mailer {
  if (cached) return cached;
  // Panele yapıştırılırken araya giren boşluk/satır sonu, Authorization başlığını bozup gönderimi düşürür.
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (key && from) cached = createResendMailer(key, from);
  else if (process.env.NODE_ENV === "production") cached = createDisabledMailer();
  else cached = createSinkMailer();
  return cached;
}

/** E-posta bağlantılarında kullanılan site kökü. Production'da NEXT_PUBLIC_SITE_URL zorunlu. */
export function getSiteUrl(): string | null {
  const v = process.env.NEXT_PUBLIC_SITE_URL;
  if (v) return v.replace(/\/$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
}
