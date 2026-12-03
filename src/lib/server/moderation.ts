import "server-only";
import type { Ctx } from "./context";
import type { Queryable } from "./db";

/**
 * Otomatik risk işaretlemesi (Bölüm 11). İçeriği ENGELLEMEZ; yalnız yönetici inceleme kuyruğuna
 * "system" şikâyeti açar. Açık şikâyetli hatıra herkese açık sayfada görünmez; kutu sahibi görür.
 * Kurallar açıklanabilir ve dar tutuldu (yanlış pozitif inceleme kuyruğunda ayıklanır):
 * - Kişisel veri ifşası (doxxing): telefon numarası, e-posta adresi, IBAN.
 * - Açık tehdit ifadeleri (TR/EN, normalize edilmiş).
 * Kelime listesi tek başına yeterli değildir; asıl güvence şikâyet + insan incelemesidir.
 */
export type RiskFlag = { reason: "doxxing" | "threat"; rule: string };

/** Küçük harf, Türkçe karakter sadeleştirme, aksan ve tekrar eden harf temizliği, ayraçları boşluğa çevirme. */
export function normalizeForRules(text: string): string {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[ıİ]/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`]/g, "") // "I'll" → "ill"
    .replace(/[0@]/g, (c) => (c === "0" ? "o" : "a"))
    .replace(/(.)\1+/g, "$1") // "ÖLDÜRECEĞİİİM" → "oldurecegim" (kural listesi de aynı biçimde normalleşir)
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const THREATS = [
  "seni oldurecegim", "seni olduruecegim", "seni olduririm", "oldururum seni", "seni gebertecegim", "geberteceğim",
  "seni bulacagim", "evini biliyorum", "adresini biliyorum", "kafani keserim",
  "i will kill you", "ill kill you", "i am going to kill you", "im going to kill you", "i know where you live",
].map(normalizeForRules);

// Türkiye cep (05xx… / +90 5xx…) veya uluslararası (+ ülke kodu) numara. Tarih/saat gibi rakam
// dizileri yanlışlıkla eşleşmesin diye genel "10 rakam" kuralı kullanılmaz.
const PHONE = /(?:(?:\+|00)90[\s.-]?|\b0)?5\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b|\+(?!90)\d{1,3}[\s.-]?\d{2,4}(?:[\s.-]?\d{2,4}){2,4}\b/;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const IBAN = /\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/i;

export function riskFlags(...texts: (string | null | undefined)[]): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const raw = texts.filter(Boolean).join("\n");
  if (!raw) return flags;
  if (PHONE.test(raw)) flags.push({ reason: "doxxing", rule: "phone" });
  if (EMAIL.test(raw)) flags.push({ reason: "doxxing", rule: "email" });
  if (IBAN.test(raw)) flags.push({ reason: "doxxing", rule: "iban" });
  const norm = ` ${normalizeForRules(raw)} `;
  if (THREATS.some((t) => norm.includes(` ${t} `))) flags.push({ reason: "threat", rule: "threat_phrase" });
  return flags;
}

/** Bayrak varsa (hatıra başına tek açık) sistem şikâyeti açar. Tehdit öncelik 1, ifşa 2. */
export async function flagMemory(ctx: Ctx, q: Queryable, boxId: string, memoryId: string, texts: (string | null)[]) {
  const flags = riskFlags(...texts);
  if (!flags.length) return;
  const top = flags.find((f) => f.reason === "threat") ?? flags[0];
  await q.query(
    `insert into reports (box_id, memory_id, reporter_kind, reason, details, priority, created_at)
     values ($1, $2, 'system', $3, $4, $5, $6)
     on conflict (memory_id) where reporter_kind = 'system' and status in ('open', 'reviewing') do nothing`,
    [boxId, memoryId, top.reason, `auto:${flags.map((f) => f.rule).join(",")}`, top.reason === "threat" ? 1 : 2, ctx.now],
  );
}
