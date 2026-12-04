import "server-only";
import type { Locale } from "@/lib/i18n/config";
import { brand } from "@/lib/brand";

/**
 * E-posta şablonları (HTML + düz metin, TR/EN). Tek CTA, sade marka görünümü.
 * İçerikte hatıralar, gönderen adları, dosyalar veya kalıcı sahip tokenı ASLA yer almaz.
 */
export type MailContent = { subject: string; html: string; text: string };

type Parts = {
  subject: string;
  preheader: string;
  paragraphs: string[];
  cta: string;
  url: string;
  footer: string[];
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function render(p: Parts, locale: Locale): MailContent {
  const html = `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:#121c24;color:#fff5e6;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(p.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#121c24;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#1d2b35;border:1px solid #43515a;border-radius:20px;">
<tr><td style="padding:32px 28px 8px;font-family:Georgia,serif;font-size:24px;color:#fff5e6;">${esc(brand.wordmark.replace(/\.$/, ""))}<span style="color:#feda75;">.</span></td></tr>
<tr><td style="padding:8px 28px 0;font-size:16px;line-height:1.6;color:#fff5e6;">
${p.paragraphs.map((x) => `<p style="margin:0 0 14px;">${esc(x).replace(/\n/g, "<br>")}</p>`).join("\n")}
</td></tr>
<tr><td style="padding:12px 28px 28px;">
<a href="${esc(p.url)}" style="display:inline-block;background:#feda75;color:#121c24;text-decoration:none;font-weight:700;font-size:16px;padding:14px 24px;border-radius:14px;">${esc(p.cta)}</a>
</td></tr>
<tr><td style="padding:0 28px 28px;font-size:12px;line-height:1.5;color:#c2ccd0;">
${p.footer.map((x) => `<p style="margin:0 0 8px;">${x}</p>`).join("\n")}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = [...p.paragraphs, "", `${p.cta}: ${p.url}`, "", ...p.footer.map(stripTags)].join("\n");
  return { subject: p.subject, html, text };
}

const stripTags = (s: string) => s.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2: $1").replace(/<[^>]+>/g, "");

export function verifyEmail(locale: Locale, url: string): MailContent {
  return locale === "en"
    ? render(
        {
          subject: "Saklı Kalsın — Confirm your email",
          preheader: "One click to get a note when your memory box opens.",
          paragraphs: [
            "Hi!",
            "You added this address to your memory box. Confirm it and we'll send you a short note when your box opens on 1 January 2027.",
            "The link is valid for 24 hours and works once. If this wasn't you, just ignore this email; nothing will be sent again.",
          ],
          cta: "Confirm my email",
          url,
          footer: ["Your email is never shared with your friends or shown anywhere public."],
        },
        locale,
      )
    : render(
        {
          subject: "Saklı Kalsın — E-postanı doğrula",
          preheader: "Kutun açıldığında haber vermemiz için tek tık yeterli.",
          paragraphs: [
            "Merhaba!",
            "Bu adresi hatıra kutuna ekledin. Doğrularsan kutun 1 Ocak 2027'de açıldığında sana kısa bir not göndereceğiz.",
            "Bağlantı 24 saat geçerli ve tek kullanımlık. Bu sen değilsen bu e-postayı yok say; tekrar bir şey gönderilmez.",
          ],
          cta: "E-postamı doğrula",
          url,
          footer: ["E-posta adresin arkadaşlarınla paylaşılmaz ve hiçbir yerde herkese açık gösterilmez."],
        },
        locale,
      );
}

export function recoverAccess(locale: Locale, url: string): MailContent {
  return locale === "en"
    ? render(
        {
          subject: "Saklı Kalsın — Your sign-in link",
          preheader: "A one-time link to get back into your memory box.",
          paragraphs: [
            "Someone asked for a link to get back into the memory box connected to this address.",
            "The link is valid for 30 minutes and works once. If it wasn't you, ignore this email; your box stays safe.",
          ],
          cta: "Open my box",
          url,
          footer: ["Never forward this email: whoever opens the link can manage your box."],
        },
        locale,
      )
    : render(
        {
          subject: "Saklı Kalsın — Giriş bağlantın",
          preheader: "Hatıra kutuna yeniden girmen için tek kullanımlık bağlantı.",
          paragraphs: [
            "Bu adrese bağlı hatıra kutuna yeniden girmek için bir bağlantı istendi.",
            "Bağlantı 30 dakika geçerli ve tek kullanımlık. Bu sen değilsen e-postayı yok say; kutun güvende kalır.",
          ],
          cta: "Kutumu aç",
          url,
          footer: ["Bu e-postayı kimseye iletme: bağlantıyı açan kişi kutunu yönetebilir."],
        },
        locale,
      );
}

export function unlockReminder(locale: Locale, url: string, unsubscribeUrl: string): MailContent {
  return locale === "en"
    ? render(
        {
          subject: "Saklı Kalsın — It's time. 🤎",
          preheader: "Your memory box is open.",
          paragraphs: [
            "Happy New Year!",
            "Last year you asked the people you love to leave you a memory. Maybe a song, maybe a few sentences, maybe a voice you'll want to hear again years from now...",
            "No more waiting. Your memory box is open.",
            "May the new year bring you lovely memories.",
            "With love,\nsaklı kalsın.",
          ],
          cta: "Discover your memories",
          url,
          footer: [
            "Emails may arrive gradually after midnight; your box opened right on time.",
            `Don't want these notes? <a href="${esc(unsubscribeUrl)}" style="color:#c2ccd0;">Turn off reminders</a>`,
          ],
        },
        locale,
      )
    : render(
        {
          subject: "Saklı Kalsın — Artık zamanı geldi. 🤎",
          preheader: "Hatıra kutun açıldı.",
          paragraphs: [
            "Mutlu yıllar!",
            "Geçtiğimiz yıl sevdiklerinden sana bir hatıra bırakmalarını istemiştin. Belki bir şarkı, belki birkaç cümle, belki yıllar sonra yeniden duymak isteyeceğin bir ses...",
            "Artık beklemene gerek yok. Hatıra kutun açıldı.",
            "Yeni yıl sana güzel hatıralar getirsin.",
            "Sevgiler,\nsaklı kalsın.",
          ],
          cta: "Hatıralarını keşfet",
          url,
          footer: [
            "E-postalar gece yarısından sonra kademeli ulaşabilir; kutun tam vaktinde açıldı.",
            `Bu notları almak istemiyor musun? <a href="${esc(unsubscribeUrl)}" style="color:#c2ccd0;">Hatırlatmaları kapat</a>`,
          ],
        },
        locale,
      );
}

