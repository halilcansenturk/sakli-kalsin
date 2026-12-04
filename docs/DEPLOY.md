# Dağıtım ve ortam rehberi

Bu belge production ve preview ortamlarının nasıl ayrıldığını, hangi ortam değişkenlerinin gerektiğini ve dış
servis (alan adı, Supabase, Resend, Turnstile, zamanlayıcı, AdSense) ayarlarını anlatır.

> **Onay kuralı:** Gerçek e-posta gönderimi, ücretli kaynak açma ve production deploy işlemleri yalnız ürün
> sahibinin açık onayıyla yapılır. Bu belge işlemleri tarif eder; hiçbiri otomatik çalışmaz.
> Sırlar, gerçek kişisel veriler ve servis anahtarları Git'e yazılmaz. Yalnız barındırma panelindeki
> ortam değişkenlerine ve yerelde Git dışı `.env.local` / `.env.production.local` dosyalarına girilir.

## 1. Ortamlar

| Ortam | Ne zaman | Veritabanı / depolama | E-posta | Reklam | Arama motoru |
|---|---|---|---|---|---|
| **Geliştirme** (`npm run dev`) | Yerel | PGlite `.data/pglite`, dosyalar `.data/storage` | Gönderilmez, `.data/mail-sink/` | Yer tutucu | — |
| **Preview** | Her dal/PR dağıtımı | **Ayrı** Supabase projesi (staging) | Ayrı Resend anahtarı; yalnız doğrulanmış test adresleri | Kapalı | `noindex` önerilir (bkz. 1.1) |
| **Production** | `main` dalı, onaylı deploy | Production Supabase projesi | Production Resend anahtarı | Bayrakla | Açık |

Kurallar:

- Preview **asla** production veritabanına, depolamasına veya e-posta anahtarına bağlanmaz. Sırlar da her ortamda
  ayrı üretilir. Preview'da üretilen bir token production'da geçmez, çünkü pepper'lar farklıdır.
- Vercel'de her değişken **Production** ve **Preview** kapsamına ayrı ayrı girilir. "All environments" seçmeyin.
- Preview'da da `NODE_ENV=production` olur. Bu yüzden zorunlu değişkenler preview için de zorunludur, yoksa sunucu açılmaz.
- `dev-test` kampanyası ve `DEV_CAMPAIGN_*` değişkenleri production build'de reddedilir. Preview'a da girilmez.
- Sahte veri gerçekmiş gibi gösterilmez. Preview istatistikleri staging veritabanındaki gerçek test kayıtlarıdır.

### 1.1 Preview'ın arama motoruna girmemesi

`robots.txt` ve `sitemap.xml` `NEXT_PUBLIC_SITE_URL`'den üretilir. Preview için şu iki yoldan biri seçilir:

- Vercel **Deployment Protection**'ı (Vercel Authentication) preview için açık tutun. Önerilen yol budur; preview'a yalnız ekip girer.
- Preview'ı herkese açık tutacaksanız `NEXT_PUBLIC_SITE_URL`'i preview adresine verin. Yine de dizine
  eklenmemesi için koruma önerilir.

## 2. Ortam değişkenleri

`npm run check:env` aşağıdaki kuralları denetler. Değerleri yazdırmaz; yalnız değişken adını ve sorunu söyler.

```bash
npm run check:env                                   # mevcut süreç ortamı (Vercel build adımında)
npm run check:env -- --file .env.production.local   # yerel dosyadan (Git dışı)
npm run check:env -- --target preview
```

Hata varsa çıkış kodu 1 olur. Vercel'de build komutunu `npm run check:env && npm run build` yaparsanız eksik
ayarlı bir sürüm yayına çıkmaz. Hedef, `VERCEL_ENV=preview` ise otomatik olarak preview seçilir.

