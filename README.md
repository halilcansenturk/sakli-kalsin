# Saklı Kalsın

> Zamanı geldiğinde aç.

2026 yıl sonu dijital hatıra kutusu. Üyeliksiz kutu oluşturma, arkadaşların hesapsız hatıra bırakması,
1 Ocak 2027 00.00 (TSİ) sunucu tarafı tarih kilidi. Tam şartname: [docs/PROJE_PLANI.md](docs/PROJE_PLANI.md).

## Durum

| Faz | Durum |
|---|---|
| 1 — Proje temeli ve görsel tasarım | ✅ Tamamlandı (Tropic Fresh fontu bekleniyor) |
| 2 — Kutu oluşturma, veritabanı, sahip erişimi | ✅ Tamamlandı (yerel; Supabase bağlantısı bekleniyor) |
| 3 — Şarkı ve özel medya | ✅ Tamamlandı (gerçek YouTube anahtarıyla arama testi bekliyor) |
| 4 — E-posta ve zamanlama | ✅ Kod tamam (Resend hesabı/alan adı ve cron kurulumu bekliyor; gerçek gönderim yapılmadı) |
| 5 — Açılış, herkese açma, ZIP, istatistik | ✅ Tamamlandı (herkese açık sayfadan şikâyet Faz 6'ya bırakıldı) |
| 6 — Paylaşım, güvenlik, yönetici, reklam | ✅ Kod ve belgeler tamam (6a–6e). AdSense onayı, küfür listesi genişletme ve maliyet alarmları dış servislere bağlı |
| 7 — Yayın öncesi ve lansman | 🟡 İzleme, sağlık kontrolü, kabul matrisi, kapasite ölçümü ve operasyon belgeleri tamam; cihaz testleri, dış servisler ve onaylı deploy bekliyor |

**Çalışanlar:** kutu oluşturma (iki bağlantı), public hatıra sayfası, yazı + şarkı bağlantısı gönderimi,
gizli düzenleme bağlantısı ve 5 düzenleme hakkı, sahip paneli (açılışa kadar yalnız sayılar), kabulü
kapatma, kutu/hatıra silme, gerçek istatistikler.
**Faz 3 ile eklenenler:** ses kaydı (≤ 60 sn, sunucuda gerçek süre ölçümü), fotoğraf (sunucuda yeniden
encode, EXIF/GPS temizliği, ≤ 1280 px), şarkı adı/sanatçı/not, YouTube ile site içi arama (anahtar gerekir).
Hatıra kartlarında açılış hareketleri (zarf açılır, plak kılıftan çıkar, kaset oturur, polaroid belirir)
ve bekleme ekranında yeni kabul edilen hatıranın kutuya düşmesi (45 sn'de bir yalnız adet yoklaması).
Açılıştan sonra kutu sahibi her hatırayı şikâyet edebilir (`POST /api/reports`; içerik kopyalanmaz).
**Henüz yok (bilerek):**
şikâyetleri inceleyen moderasyon paneli (Faz 6), rate limit / bot koruması (Faz 6), reklam.
**Faz 4 ile eklenenler:** isteğe bağlı e-posta doğrulama, sahip panelinde e-posta/hatırlatma ayarları,
doğrulanmış e-postayla erişim kurtarma, 1 Ocak hatırlatması (outbox + cron), tek tık abonelikten çıkma,
geri dönen/şikâyet eden adresleri bastırma.
**Faz 5 ile eklenenler:** 1 Ocak açılış sahnesi, türe göre filtre, sayı paylaşımı, kutuyu herkese
açma/tekrar gizleme, salt okunur herkese açık hatıra sayfası, ücretsiz ZIP indirme, istatistik önbelleği.

## Açılış, herkese açma ve ZIP (Faz 5)

- **Açılış sahnesi** (`components/box/Opening.tsx`): sunucu kilidi açtıktan sonra sahip paneli ilk kez
  yüklendiğinde bu tarayıcıda bir kez oynar (~4 sn; kapak kalkar, ışık yayılır). Atlanabilir (düğme / Esc),
  "Açılışı yeniden oynat" ile tekrar izlenir, `prefers-reduced-motion` açıksa oynamaz. Kilitliyken içerik
  zaten istemciye gelmediği için sahne kilidi açmaz; yalnız görseldir.
- **Herkese açma** (`lib/server/public-box.ts`): varsayılan gizli. Yalnız açılıştan sonra ve açık onay
  kutusuyla (`confirm: true`) açılır; gizlemek her zaman mümkündür. Herkese açık görünüm yalnız aktif,
  göndericisi izin vermiş ve şikâyet edilmemiş hatıraları gösterir; hatıra kimliği, izin bayrağı, e-posta
  dönmez. Sayfa `/h/[slug]/memories` (noindex), sayfalama `GET /api/public/memories` (no-store). Medya
  aynı `/api/media/[id]` üzerinden her istekte yeniden yetkilendirilir: gizleyince erişim anında kesilir.
- **ZIP** (`GET /api/owner/export?slug=`, `lib/server/export.ts`, fflate/MIT): yalnız sahip, yalnız
  açılıştan sonra. Kökte `Saklı Kalsın/` klasörü: `Beni Oku.txt`, `memories.json` ve her gönderen için
  bir klasör (`Hatıra.txt` = tarih, mektup, şarkı adı/sanatçı/bağlantı/not; yanında `Ses kaydı.*` ve
  `Fotoğraf.*`; aynı isimden birden fazlası `Hatıra 2.txt`; isimsizler `Anonim/`). Kökteki `Hatıra Albümü.html` tüm hatıraları internetsiz tek sayfada gösterir (betik ve dış kaynak yok, metin kaçışlı). Klasör adları
  Windows'ta yasak karakter ve ayrılmış adlardan arındırılır. Akış halinde üretilir; geçici dosya yazılmaz, yani
  silinmesi gereken arşiv kalıntısı oluşmaz. Kutu başına aynı anda 1, 10 dakikada en fazla 3 indirme
  (süreç içi sınır; çok sunuculu kurulumda Faz 6'da paylaşılan rate limit'e taşınacak).
- **İstatistikler**: her istekte kaynak tablolardan hesaplanır (ayrı sayaç yok, kayma olmaz); `/api/stats`
  15 sn süreç içi önbellek + `s-maxage=30` CDN önbelleği.

## Teknoloji

Next.js 16.5 (App Router, Cache Components, Turbopack) · React 19.3 · TypeScript (strict) ·
Tailwind CSS 4.3 · Zod 4 · Lucide · Vitest 5 · Supabase Postgres · Cloudflare R2 (medya). Sonraki: Resend, Playwright.

> Not: Bu Next.js sürümünün güncel dokümantasyonu `node_modules/next/dist/docs/` altındadır (bkz. `AGENTS.md`).

## Yerel kurulum

```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
```

`DATABASE_URL` boşsa geliştirme sunucusu `.data/pglite` altında gömülü Postgres (PGlite) kullanır ve
migration'ları otomatik uygular; sırlar boşsa `.data/dev-secrets.json` içinde üretilir. `.data/` Git'e girmez.
Production'da `DATABASE_URL` ve üç sır zorunludur; eksikse sunucu açılmaz.

### Supabase'e bağlanma (yapıldı: 6 Aralık 2026)

Proje `sakli-kalsin`, bölge **West EU (Ireland) `eu-west-1`**, ücretsiz plan, Data API kapalı.
Bağlantı bilgileri `.env.production.local` içinde (Git'e girmez; `npm run dev` bu dosyayı okumaz,
yerel geliştirme PGlite ile devam eder).

1. Connect → Direct → **Transaction pooler** (port 6543) adresi → `DATABASE_URL`.
2. Sırları üret: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` (her biri için ayrı).
3. `node --env-file=.env.production.local scripts/migrate.mjs` — `supabase/migrations/*.sql` dosyalarını
   uygular (tekrar çalıştırmak güvenli). 10 migration uygulandı; 30 tablonun hepsinde RLS açık.

### Dosya deposu: Cloudflare R2 (önerilen) ya da Supabase Storage

Fotoğraf ve sesler veritabanında değil, private bir kovada tutulur. Uygulama `R2_*` değişkenleri
tanımlıysa **Cloudflare R2**, yoksa **Supabase Storage** kullanır (`src/lib/server/storage.ts`).
R2 önerilir: ücretsiz planda 10 GB alan ve **ücretsiz indirme trafiği** (açılış gecesi medya trafiği
ücret çıkarmaz); Supabase ücretsiz planı 1 GB alan ve ~5 GB/ay trafik verir.

- R2 erişimi AWS SigV4 imzalı kısa ömürlü adreslerle yapılır (`src/lib/server/r2.ts`, SDK yok; imzalama
  AWS'nin belgelenmiş örneğiyle test edilir). Tarayıcı yükleme adresi içerik türü ve boyuna imzalıdır.
- **R2 kurulumu:**
  1. Cloudflare → R2 → kova oluştur: ad `memory-media`, konum ipucu **Western Europe (WEUR)**,
     herkese açık erişim **kapalı** (r2.dev ve özel alan adı bağlama yok).
  2. R2 → Manage API tokens → **Object Read & Write**, yalnız `memory-media` kovası → `R2_ACCESS_KEY_ID`,
     `R2_SECRET_ACCESS_KEY`. Hesap kimliği (32 karakter) → `R2_ACCOUNT_ID`.
  3. Kova → Settings → **CORS policy** (site adresini yaz; geliştirmede localhost da eklenebilir):
     ```json
     [{ "AllowedOrigins": ["https://ALAN-ADI"], "AllowedMethods": ["GET", "PUT"],
        "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
     ```
- **Supabase Storage** (yedek seçenek): private kova `memory-media`, 5 MB sınır, yalnız `audio/*`,
  `image/jpeg|png|webp` (6 Aralık 2026'da oluşturuldu ve denendi). Yeni `sb_secret_` anahtarları desteklenir.
- Hangi depo seçilirse seçilsin CSP (`next.config.ts`) depo kökenini img/media/connect kaynaklarına ekler;
  kutu sahibinin `/api/media` yönlendirmesi bu sayede çalışır.

Windows'ta Next telemetrisi `AppData` altına yazamıyorsa `NEXT_TELEMETRY_DISABLED=1` ortam değişkenini
ayarlayın (`.env.example` içinde de var; `next build` öncesinde kabukta tanımlı olması gerekir).

## Komutlar

| Komut | İş |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route tiplerini üretir + `tsc --noEmit` |
| `npm test` | Vitest birim testleri |
| `npm run check` | lint + typecheck + test |
| `npm run build` | Production build |
| `npm run db:migrate` | `DATABASE_URL` veritabanına migration uygular |
| `npm run check:env` | Production/preview ortam değişkenlerini denetler (değer yazdırmaz) |
| `npm run smoke [-- URL]` | Çalışan sitede yalnız okuyan duman testi |
| `npm run load-test -- --url …` | Okuma uçlarına HTTP yük testi (uzak adres için `--confirm-remote`) |
| `npm run test:capacity` | Açılış gecesi kapasite ölçümü (PGlite; normal testte atlanır) |

## Mimari notlar

- **Dil (TR/EN):** URL'ler dil öneki taşımaz (`/create`, `/h/abc`). `src/proxy.ts` isteği çerez
  (`sk_locale`) → `Accept-Language` → Türkçe sırasıyla seçilen dile içeride `/{lang}/…` olarak yeniden yazar.
  `/en/...` gibi önekli bir bağlantı dili çereze kaydedip öneksiz adrese yönlendirir.
  Sözlükler `src/lib/i18n/dictionaries/` altında; `en.ts` `tr.ts` ile aynı tipte olmak zorundadır
  (eksik anahtar = derleme hatası + test). Dil değişimi sayfayı yeniler; form taslakları
  `sessionStorage`'da tutulduğu için girdiler korunur.
- **Kampanya zamanı:** Tek kaynak `src/lib/campaign.ts`. Açılış `2026-12-31T21:00:00.000Z`.
  Test için `CAMPAIGN_KEY=dev-test` + `DEV_CAMPAIGN_UNLOCK_AT`; production'da reddedilir.
  URL ile tarih değiştirme yoktur.
- **Geri sayım:** `/api/time` ile sunucu saat farkı hesaplanır; cihaz saati değiştirmek etkilemez.
  Sıfırda sunucu yeniden doğrulanır.
- **Tarih kilidi (sunucu):** Sahip içeriği yalnız `now >= unlockAt` iken döner; öncesinde yalnız sayılar.
  Gönderim/düzenleme/yeni kutu `submissionsCloseAt` sonrası `410` ile reddedilir. Zaman tek noktadan
  (`Ctx.now`) gelir; testler sahte zamanla çalışır.
- **Veritabanı:** `supabase/migrations/0001_core.sql` — RLS tüm tablolarda açık ve politika yok;
  erişim yalnız sunucu bağlantısıyla. `anon`/`authenticated` rolleri yetkisizdir.
- **Gizli bağlantılar:** Sahip (`/access/<slug>#<token>`) ve düzenleme (`/edit/<slug>#<token>`) token'ları
  URL fragment'ındadır (sunucu loglarına ve Referer'a girmez); POST ile HttpOnly oturum çerezine
  çevrilip adresten silinir. Veritabanında yalnız HMAC-SHA256 özeti tutulur.
- **Mutasyonlar:** Origin kontrolü (CSRF), JSON zorunluluğu, `Idempotency-Key` (15 dk, şifreli sonuç),
  `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`.
- **5 hak:** `version` ile iyimser kilit + `edit_count < 5` koşullu güncelleme. Değişiklik yoksa, hata
  varsa veya aynı istek tekrarlanırsa hak harcanmaz. Ziyaretçi başına tek hatıra `unique(box_id, visitor_id)`.
- **Tasarım tokenları:** `src/app/globals.css` (`--sk-*`, Tailwind'de `bg-night`, `text-accent` vb.).
- **Font:** Başlık fontu tercihi Tropic Fresh; lisanslı WOFF2 + Türkçe glif kontrolü sağlanana kadar
  **Fraunces (OFL)** yedek olarak kullanılıyor. Dosya gelince `next/font/local` ile `--font-tropic`
  değişkenine bağlanacak (CSS zaten öncelikle onu arar). Gövde: Inter (OFL), `latin-ext` alt kümesi.

## Medya ve şarkı arama (Faz 3)

- **Yükleme akışı:** `POST /api/uploads` → 30 dk geçerli, tek kullanımlık, tek nesneye yetkili hedef →
  tarayıcı dosyayı doğrudan özel `staging/` alanına yükler (Vercel istek sınırına takılmaz) → hatıra
  gönderiminde sunucu dosyayı okur, doğrular ve kalıcı `media/` yoluna yazar; staging silinir.
- **Ses:** webm/ogg (Opus), m4a/mp4 (AAC), mp3. İmza + codec + görüntü izi yokluğu + **gerçek süre**
  (`music-metadata`, başlıkta süre olmayan tarayıcı kayıtlarında da ölçer) ≤ 60 sn. Saklanır, yeniden encode edilmez.
- **Fotoğraf:** JPEG/PNG/WebP; HEIC reddedilir (iOS seçimde zaten JPEG'e çevirir; istemci de küçültüp
  JPEG yapar). Sunucu `sharp` ile ≤ 12 MP girişle çözer, yönü uygular, uzun kenarı 1280 px'e indirir,
  metadata'sız JPEG yazar. Orijinal saklanmaz.
- **Okuma:** `GET /api/media/:id?slug=` — sahip yalnız açılıştan sonra, gönderici yalnız kendi dosyasını
  kapanışa kadar. `no-store`, `nosniff`, `sandbox` CSP, Range (Safari).
- **Silme:** Dosya yolları DB transaction'ı içinde `storage_deletions` kuyruğuna girer; başarısız silme
  `sweepStorage()` ile yeniden denenir (Faz 4'te cron'a bağlanacak).
- **Şarkı:** Site içi arama ürün sahibi kararıyla kaldırıldı (5 Aralık 2026). Gönderen Spotify veya YouTube
  bağlantısını yapıştırır; şarkı adı, sanatçı ve not alanları isteğe bağlıdır ve her zaman görünür. Hatırada
  yalnız normalize resmi URL saklanır. Faz 3'ten kalan `api_quota` tablosu artık kullanılmıyor.

## Şikâyet (Faz 3)

- Yalnız kutu sahibi, yalnız açılıştan sonra ve yalnız kendi kutusundaki etkin hatırayı şikâyet eder.
- Neden listesi sabittir (taciz, tehdit, nefret, cinsel içerik, izinsiz medya, ifşa, spam, telif, diğer);
  isteğe bağlı açıklama ≤ 500 karakter. Hatıranın içeriği şikâyete kopyalanmaz.
- Aynı hatıra için tekrar şikâyet yeni kayıt açmaz. Hatıra silinse de şikâyet kaydı kalır; kutu silinince
  şikâyetler de silinir. Şikâyetleri inceleme süreci (moderasyon paneli) Faz 6'dadır; o zamana kadar
  kayıtlar yalnız veritabanında `reports` tablosunda durur.

## Arka plan müziği

Varsayılan kapalı; yalnız ♪ düğmesiyle başlar, ses %20 düzeyinde açılır. İki mod (`src/lib/brand.ts` →
`ambientMusic`):

- **Yerel dosya (`file`)** — telifsiz/lisanslı bir ses dosyası `public/audio/` altına konup yolu yazılırsa
  müzik görünür oynatıcı olmadan, döngüde çalar. Dosyanın lisansı belgelenmeden kullanılmamalı.
- **YouTube (varsayılan, `file: null`)** — resmi gömülü oynatıcı küçük bir panelde görünür (YouTube kuralı:
  oynatıcı gizlenemez, en az 200×200 px).

## E-posta ve zamanlama (Faz 4)

E-posta **isteğe bağlıdır**; kutu oluşturma, paylaşma ve 1 Ocak'ta gizli bağlantıyla açma e-postasız çalışır.
Kutu açılışı e-posta servisinden bağımsızdır (servis çökse de tam vaktinde açılır).

- **Doğrulama:** kutu oluşturulurken adres verilirse doğrulama işi kuyruğa girer. Bağlantı 24 saat geçerli,
  tek kullanımlık; token URL fragment'ında taşınır ve sayfada **düğmeye basılınca** POST edilir (bağlantı
  tarayıcıları otomatik tüketemez). Yeniden gönderme kutu başına saatte 3 / günde 6.
- **Adres değişikliği:** sürüm artar; eski bağlantılar ve bekleyen işler geçersizleşir.
- **Erişim kurtarma (`/recover`):** doğrulanmış adrese 30 dk geçerli tek kullanımlık giriş bağlantısı.
  Yanıt her durumda aynıdır (adres/kutu varlığı sızmaz); kutu başına saatte 3. Sahip paneline yetkisiz
  girilince "doğrulanmış e-postama bağlantı gönder" seçeneği çıkar.
- **1 Ocak hatırlatması:** doğrulama sonrası `unlock:<kampanya>:<kutu>` tekil anahtarıyla kuyruğa girer;
  `scheduled_at` = açılış anı. Gönderim anında koşullar yeniden kontrol edilir (aktif kutu, doğrulanmış,
  hatırlatma açık, bastırılmamış). İçerikte hatıra, gönderen adı veya token yoktur; CTA kutu sayfasıdır.
- **Tokenlar kuyrukta tutulmaz:** bağlantı tokenı gönderim anında üretilir, yalnız HMAC'i saklanır.
- **Kuyruk (`email_outbox`):** `FOR UPDATE SKIP LOCKED` + 2 dk lease; iş kimliği sağlayıcıya
  `Idempotency-Key` olarak gider (belirsiz hatada yeniden deneme çift göndermez). Geçici hatada
  üstel geri çekilme (en çok 6 deneme), kalıcı hatada `failed`.
- **Abonelikten çıkma:** imzalı bağlantı + RFC 8058 tek tık (`List-Unsubscribe-Post`). GET hiçbir şeyi değiştirmez.
- **Geri dönme/şikâyet:** `POST /api/email/webhook` (Resend/Svix imzası) → adres bastırılır, hatırlatmalar kapanır.
- **Gönderici:** `RESEND_API_KEY` + `MAIL_FROM` varsa Resend. Yoksa geliştirmede **gönderilmez**,
  `.data/mail-sink/` altına `.json` + `.html` yazılır; production'da işler kuyrukta bekler.
- **Başarısız e-postalar:** Kalıcı hata (4xx) ya da 6 denemeden sonra iş `failed` olur. Yönetim panelinin
  E-posta bölümünde başarısızlık nedenleri (`http_401` vb.) görünür; sorun giderildikten sonra süper yönetici
  "Başarısız e-postaları yeniden gönder" ile gerekçe yazarak hepsini yeniden kuyruğa alır. `/api/health`'teki
  `mail: ok` yalnız değişkenlerin tanımlı olduğunu söyler; anahtarın doğru olduğunu Resend → API keys'teki
  "Last used" sütunundan kontrol edin. Değerler okunurken baştaki/sondaki boşluklar kırpılır.

### Zamanlayıcı (cron)

| Uç | İş | Önerilen sıklık |
|---|---|---|
| `GET /api/cron/reminders` | E-posta kuyruğunu işler | 5 dakikada bir (açılış gecesi yoğun) |
| `GET /api/cron/cleanup` | Süresi dolan yükleme/token/oturum, sahipsiz medya, silme kuyruğu | Günde bir |

İkisi de `Authorization: Bearer $CRON_SECRET` ister; `CRON_SECRET` yoksa 404 döner. Tekrar çağrı güvenlidir.
Vercel Hobby planında cron günde en fazla bir kez çalışır; 5 dakikalık sıklık için Pro plan veya harici
bir zamanlayıcı gerekir (karar ürün sahibinde). Son çalışmalar `cron_heartbeats` tablosunda tutulur.
`vercel.json` ikisini de günde bir kez (03.00 ve 03.30 UTC) çalıştırır; Vercel `CRON_SECRET`'ı kendisi ekler.
Sağlık kontrolü ikisini de 26 saatten eskiyse `stale` sayar (günlük çalışmaya göre). Açılış hatırlatmaları
1 Ocak'ta ilk çalışmada (03.30 UTC = 06.30 TSİ) gönderilir; kutunun kendisi 00.00'da açılır.

### Vercel'e kurulum

- `vercel.json` sunucu fonksiyonlarını **Dublin (`dub1`)** bölgesinde çalıştırır; Supabase de İrlanda'da
  (eu-west-1) olduğundan veritabanı gecikmesi düşük kalır.
- Ortam değişkenleri Vercel → Settings → Environment Variables'a girilir (ya da `.env` içeriği oraya
  yapıştırılır). Gerekenler `npm run check:env -- --file <dosya> --target preview` ile denetlenir.
- `OWNER_TOKEN_PEPPER`, `SENDER_TOKEN_PEPPER` ve `SESSION_SECRET` **yayından sonra değiştirilmez**:
  değişirse mevcut kutu bağlantıları ve oturumlar geçersiz olur.
- Turnstile pencere öğesinin izinli alan adlarına sitenin bütün adresleri (alan adı, `www` ve Vercel
  adresi) eklenir; eksik adreste kutu oluşturma ve hatıra bırakma "insan doğrulaması" hatası verir.
- Özel alan adı: alan adı Vercel → Domains'e Production olarak eklenir, `www` ve `*.vercel.app` ona
  308 ile yönlendirilir; `NEXT_PUBLIC_SITE_URL` alan adına çevrilip yeniden yayınlanır (paylaşım
  bağlantıları, sitemap ve e-posta bağlantıları bu değişkenden üretilir). `NEXT_PUBLIC_` değişkenleri
  Vercel'de "Config" türünde tutulmalı; "Secret" türündeki bir değişkenin türü sonradan değiştirilemez.
- **Alan adı köprüsü** (`lib/server/bridge.ts`): Çerezler adrese bağlı olduğu için 9 Aralık 2026'dan önce
  `sakli-kalsin.vercel.app`'te kutu oluşturan ya da hatıra bırakan kişiyi yeni adres tanımaz. Bu yüzden
  `sakli-kalsin.vercel.app` Vercel → Domains'te **yönlendirmesiz** bırakılır; yönlendirme `vercel.json`'daki
  host kuralıyla yapılır ve yalnız `/api/bridge/out` hariç tutulur. Taşımadan önceki kutularda, tanınmayan
  ziyaretçiye "Beni tanı" düğmesi gösterilir. Düğme eski adresteki çerezi okur, geçerli oturumu 5 dakikalık
  şifreli paketle URL fragment'ında yeni adrese taşır (`/bridge/[slug]` → `POST /api/bridge/in`). Yeni oturum
  ya da yetki üretilmez, veritabanına yazılmaz.

### Yedek

Supabase'in ücretsiz planı otomatik yedek almaz. Elle yerel yedek:

```bash
node scripts/backup.mjs --env .env.production.local --out D:/sakli-kalsin-yedek   # --no-media: yalnız veritabanı
```

Tüm `public` tabloları tek tutarlı anlık görüntüden NDJSON olarak, Supabase Storage'daki kalıcı medyayı
(`staging/` hariç) dosya olarak indirir; `manifest.json` satır ve dosya sayılarını tutar. Şema yedeklenmez,
`supabase/migrations/` ile kurulur. Yalnız okur. Yedek kişisel veri içerir: depo klasörünün içine yazmayı
reddeder, Git'e girmemelidir.

## Geliştirme önizlemeleri (yalnız dev)

`/dev/index` — kutu oluşturuldu, hatıra bırakma, gönderildi, sahip paneli, kapalı kutu ekranları.
Tüm veriler **MOCK** etiketli örnektir; production build'de bu sayfalar 404 döner.

## Kampanya aşamaları ve hata ekranları

Ana sayfa ve `/create`, kampanya aşamasını sunucu saatiyle istek anında hesaplar (`campaignPhase`, `src/lib/server/phase.ts`):

| Aşama | Ne zaman | Ana sayfa | `/create` |
|---|---|---|---|
| `collecting` | 1 Ocak 2027 00.00 TSİ'ye kadar | Geri sayım + "Hatıra kutumu oluştur" | Form |
| `opened` | 31 Mart 2027 sonuna kadar | "Kutular açıldı", erişim kurtarma bağlantısı, silinme tarihi | Kapanış kartı |
| `ended` | Saklama süresi bitince | "Sona erdi" mesajı | "Sona erdi" kartı (kurtarma bağlantısı yok) |

Kapanıştan sonra "kutu oluştur" düğmesi bir an bile görünmez. Sayfa gece yarısı açık kalırsa düğme istemci tarafında kapanış mesajına döner.

Hata ekranları:

- **404:** Silinmiş ya da hiç var olmamış kutu.
- **Sahip sayfasında erişim reddi:** "Bağlantını kaybettiysen" seçenekleri gösterilir.
- **Beklenmeyen hata:** Tekrar deneme ve ana sayfa bağlantısı ile bir destek kodu (digest). Bu kod yönetim panelindeki sunucu hatalarıyla eşleşir.
- **`global-error`:** Kök düzen hatası için iki dilli son çare ekranı.

## Yayın öncesi: izleme, kabul ve kapasite (Faz 7)

- **Sağlık kontrolü:** `GET /api/health`. Veritabanına ulaşılamazsa 503 döner; zamanlayıcı gecikmişse ya da e-posta kapalıysa `degraded` döner. Sır ve kişisel veri döndürmez.
- **Hata izleme:** `src/instrumentation.ts` beklenmeyen sunucu hatalarını iki yere yazar:
  - Tek satır JSON log.
  - `error_counts` tablosu (migration `0009`). Yönetim panelinde "Sunucu hataları (son 7 gün)" olarak görünür.
  - Yol, başlık ve gövde kaydedilmez; token ve e-posta maskelenir. 30 günden eski kayıtları temizlik işi siler.
- **Belgeler:**
  - [`docs/KABUL_TESTLERI.md`](docs/KABUL_TESTLERI.md): T01–T50 senaryolarının hangi testle karşılandığı.
  - [`docs/OPERASYON.md`](docs/OPERASYON.md): sağlık ve hata izleme, yedekleme, geri dönüş, acil durdurma anahtarları, 31 Aralık gecesi çalışma planı.
- **Duman testi:** `npm run smoke [-- URL]`. Yalnız okur.
- **Yük testi:** `npm run load-test`. Yalnız okuma uçlarına istek atar; uzak adres için `--confirm-remote` gerekir.
- Zamanlayıcı uçlarında `maxDuration = 60` tanımlı (kapasite ölçümüne göre).
- **Açılış gecesi medya yükü:** Kutu sahibinin fotoğraf ve ses istekleri yetki ve tarih kontrolünden sonra
  120 saniyelik imzalı Supabase adresine yönlendirilir (302). Dosya trafiği uygulama sunucusundan geçmez.
  Herkese açık sayfa ve gönderici önizlemesi sunucudan okumaya devam eder; böylece gizlenen içerik hemen
  kapanır. Geliştirmede `/api/dev-media` aynı akışı yerel depoyla taklit eder (production'da 404).
  Ses oynatıcı dosyayı ekrana yaklaşınca bir kez indirir; dalga ve çalma aynı veriden gelir.
- **Gece yarısı dalgası:** Geri sayım sıfıra inince saat doğrulaması ve sayfa yenilemesi 0–8 saniyeye
  rastgele yayılır.
- **Açılış testi (5 Aralık 2026, geliştirme sunucusu, 20 hatıralı kutu, 100 kişi aynı anda):** hata yok.
  Sunucudan geçen veri 70 MB'tan 15 MB'a, depodan okunan veri 55 MB'tan 31 MB'a, toplam süre 65 sn'den
  48 sn'ye indi. Geliştirme sunucusu tek süreç ve tek bağlantılı PGlite olduğundan süreler production'ı göstermez.

### Kapasite ölçümü (4 Aralık 2026, `CAPACITY_BOXES=1000 CAPACITY_SEND_MS=150 npm run test:capacity`)

Ölçüm PGlite üzerinde yapıldı. PGlite **tek bağlantılıdır**, bu yüzden sonuçlar alt sınır ve gerileme ölçüsüdür, production Postgres'in kapasitesini göstermez. E-posta sağlayıcısı taklit edildi: her gönderim 150 ms gecikmeli ve her 25. gönderim geçici hata veriyor.

| Ölçüm | Sonuç |
|---|---|
| Kutu oluşturma (ortalama) | 2.9 ms |
| Hatıra gönderimi (ortalama) | 4.0 ms |
| Açılış anında 1000 sahip aynı anda (50 eşzamanlı) | p50 103 ms · p95 129 ms · toplam 2.4 sn |
| 1000 hatırlatma (5 dakikada bir 100 iş) | 60 dakikada bitti; 42 geçici hata yeniden denendi; **her adrese tam 1 e-posta** |
| Bir zamanlayıcı çağrısı (100 gönderim) | p95 15.8 sn |

**Sonuç:** Kutular e-postadan bağımsız olarak tam vaktinde açılır. E-posta kuyruğu saatte yaklaşık 1000–1200 gönderim hızında boşalır. Daha fazla doğrulanmış adres olursa hatırlatmalar sırayla gecikir. Sağlayıcının günlük limiti ayrıca bir karar konusudur (bkz. `docs/OPERASYON.md` §5).

## Test sonuçları (Faz 7, 4 Aralık 2026)

- `npm run lint` temiz, `npm run typecheck` temiz.
- `vitest`: 16 dosya, 158 test geçti. Kapasite dosyasındaki 3 test normal koşuda bilerek atlanır; ayrı koşuda 3/3 geçti.
- `npm run build` başarılı.

## Dağıtım ve ortamlar (Faz 6e)

Production/preview ayrımı, ortam değişkenleri tablosu, Supabase, alan adı, Resend DNS kayıtları (SPF, DKIM, DMARC)
ve webhook, Turnstile, zamanlayıcı seçenekleri, ilk yönetici kurulumu, sır yenileme ve yayın öncesi kontrol
listesi [`docs/DEPLOY.md`](docs/DEPLOY.md) içindedir.

```bash
npm run check:env                                   # mevcut ortam
npm run check:env -- --file .env.production.local   # Git dışı yerel dosya
npm run check:env -- --target preview
```

Betik değer yazdırmaz, yalnız eksik ya da hatalı değişkenin adını ve nedenini gösterir. Hata varsa çıkış kodu 1 olur.
Kurallar `scripts/env-rules.mjs` içindedir ve `src/tests/env-check.test.ts` ile test edilir.

## Test sonuçları (Faz 6e, 4 Aralık 2026)

- `npm run lint` temiz, `npm run typecheck` temiz.
- `vitest`: 15 dosya, 152 test geçti (yeni: `env-check.test.ts`, 9 test).
- `npm run build` başarılı.

## Paylaşım kartı, arama motoru, ölçüm ve reklam bayrağı (Faz 6d)

- **Paylaşım görseli** (1200×630, kodla üretilir): site geneli `/{dil}/opengraph-image` (build'de) ve kutuya
  özel `/{dil}/h/<slug>/opengraph-image` — yalnız görünen isim ("Ayşe Gül'ün hatıra kutusu"); isim kontrol
  karakterlerinden temizlenir, 40 karakterle sınırlanır. Bilinmeyen/askıdaki kutu genel görsele düşer.
  Kutu sayfası başlık/açıklama da yalnız ismi içerir ve `noindex` kalır. Görsel yolları dil yönlendirmesine
  takılmaz (botlar doğrudan alır).
- **robots.txt / sitemap.xml**: sitemap yalnız ana sayfa, oluşturma ve yasal sayfalar (`NEXT_PUBLIC_SITE_URL`
  yoksa boş). Gizli/yönetim/doğrulama yolları engelli; `/h/` bilerek engellenmez (X ve WhatsApp botları
  robots.txt'ye uyar, kart bozulurdu) — arama dışı tutulması `noindex` ile.
- **WhatsApp paylaşımı** X ve cihaz paylaşımının yanına eklendi (yalnız herkese açık bağlantı).
- **Ölçüm** (`event_counts`, 0008 migration): yalnız gün + olay + kanal başına sayı; çerez, kimlik, IP,
  kutu/hatıra kimliği, URL yok, üçüncü taraf yok. Sunucu olayları gerçek işlemle aynı transaction'da
  sayılır (`box_created`, `memory_submitted`, `email_verified`, ilk açılışta bir kez `box_opened`);
  tarayıcı yalnız `share_clicked` (x/whatsapp/native/copy/stat) ve `create_from_success` gönderebilir
  (`POST /api/events`, sıkı doğrulama, hız sınırı). Yönetici panosunda son 14 gün toplamları; gizlilik
  metninde anlatılıyor.
- **AdSense bayrağı**: varsayılan kapalı. Geliştirmede açılırsa yalnız etiketli yer tutucu; gerçek reklam
  yalnız production + geçerli yayıncı/slot kimliği ile, yalnız ana sayfada, "Reklam" etiketli ve yer
  ayrılmış (CLS yok) alanda. CSP yalnız o zaman ve yalnız `/` için genişler; gizlilik metnine AdSense
  bölümü kendiliğinden eklenir; `/ads.txt` kimlikten üretilir. Doldurulmayan/engellenen reklamda alan
  gizlenir. Başarı ekranı slotu, gizli düzenleme bağlantısı gösteren sayfada **kullanılmaz**; içeriksiz
  ayrı `/submitted` sayfası reklam onayı gelince eklenecek.

## Test sonuçları (Faz 6d, 4 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 143/143 (6 test eklendi) · `build` ✅
- Testler: olaylar gerçek işlemle sayılıyor, idempotent tekrar ve ikinci açılış sayılmıyor; istemci yalnız
  izinli olay/kanal gönderebiliyor; tabloda kimlik sütunu yok; reklam modları (kapalı/yer tutucu/gerçek),
  ads.txt, gizlilik metninin reklam durumuna uyması; sitemap/robots kuralları; isim temizleme.
- Tarayıcı/curl: Türkçe karakterli OG görselleri (genel + "Ayşe Gül'ün hatıra kutusu") doğru; Twitterbot
  olarak kutu sayfasında og/twitter etiketleri ve `noindex`; kopyala → `/api/events` 204; izinsiz olay 400,
  başka origin 403; reklam kapalıyken `/ads.txt` 404 ve sayfada reklam yok.
- Henüz yok: gerçek X / WhatsApp önizleme testi (yayındaki alan adı gerekir), gerçek AdSense.

## Yasal sayfalar ve saklama süresi (Faz 6c)

- **Sayfalar** (TR/EN, statik): `/privacy` (KVKK aydınlatma metni), `/terms`, `/community-guidelines`,
  `/contact` (destek ve veri silme). İçerik `lib/legal/content.ts` içinde, uygulamanın **gerçek** veri
  akışına göre yazıldı: toplanan alanlar, kim neyi ne zaman görür, sağlayıcılar (Vercel, Supabase, Resend,
  Cloudflare Turnstile, Google/YouTube), çerezler (`sk_v`, `sk_o_…`, `sk_e_…`, `sk_h` ve süreleri), saklama,
  haklar ve kendi kendine silme yolları. Kod değişirse ilgili cümle de güncellenmeli; testler tarih,
  yaş, çerez adları ve düğme etiketlerinin kodla uyumunu kontrol eder.
- **Veri sorumlusu ve destek adresi** koda yazılmaz: `LEGAL_CONTROLLER_NAME`, `SUPPORT_EMAIL`. Boşsa
  sayfalar açıkça "[yayından önce açıklanacak]" yazar.
- **Hukuki inceleme gerekir**: metinler bir taslaktır; yayından önce bir hukukçuya okutulmalı (KVKK
  hukuki sebepler, yurt dışı aktarım, yedek süresi ifadesi). "En geç 30 gün" yedek ifadesi seçilecek
  Supabase planının yedek süresiyle doğrulanmalı.
- **Yaş sınırı**: 16 (ürün kararı). Kutu oluşturma ve hatıra formunda bağlantılı onay cümlesi var.
- **Saklama** (ürün kararı): kutular açılıştan sonra **90 gün** kalır; 31 Mart 2027 sonunda (1 Nisan
  00.00 TSİ) temizlik cron'u kutuları, hatıraları, e-postaları ve medyayı parça parça kalıcı olarak siler
  (sahibin "kutumu sil" yolu). Silmeden 14 gün önce doğrulanmış ve hatırlatma izinli adreslere tek uyarı
  e-postası gider (hatırlatmayı kapatınca bu da iptal olur). Sahip panelindeki ZIP kartı silme tarihini
  gösterir; yönetici panosunda da görünür.
- Alt bilgide dört yasal bağlantı her sayfada.
- Düzeltme: 6a'daki CSP `frame-src` ana sayfadaki ♪ müzik oynatıcısını (youtube-nocookie) engelliyordu;
  izin eklendi.

## Test sonuçları (Faz 6c, 4 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 137/137 (3 saklama + 5 yasal metin testi eklendi) · `build` ✅
- Saklama testleri: tarih = açılış + 90 gün; 15 gün kala uyarı yok, 13 gün kala yalnız doğrulanmış ve
  izinli adrese tek uyarı (tekrar çağrıda yok); silme anından 1 ms önce dokunulmaz, sonra tüm kutu,
  hatıra, e-posta ve kuyruk kayıtları silinir.
- Tarayıcı: dört sayfa TR/EN açıldı, içindekiler ve alt bilgi bağlantıları çalışıyor, oluşturma formundaki
  bağlantılar doğru sayfalara gidiyor, ♪ müzik CSP ihlali olmadan yükleniyor.

## Yönetici paneli (Faz 6b)

Ziyaretçi hesabı yok; yönetici hesabı ayrı, **yalnız davetle** açılır, public kayıt yoktur.

- **Giriş**: e-posta + şifre (scrypt, en az 12 karakter) → **zorunlu TOTP** (Google Authenticator vb.,
  RFC 6238, ±30 sn tolerans, aynı kod ikinci kez kabul edilmez). 10 hatalı denemede hesap 15 dk kilitlenir;
  IP ve e-posta başına ayrıca hız sınırı var. Oturum HttpOnly + SameSite=Strict çerez, 12 saat mutlak /
  60 dk hareketsizlik sınırı. Değiştiren isteklerde Origin kontrolü; tüm admin yanıtları `no-store`,
  sayfalar `noindex`; admin sayfalarında üçüncü taraf betik yok.
- **Roller (sunucuda)**: `viewer` yalnız toplu sayılar · `moderator` şikâyet kuyruğu ve kutu işlemleri ·
  `super_admin` işletme anahtarları, yönetici davet/rol, denetim kaydı, kutu silme.
- **Toplu kutu silme** (`super_admin`): Kutular listesinde kutular işaretlenir, tek gerekçe ve tek
  authenticator koduyla en fazla 50 kutu birlikte kalıcı silinir (ör. aynı kişinin mükerrer kutuları).
  Hepsi tek işlemde silinir; biri bulunamazsa hiçbiri silinmez. Her kutu denetime ayrı `box_deleted` yazılır.
- **E-postayla kutu arama** (`super_admin`): Kutular aramasına tam adres yazılınca o adrese bağlı kutular listelenir
  (parça eşleşmesi yok). Adres URL'ye, yanıta ya da denetime yazılmaz; arama denetimde `box_email_search` olarak
  görünür. Kutuda e-postanın doğrulanmış olup olmadığı yazar; doğrulanmamış adres sahipliği kanıtlamaz.
- **Sahibe yeni gizli bağlantı** (`super_admin`): Gizli bağlantısını kaybeden ve e-postası olmayan sahip için
  gerekçe + authenticator koduyla yeni bağlantı üretilir. Eski gizli bağlantı anında geçersiz olur; sahibin
  açık oturumları bozulmaz. Token yalnız o yanıtta gösterilir, saklanmaz; denetime `owner_link_reissued`
  yazılır (token yazılmaz). Bağlantıyı yalnız sahip olduğundan emin olunan kişiye, özel mesajla verin.
- **Göndericiye yeni düzenleme bağlantısı** (`super_admin`): Düzenleme bağlantısını kaybeden göndericinin
  hatırası kutu + hatırada yazdığı adla (büyük/küçük harf, İ/ı ve aksan farkı önemsiz; birebir yoksa bir iki
  harf farkı, ad + soyad ya da kısaltma), yazdığı gün (Türkiye saati), eklediği şarkının bağlantısı (Spotify/
  YouTube kimliğiyle, `?si=` gibi ekler önemsiz), içerikte geçen bir kelime ve/veya tür ile bulunur. Ad verildi
  ama tutmadıysa diğer ölçütler yalnız adsız hatıralar arasında arar. Yöneticiye içerik, ad ya da saat
  gösterilmez; ölçütler tek bir hatıraya inmezse işlem yapılmaz. Her deneme, sonuç belli olmadan önce bir
  authenticator kodu harcar ve denetime yazılır (`edit_link_not_found`); panelden art arda deneyerek içerik
  tahmin edilemez.
  Gerekçe + authenticator kodu zorunlu, eski düzenleme bağlantısı geçersiz olur, denetime `edit_link_reissued`.
- **Şikâyet kuyruğu**: durum (açık/incelemede/kapalı), öncelik (tehdit = 1), üstlenme, karar ve gerekçe.
  İçerik varsayılan **görünmez**; moderatör gerekçe yazınca görür ve bu `content_view` olarak denetime
  yazılır. Medya da yalnız o görüntülemeden sonra 2 saat açılır. Kararlar: uygun (herkese açık görünüme
  döner), karantina (sahipten de gizlenir, geri alınabilir), geri al, kalıcı kaldır.
- **Otomatik işaretleme** (`lib/server/moderation.ts`): telefon numarası, e-posta adresi, IBAN ve TR/EN
  tehdit ifadeleri hatırayı `system` şikâyetiyle kuyruğa koyar ve herkese açık görünümden düşürür; içeriği
  silmez, kararı insan verir. Tarih/saat gibi sayı dizileri işaretlenmez.
- **İşletme anahtarları**: kutu oluşturmayı / hatıra bırakmayı / yüklemeyi gerekçeyle anında durdurma
  (kullanıcı "geçici olarak durduruldu" görür, 503).
- **Kutu yönetimi**: askıya alma, hatıra kabulünü kapatma; silme yalnız süper yönetici + **yeniden TOTP**.
  Rol değişikliği ve hesap kapatma da yeniden TOTP ister; son süper yönetici düşürülemez.
- **Denetim kaydı**: kim, ne zaman, ne yaptı, gerekçe. Ham içerik, e-posta veya token yazılmaz.
  Toplu içerik/kişisel veri dışa aktarımı yok; sahip/gönderici tokenları panelde hiçbir yerde okunamaz.

**İlk yönetici kurulumu**: `ADMIN_BOOTSTRAP_TOKEN` (≥32 karakter) ayarlayın, `/admin/setup#t=<jeton>`
adresini açın, e-posta + şifre girin, QR'ı/anahtarı doğrulama uygulamasına ekleyip kodu yazın. Hesap
kurulunca jeton kalıcı olarak etkisizdir; değişkeni silin. Sonraki yöneticiler panelden davet edilir
(72 saatlik tek kullanımlık bağlantı). **Acil erişim**: tüm süper yöneticiler erişimi kaybederse,
veritabanında `admin_users` üzerinden bir hesabı devre dışı bırakıp yeniden bootstrap etmek gerekir
(tablo boşken jeton yeniden çalışır) — bu işlem yalnız veritabanı yetkisi olan kişi tarafından yapılır.

## Test sonuçları (Faz 6b, 4 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 129/129 (14 yönetici testi eklendi) · `build` ✅
- Testler: RFC 6238 vektörleri, scrypt, bootstrap yalnız bir kez, davet tek kullanımlık, aynı TOTP
  kodunun reddi, kilitlenme, hareketsizlik, rol sınırları, gerekçesiz içerik görüntüleme reddi ve
  denetim kaydı, karantina/geri alma/kaldırma, uygun kararla herkese açık görünüme dönüş, durdurma
  anahtarları, askıya alma, yeniden TOTP'li silme, son süper yönetici koruması, risk kuralları
  (tarih işaretlenmez), bozuk UTF-8 gövde reddi.
- Tarayıcı (yerel, dev-test kampanyası): bootstrap bağlantısıyla ilk süper yönetici kuruldu (koda
  göre hesaplanan TOTP) → pano gerçek sayıları gösterdi → ziyaretçi şikâyeti gerekçesiz açılmadı,
  gerekçeyle açıldı ve `content_view` yazıldı → "uygun" kararıyla hatıra herkese açık API'ye geri döndü →
  kutu oluşturma durdurulup yeniden açıldı → işlem geçmişinde 5 kayıt, içeriksiz → çıkış ve iki adımlı
  giriş. Çerezsiz admin API 401, başka origin'den POST 403.
- Tarayıcıda bulunan hata düzeltildi: geliştirme modunda (React Strict Mode) kurulum sayfası jetonu
  ikinci efekt çalışmasında kaybediyordu.
- Henüz yok: gerçek telefon authenticator uygulamasıyla kurulum (QR yerine anahtar/otpauth bağlantısı var).

## Güvenlik (Faz 6a)

- **Kalıcı hız sınırı** (`lib/server/rate-limit.ts`, `rate_limits` tablosu): tüm sunucu örnekleri arasında
  ortak, tek atomik sorguyla sayılır. Anahtar ham IP değil, `SESSION_SECRET` ile HMAC'lenmiş kısa özettir;
  temizlik işi 1 günden eski pencereleri siler. Sınırlar (başlangıç önerisi, onayınla değişir): kutu
  oluşturma 10/saat, hatıra 30/saat + kutu başına 40/10 dk, yükleme 40/saat, düzenleme 60/saat, gizli
  bağlantı değişimi 30/10 dk, kurtarma 5/saat, e-posta değişimi 10/saat, şikâyet 20/saat, şarkı arama
  30/10 dk, ZIP kutu başına 3/10 dk. İstemci adresi Vercel'in yazdığı `x-real-ip`/`x-forwarded-for`'dan alınır.
- **Bot koruması** (Cloudflare Turnstile, `lib/server/bot.ts`, `lib/human.ts`): tarayıcı ilk korunan
  istekte görünmez doğrulama yapar, `POST /api/human` 30 dakikalık imzalı HttpOnly geçiş çerezi verir.
  Kutu oluşturma, hatıra bırakma, yükleme, kurtarma ve herkese açık şikâyet bu çerezi ister. Production'da
  anahtar yoksa bu istekler reddedilir; geliştirmede anahtar yoksa kapalıdır. Turnstile betiği yalnız
  korunan bir işlem başlarken yüklenir.
- **Kutu başına sınırlar**: 100 hatıra, 20 ses, 20 fotoğraf (`BOX_MAX_*` ile ayarlanır); kutu satırı
  kilitlenerek transaction içinde sayılır. Serbest metinde en fazla 2 bağlantı (spam kuralı).
- **Herkese açık şikâyet**: herkese açık sayfadaki her kartta "Şikâyet et". Hatıra kimliği yerine opak
  HMAC'li `ref` kullanılır. Şikâyet açıldığı anda hatıra herkese açık sayfadan düşer (inceleme bekler),
  kutu sahibi görmeye devam eder. Şikâyetçinin adresi saklanmaz (yalnız HMAC'li tekilleştirme anahtarı).
- **Başlıklar**: Content-Security-Policy (nonce'suz; Cache Components ile uyumlu, dış betik yalnız
  Turnstile), `frame-ancestors 'none'`, COOP, HSTS, Permissions-Policy (yalnız mikrofon).
- `handle()` artık Next'in iç sinyallerini (`unstable_rethrow`) yutmuyor; build'deki sahte
  "beklenmeyen hata" logları kalktı.

## Test sonuçları (Faz 6a, 4 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 115/115 (13 güvenlik testi eklendi) · `build` ✅ (uyarısız)
- Tarayıcı/curl: herkese açık sayfadan şikâyet → hatıra sayfadan düştü, sahip panelinde duruyor;
  CSP ihlali yok; aynı adresten 11. kutu oluşturma isteği 429.
- Henüz yok: gerçek Turnstile anahtarıyla doğrulama (anahtar en sona bırakıldı), mobil Safari'de CSP.

## Test sonuçları (Faz 5, 4 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 102/102 (10 herkese açma/ZIP/istatistik testi eklendi) · `build` ✅
- Tarayıcı (dev-test kampanyası, açılış 4 dk sonraya ayarlı): açılış sahnesi oynadı → tür filtresi →
  onay kutusuyla herkese açma → çerezsiz istekte yalnız 2 izinli hatıra, kimliksiz, noindex → çerezsiz
  ZIP 401, sahip ZIP 200 (`application/zip`, `no-store`, 4 metin dosyası) → gizleyince public API `hidden`.
- Henüz yok: medyalı hatırayla tarayıcıda ZIP açma (birim testte doğrulandı), gerçek Supabase Storage.

## Test sonuçları (Faz 4, 4 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 92/92 (17 e-posta testi eklendi) · `build` ✅ (uyarısız)
- Sahte zamanlı senaryolar: açılıştan önce hatırlatma yok; açılışta tek gönderim, tekrar çağrıda yok;
  e-posta servisi çökerken kutu açılıyor ve geri çekilmeyle yeniden deneniyor; kalıcı hata `failed`;
  lease'i dolan iş yeniden alınıyor; eşzamanlı iki çağrı çift göndermiyor; doğrulanmamış / hatırlatmayı
  kapatmış / silinmiş / bastırılmış kutuya gitmiyor; kurtarma tek kullanımlık, 30 dk, saatte 3.
- Tarayıcı (yerel, gerçek gönderim yok): kutu oluştur → doğrulama postası `mail-sink`'e düştü → bağlantı
  dil yönlendirmesinden fragment'ı koruyarak geçti, adres çubuğundan silindi → düğmeyle doğrulandı →
  `/recover` → giriş bağlantısı → sahip paneli açıldı, e-posta kartı "Doğrulandı".
- Henüz yok: gerçek Resend gönderimi, gerçek webhook olayı, gerçek cron çalıştırması.
- Ek düzeltme: geliştirmeye özgü migration okuyucusu build izlemesinden çıkarıldı (önceden tüm proje
  sunucu paketine girebiliyordu; Turbopack uyarısı giderildi).

## Test sonuçları (Faz 3, 3 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 75/75 (16 medya + 6 arama + 6 şikâyet testi eklendi) · `build` ✅
  (animasyon, müzik ve şikâyet değişikliklerinden sonra yeniden çalıştırıldı)
- Tarayıcı (Chromium, yerel depo): gerçek `MediaRecorder` webm kaydı sunucuda 2999 ms ölçüldü;
  2400×1600 fotoğraf 1600×1067 JPEG'e çevrildi; Range 206; düzenleme ekranı 375 px'te taşmasız.
- Henüz yok: gerçek iOS Safari / Android kayıt testi, gerçek Supabase Storage'a karşı test,
  gerçek YouTube anahtarıyla arama testi.

## Test sonuçları (Faz 2, 3 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 47/47 (20 veritabanı entegrasyon testi, bellek içi PGlite) · `build` ✅
- Tarayıcı (yerel PGlite): kutu oluştur → public sayfa → hatıra bırak → yenilemede "zaten bıraktın" →
  düzenle (değişiklik yokken hak harcanmadı; değişiklikle 5→4) → sahip paneli yalnız sayıları gösteriyor,
  içerik sızmıyor; 320 px'te taşma yok.
- Henüz yok: gerçek Supabase'e karşı test, iki ayrı tarayıcıyla eşzamanlılık, Playwright e2e.

## Test sonuçları (Faz 1, 3 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 27/27 · `build` ✅
- Tarayıcı: 320 px ve 1440 px'te yatay taşma yok; form doğrulaması, hata odaklama, TR↔EN geçişinde
  girdi korunması, geri sayım (sunucu saatiyle) elle doğrulandı.
- Henüz yok: Playwright e2e, gerçek iOS Safari / X in-app browser testi, ekran okuyucu testi.