/** Saklama süresi dolmadan önceki tek uyarı. `deleteAt` silinme anıdır; gösterilen gün bir önceki gündür. */
export function deletionWarning(locale: Locale, url: string, deleteAt: string, unsubscribeUrl: string): MailContent {
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(
    new Date(Date.parse(deleteAt) - 1),
  );
  return locale === "en"
    ? render(
        {
          subject: "Saklı Kalsın — Your memory box will be deleted soon",
          preheader: `Download your memories before the end of ${date}.`,
          paragraphs: [
            `As promised when you created it, your memory box will be permanently deleted from our site at the end of ${date}.`,
            "If you'd like to keep the letters, songs, voices and photos, open your box and download everything as a single ZIP file. It's free.",
            "After that date we can't recover anything.",
          ],
          cta: "Open my box",
          url,
          footer: [`Don't want these notes? <a href="${esc(unsubscribeUrl)}" style="color:#c2ccd0;">Turn off reminders</a>`],
        },
        locale,
      )
    : render(
        {
          subject: "Saklı Kalsın — Hatıra kutun yakında silinecek",
          preheader: `Hatıralarını ${date} sonuna kadar indir.`,
          paragraphs: [
            `Kutunu oluştururken söylediğimiz gibi, hatıra kutun ${date} gününün sonunda sitemizden kalıcı olarak silinecek.`,
            "Yazıları, şarkıları, sesleri ve fotoğrafları saklamak istersen kutunu aç ve hepsini tek bir ZIP dosyası olarak indir. Ücretsiz.",
            "Bu tarihten sonra hiçbir şeyi geri getiremeyiz.",
          ],
          cta: "Kutumu aç",
          url,
          footer: [`Bu notları almak istemiyor musun? <a href="${esc(unsubscribeUrl)}" style="color:#c2ccd0;">Hatırlatmaları kapat</a>`],
        },
        locale,
      );
}