| Değişken | Zorunlu | Kapsam | Açıklama |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | ✔ | Ortama özel | `https://alanadi` (yol yok). E-posta bağlantıları, OG kartı, sitemap. Build'e gömülür; değişince yeniden deploy gerekir. |
| `CAMPAIGN_KEY` | — | İkisi | Boş ya da `new-year-2027`. |
| `DATABASE_URL` | ✔ | Ortama özel | Supabase **Transaction pooler** (port 6543) adresi. |
| `OWNER_TOKEN_PEPPER` | ✔ | Ortama özel | ≥32 karakter rastgele. **Değişirse tüm sahip bağlantıları geçersiz olur.** |
| `SENDER_TOKEN_PEPPER` | ✔ | Ortama özel | ≥32. **Değişirse tüm gönderen düzenleme bağlantıları geçersiz olur.** |
| `SESSION_SECRET` | ✔ | Ortama özel | ≥32. Oturumlar, e-posta token/arama özetleri, bot geçişi ve **yönetici TOTP anahtarlarının şifrelenmesi**. Değişirse bkz. 10. |
| `CRON_SECRET` | ✔ | Ortama özel | ≥32. Zamanlayıcı uçlarının `Bearer` sırrı. Yoksa uçlar 404 döner ve 90 günlük silme çalışmaz. |
| `SUPABASE_URL` | ✔ | Ortama özel | `https://<proje>.supabase.co`. CSP `connect-src`'ye build anında eklenir. |
| `SUPABASE_SERVICE_ROLE_KEY` | ✔ | Ortama özel | Yalnız sunucuda kullanılır. **Asla `NEXT_PUBLIC_` önekiyle girilmez.** |
| `RESEND_API_KEY` | ✔ | Ortama özel | `re_…`. Production'da yoksa e-postalar kuyrukta bekler. |
| `MAIL_FROM` | ✔ | İkisi | `Saklı Kalsın <bildirim@alanadi>`. Alan adı Resend'de doğrulanmış olmalı. |
| `RESEND_WEBHOOK_SECRET` | önerilir | Ortama özel | `whsec_…`. Yoksa geri dönen ve şikâyet edilen adresler işaretlenmez. |
| `BOT_CHALLENGE_SECRET` | ✔ | Ortama özel | Turnstile gizli anahtarı. Production'da yoksa kutu oluşturma ve hatıra gönderme reddedilir. |
| `NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY` | ✔ | Ortama özel | Turnstile site anahtarı (herkese açık). |
| `LEGAL_CONTROLLER_NAME` | ✔ | İkisi | Veri sorumlusunun adı veya unvanı. Yoksa yasal sayfalar "henüz belirlenmedi" yazar. |
| `SUPPORT_EMAIL` | ✔ | İkisi | Destek ve veri talepleri adresi. |
| `YOUTUBE_API_KEY` | önerilir | Ortama özel | Yoksa şarkı arama kapalıdır; bağlantı yapıştırma çalışır. |
| `YOUTUBE_DAILY_SEARCH_LIMIT` | — | İkisi | Varsayılan 90. Pozitif tam sayı. |
| `BOX_MAX_MEMORIES` / `BOX_MAX_AUDIO` / `BOX_MAX_PHOTOS` | — | İkisi | Kutu başı sınırlar. Varsayılanlar 100 / 20 / 20. |
| `ADMIN_BOOTSTRAP_TOKEN` | geçici | Ortama özel | ≥32. Yalnız ilk süper yöneticiyi kurmak için kullanılır, **kurulumdan sonra silinir** (bkz. 7). |
| `ADS_ENABLED` | — | Production | `true` / `false`. Preview'da `false`. |
| `NEXT_PUBLIC_ADSENSE_CLIENT_ID` / `_HOME_SLOT` / `_SUCCESS_SLOT` | reklam açıksa | Production | `ca-pub-…` ve sayısal slot kimlikleri. |
| `NEXT_TELEMETRY_DISABLED` | — | İkisi | `1`. |

Sır üretmek için (her değişkene ayrı çalıştırın):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

`NEXT_PUBLIC_` ile başlayan her şey tarayıcıya gönderilir. Denetim betiği bu önekle başlayıp adında
SECRET, PEPPER, TOKEN, API_KEY gibi ifadeler geçen değişkenleri hata sayar.

## 3. Barındırma (Vercel)

1. Projeyi Git deposuna bağlayın. Production dalı `main` olsun.
2. **Framework:** Next.js. **Node:** 22.x. **Build:** `npm run check:env && npm run build`.
3. Bölüm 2'deki değişkenleri Production ve Preview kapsamlarına ayrı ayrı girin.
4. Function bölgesini veritabanına yakın seçin: Frankfurt (`fra1`), Supabase `eu-central-1` ile aynı bölge.
5. Preview için Deployment Protection'ı açık tutun.
6. **Plan ve şartlar:** Vercel Hobby planı kişisel ve ticari olmayan kullanım içindir. Reklam gösterilecekse
   proje ticari sayılabilir. Bu durumda **ücretli plan gerekir ve bu ürün sahibinin kararıdır.** Güncel şartları
   ve limitleri (cron sıklığı, function süresi, bant genişliği) yayın öncesi doğrulayın.

