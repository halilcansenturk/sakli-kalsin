// Production ortam değişkeni kuralları (Faz 6 — dağıtım hazırlığı).
// Saf fonksiyon: yalnız değişken ADLARINI ve sorunun ne olduğunu döndürür; DEĞER asla döndürülmez/yazdırılmaz.
// Kaynak koddaki gerçek davranışla uyumlu tutulmalı (secrets.ts, cron.ts, bot.ts, mail.ts, storage.ts,
// legal/config.ts, ads/config.ts, seo/site.ts). Kural değişirse src/tests/env-check.test.ts de güncellenir.

/** @typedef {{ level: "error" | "warn", name: string, message: string }} Finding */

const SECRET_MIN = 32;
const has = (v) => typeof v === "string" && v.trim().length > 0;
const posInt = (v) => /^\d+$/.test(v ?? "") && Number(v) > 0;

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ target?: "production" | "preview" }} [opts]
 * @returns {Finding[]}
 */
export function checkEnv(env, opts = {}) {
  const target = opts.target ?? "production";
  /** @type {Finding[]} */
  const out = [];
  const err = (name, message) => out.push({ level: "error", name, message });
  const warn = (name, message) => out.push({ level: "warn", name, message });

  // --- Site adresi ---
  let siteHost = null;
  if (!has(env.NEXT_PUBLIC_SITE_URL)) err("NEXT_PUBLIC_SITE_URL", "tanımlı değil (e-posta bağlantıları, paylaşım kartı, sitemap çalışmaz)");
  else {
    try {
      const u = new URL(env.NEXT_PUBLIC_SITE_URL.trim());
      siteHost = u.hostname;
      if (u.protocol !== "https:") err("NEXT_PUBLIC_SITE_URL", "https:// ile başlamalı");
      if (["localhost", "127.0.0.1"].includes(u.hostname)) err("NEXT_PUBLIC_SITE_URL", "yerel adres olamaz");
      if (u.pathname !== "/" || u.search || u.hash) err("NEXT_PUBLIC_SITE_URL", "yalnız kök adres olmalı (yol/sorgu olmadan)");
      if (target === "production" && u.hostname.endsWith(".vercel.app")) warn("NEXT_PUBLIC_SITE_URL", "production'da gerçek alan adı beklenir (*.vercel.app)");
    } catch {
      err("NEXT_PUBLIC_SITE_URL", "geçerli bir URL değil");
    }
  }

  // --- Kampanya ---
  const key = env.CAMPAIGN_KEY?.trim();
  if (key && key !== "new-year-2027") err("CAMPAIGN_KEY", "production'da yalnız new-year-2027 (ya da boş) olabilir");
  for (const n of ["DEV_CAMPAIGN_UNLOCK_AT", "DEV_CAMPAIGN_DELETE_AT"]) if (has(env[n])) warn(n, "yalnız geliştirme içindir; production/preview ortamından kaldırın");

  // --- Veritabanı ---
  if (!has(env.DATABASE_URL)) err("DATABASE_URL", "tanımlı değil (production PGlite kullanmaz, uygulama açılmaz)");
  else if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) err("DATABASE_URL", "postgres:// ya da postgresql:// ile başlamalı");
  else if (["localhost", "127.0.0.1"].includes(hostOf(env.DATABASE_URL) ?? "")) err("DATABASE_URL", "yerel veritabanını gösteriyor");

  // --- Sırlar ---
  const secretNames = ["OWNER_TOKEN_PEPPER", "SENDER_TOKEN_PEPPER", "SESSION_SECRET", "CRON_SECRET"];
  for (const n of secretNames) {
    if (!has(env[n])) err(n, n === "CRON_SECRET" ? "tanımlı değil (temizlik/hatırlatma zamanlayıcı uçları kapalı kalır; 90 günlük silme çalışmaz)" : "tanımlı değil (uygulama açılmaz)");
    else if (env[n].length < SECRET_MIN) err(n, `en az ${SECRET_MIN} karakter olmalı`);
  }
  const allSecrets = [...secretNames, "ADMIN_BOOTSTRAP_TOKEN"].filter((n) => has(env[n]));
  const seen = new Map();
  for (const n of allSecrets) {
    if (seen.has(env[n])) err(n, `${seen.get(env[n])} ile aynı değer; her sır ayrı üretilmeli`);
    else seen.set(env[n], n);
  }

  // --- Özel dosya deposu: Cloudflare R2 (önerilen) ya da Supabase Storage ---
  const R2 = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"];
  if (R2.some((n) => has(env[n]))) {
    // Yarım R2 ayarı sessizce Supabase'e düşmesin: hepsi birden gerekir.
    for (const n of R2) if (!has(env[n])) err(n, "tanımlı değil (R2 ayarı yarım; dosya deposu açılmaz)");
    if (has(env.R2_ACCOUNT_ID) && !/^[0-9a-f]{32}$/.test(env.R2_ACCOUNT_ID.trim())) warn("R2_ACCOUNT_ID", "beklenen biçim 32 karakterlik onaltılık hesap kimliği");
    if (has(env.R2_BUCKET) && !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(env.R2_BUCKET.trim())) err("R2_BUCKET", "geçersiz kova adı");
  } else {
    if (!has(env.SUPABASE_URL)) err("SUPABASE_URL", "tanımlı değil (dosya deposu yok: R2_* ya da Supabase Storage gerekir)");
    else if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(env.SUPABASE_URL.trim())) warn("SUPABASE_URL", "beklenen biçim https://<proje>.supabase.co");
    if (!has(env.SUPABASE_SERVICE_ROLE_KEY)) err("SUPABASE_SERVICE_ROLE_KEY", "tanımlı değil");
  }

  // --- E-posta (Resend) ---
  if (!has(env.RESEND_API_KEY) || !has(env.MAIL_FROM)) {
    for (const n of ["RESEND_API_KEY", "MAIL_FROM"])
      if (!has(env[n])) err(n, "tanımlı değil (production'da e-posta kapalı kalır: doğrulama, kurtarma, hatırlatma gitmez)");
  } else {
    if (!env.RESEND_API_KEY.startsWith("re_")) warn("RESEND_API_KEY", "Resend anahtarları re_ ile başlar");
    const m = env.MAIL_FROM.match(/<?([^\s<>@]+)@([^\s<>@]+)>?\s*$/);
    if (!m) err("MAIL_FROM", "geçerli bir gönderen değil (ör. Saklı Kalsın <bildirim@alanadi>)");
    else if (siteHost && !(siteHost === m[2] || siteHost.endsWith(`.${m[2]}`) || m[2].endsWith(`.${siteHost.replace(/^www\./, "")}`)))
      warn("MAIL_FROM", "gönderen alan adı site alan adıyla uyuşmuyor (SPF/DKIM doğrulanmış alan adı kullanın)");
  }
  if (!has(env.RESEND_WEBHOOK_SECRET)) warn("RESEND_WEBHOOK_SECRET", "tanımlı değil (geri dönen/şikâyet edilen adresler işaretlenmez)");
  else if (!env.RESEND_WEBHOOK_SECRET.startsWith("whsec_")) warn("RESEND_WEBHOOK_SECRET", "Resend webhook sırrı whsec_ ile başlar");

  // --- Bot koruması (Turnstile) — production'da zorunlu ---
  if (!has(env.BOT_CHALLENGE_SECRET)) err("BOT_CHALLENGE_SECRET", "tanımlı değil (production'da kutu oluşturma ve hatıra gönderme reddedilir)");
  if (!has(env.NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY)) err("NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY", "tanımlı değil (form doğrulama aracı görünmez)");

  // --- Yasal ---
  if (!has(env.LEGAL_CONTROLLER_NAME)) err("LEGAL_CONTROLLER_NAME", "tanımlı değil (yasal sayfalarda veri sorumlusu 'henüz belirlenmedi' görünür)");
  else if (env.LEGAL_CONTROLLER_NAME.trim().length > 120) err("LEGAL_CONTROLLER_NAME", "en fazla 120 karakter");
  if (!has(env.SUPPORT_EMAIL)) err("SUPPORT_EMAIL", "tanımlı değil (veri talepleri için iletişim adresi görünmez)");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.SUPPORT_EMAIL.trim())) err("SUPPORT_EMAIL", "geçerli bir e-posta değil");

  // --- İsteğe bağlı özellikler ---
  for (const n of ["BOX_MAX_MEMORIES", "BOX_MAX_AUDIO", "BOX_MAX_PHOTOS"]) if (has(env[n]) && !posInt(env[n])) err(n, "pozitif tam sayı olmalı");
  if (has(env.ADMIN_BOOTSTRAP_TOKEN)) {
    if (env.ADMIN_BOOTSTRAP_TOKEN.length < SECRET_MIN) err("ADMIN_BOOTSTRAP_TOKEN", `en az ${SECRET_MIN} karakter olmalı`);
    warn("ADMIN_BOOTSTRAP_TOKEN", "ilk süper yönetici kurulduktan sonra kaldırın");
  }

  // --- Reklam ---
  if (env.ADS_ENABLED === "true") {
    if (target === "preview") warn("ADS_ENABLED", "preview ortamında reklam açık; kapalı tutulması önerilir");
    if (!/^ca-pub-\d{10,20}$/.test(env.NEXT_PUBLIC_ADSENSE_CLIENT_ID ?? "")) err("NEXT_PUBLIC_ADSENSE_CLIENT_ID", "ADS_ENABLED=true iken geçerli ca-pub-… kimliği gerekli");
    if (!/^\d{6,20}$/.test(env.NEXT_PUBLIC_ADSENSE_HOME_SLOT ?? "")) err("NEXT_PUBLIC_ADSENSE_HOME_SLOT", "ADS_ENABLED=true iken geçerli slot kimliği gerekli");
  } else if (has(env.ADS_ENABLED) && env.ADS_ENABLED !== "false") warn("ADS_ENABLED", "yalnız true ya da false olabilir");

  // --- Tarayıcıya sızan sır ---
  for (const n of Object.keys(env)) {
    if (!n.startsWith("NEXT_PUBLIC_") || n === "NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY") continue;
    if (/SECRET|PEPPER|SERVICE_ROLE|PASSWORD|TOKEN|PRIVATE|API_KEY/.test(n)) err(n, "NEXT_PUBLIC_ ile başlayan değişken tarayıcıya gönderilir; sır burada tutulamaz");
  }

  return out;
}