## 4. Veritabanı ve depolama (Supabase)

Her ortam (preview/staging ve production) için **ayrı proje** açılır.

1. Bölge: Frankfurt `eu-central-1`.
2. **Veritabanı:** Project Settings → Database → Connection string → **Transaction pooler** (6543). Bu adres `DATABASE_URL` olur.
3. **Migration:** `DATABASE_URL=... npm run db:migrate`. Uygulanan dosyalar `schema_migrations`'a yazılır ve tekrar
   çalıştırmak güvenlidir. Production migration'ı **deploy'dan önce** ve onayla çalıştırılır. Migration'lar
   geriye uyumlu yazılır (yalnız ekleme), böylece eski sürüm yeni şemayla çalışmaya devam eder.
4. **Depolama:** Storage → New bucket → adı `memory-media`, **Public: kapalı (private)**. Dosyalara yalnız
   sunucu service role ile erişir. İstemci yalnız kısa ömürlü imzalı yükleme adresi alır. Dosyalar kullanıcıya
   kendi uygulamamızın `no-store` proxy'si üzerinden verilir.
5. Service role anahtarı yalnız `SUPABASE_SERVICE_ROLE_KEY` olarak sunucu ortamına girilir.
6. **Yedek:** Supabase planının yedek saklama süresini doğrulayın. Gizlilik metni silinen verinin yedeklerden
   "en geç 30 gün" içinde düştüğünü söyler; plan farklıysa metin güncellenir.

## 5. Alan adı ve e-posta (Resend)

### 5.1 Alan adı

1. Alan adını Vercel projesine ekleyin (apex + `www` yönlendirmesi). HTTPS sertifikası otomatik alınır.
2. `NEXT_PUBLIC_SITE_URL`'i bu adrese verin ve yeniden deploy edin.

### 5.2 E-posta gönderici

Gönderim için bir alt alan adı önerilir, ör. `mail.alanadi`. Böylece ana alan adının itibarı ayrı kalır.

1. Resend → Domains → alt alan adını ekleyin. Bölge olarak AB seçeneği varsa seçin.
2. Resend'in verdiği DNS kayıtlarını alan adı sağlayıcısına girin:
   - **SPF:** Resend'in verdiği `TXT` / `MX` kayıtları (gönderim alt alanı için).
   - **DKIM:** Resend'in verdiği `TXT` kaydı (`resend._domainkey…`).
   - **DMARC:** Kök alan adında `TXT _dmarc` kaydı. Başlangıç için `v=DMARC1; p=none; rua=mailto:<rapor-adresi>`
     kullanın, birkaç hafta raporları izledikten sonra `p=quarantine`'e geçin.
3. Alan adı **Verified** olduktan sonra API anahtarını oluşturun. "Sending access" yetkisi ve yalnız bu alan adı yeterlidir.
   Anahtarı `RESEND_API_KEY` olarak girin.
4. `MAIL_FROM`'u bu alan adından verin. Denetim betiği gönderen alan adı ile site alan adı uyuşmazsa uyarır.
5. **Webhook:** Resend → Webhooks → `https://alanadi/api/email/webhook`. Olaylar: `email.bounced`,
   `email.complained`. Gösterilen imza sırrını `RESEND_WEBHOOK_SECRET` olarak girin.
6. Production'da ilk gerçek gönderimi **onayla** yapın: kendi doğrulanmış adresinize bir kutu açıp doğrulama e-postası isteyin.

E-posta isteğe bağlıdır. Servis çökse de kutular 1 Ocak'ta zamanında açılır ve e-postalar kuyrukta bekler.

## 6. Zamanlayıcı (cron)

| Uç | İş | Önerilen sıklık |
|---|---|---|
| `GET /api/cron/reminders` | E-posta kuyruğu ve silme uyarılarının planlanması | 5 dakikada bir. Açılış gecesi yoğun olur. |
| `GET /api/cron/cleanup` | Süresi dolan yükleme/token/oturum, sahipsiz medya, 90 gün sonunda kutu silme | Günde bir |

Her iki uç `Authorization: Bearer $CRON_SECRET` ister. Tekrar çağırmak güvenlidir. Son çalışmalar
`cron_heartbeats` tablosunda tutulur ve yönetici panelinde görünür.

**Karar ürün sahibinde.** Seçenekler:

- **Vercel Cron (Pro):** `vercel.json` içine iki iş eklenir. `CRON_SECRET` tanımlıysa Vercel başlığı kendisi ekler.
- **Vercel Hobby + harici zamanlayıcı:** Hobby'de cron günde en fazla bir kez çalışır. 5 dakikalık iş için harici bir
  zamanlayıcı (ör. GitHub Actions `schedule`, cron-job.org) `Authorization` başlığıyla çağırır. Sır,
  zamanlayıcının gizli değişkenine girilir.
- **Supabase `pg_cron` + `pg_net`:** Veritabanından HTTP çağrısı yapılır. Sır veritabanında saklanır; Vault kullanılmalıdır.

Seçim yapılınca ilgili yapılandırma eklenir. Şu an depoda `vercel.json` yoktur.

## 7. İlk yönetici hesabı

1. Production'a geçici olarak `ADMIN_BOOTSTRAP_TOKEN` girin (≥32 rastgele) ve deploy edin.
2. `https://alanadi/admin/setup#t=<jeton>` adresini açın. Jeton URL parçasında taşınır ve sunucu loglarına düşmez.
3. Şifre belirleyin, authenticator uygulamasına TOTP anahtarını ekleyin ve ilk kodu girin.
4. **Hemen sonra** `ADMIN_BOOTSTRAP_TOKEN`'ı silip yeniden deploy edin. İlk hesap açıldıktan sonra bu jeton zaten
   reddedilir; silmek ek güvencedir. Sonraki yöneticiler panelden davetle eklenir.

## 8. Bot koruması (Cloudflare Turnstile)

1. Cloudflare → Turnstile → Add site. Production alan adını ekleyin; preview için ayrı bir site kaydı açın
   veya preview alan adını hostname listesine ekleyin.
2. Widget modu **Managed** olsun.
3. Site anahtarını `NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY`, gizli anahtarı `BOT_CHALLENGE_SECRET` olarak girin.

## 9. Reklam (AdSense) — onay sonrası

Varsayılan kapalıdır. Hesap onaylanınca:

1. AdSense → Gizlilik ve mesajlaşma: AB/BK için Google sertifikalı CMP mesajını yayınlayın.
2. Ana sayfa için bir reklam birimi oluşturun. Kimlikleri production'a girin ve `ADS_ENABLED=true` yapın.
3. `https://alanadi/ads.txt` adresinin yayıncı satırını gösterdiğini doğrulayın.

## 10. Sır yenileme

| Sır | Yenilenince etkisi | Ne zaman |
|---|---|---|
| `SESSION_SECRET` | Tüm oturumlar düşer; bekleyen e-posta bağlantıları geçersizleşir; kayıtlı adreslerin arama özeti uyuşmaz (e-postayla erişim kurtarma çalışmaz); **yöneticilerin TOTP anahtarları çözülemez**, tüm yöneticiler yeniden kurulum gerektirir | Yalnız kesin sızmada; öncesinde yeniden şifreleme betiği yazılmalı (henüz yok) |
| `OWNER_TOKEN_PEPPER` / `SENDER_TOKEN_PEPPER` | **Tüm gizli bağlantılar kalıcı olarak geçersizleşir** | Yalnız zorunlu bir sızmada, kampanya öncesinde |
| `CRON_SECRET` | Zamanlayıcıdaki değer de güncellenmeli | Sızma şüphesinde |
| `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `BOT_CHALLENGE_SECRET`, `RESEND_WEBHOOK_SECRET` | Önce sağlayıcıda yeni anahtar oluşturulur, ortama girilip deploy edilir, sonra eski anahtar iptal edilir | Sızma şüphesinde, ekip değişikliğinde |

## 11. Yayın öncesi kontrol listesi

- [ ] `npm run check` ve `npm run build` yerelde temiz.
- [ ] Production ortamında `npm run check:env` hata vermiyor.
- [ ] Production migration'ları uygulandı (`npm run db:migrate`, onaylı).
- [ ] `memory-media` bucket'ı private.
- [ ] Resend alan adı Verified; SPF, DKIM ve DMARC geçiyor; webhook tanımlı.
- [ ] Turnstile alan adları doğru.
- [ ] Zamanlayıcı kararı verildi ve iki uç düzenli çalışıyor (`cron_heartbeats`).
- [ ] İlk süper yönetici kuruldu ve `ADMIN_BOOTSTRAP_TOKEN` silindi.
- [ ] Yasal metinler hukukçu tarafından gözden geçirildi; `LEGAL_CONTROLLER_NAME` ve `SUPPORT_EMAIL` girildi.
- [ ] Canlı alan adında X ve WhatsApp önizleme kartı denendi.
- [ ] Production deploy için ürün sahibinin onayı alındı.
