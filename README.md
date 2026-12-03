# Saklı Kalsın

> Zamanı geldiğinde aç.

2026 yıl sonu dijital hatıra kutusu. Üyeliksiz kutu oluşturma, arkadaşların hesapsız hatıra bırakması,
1 Ocak 2027 00.00 (TSİ) sunucu tarafı tarih kilidi. Tam şartname: [docs/PROJE_PLANI.md](docs/PROJE_PLANI.md).

## Durum

| Faz | Durum |
|---|---|
| 1 — Proje temeli ve görsel tasarım | ✅ Tamamlandı (Tropic Fresh fontu bekleniyor) |
| 2 — Kutu oluşturma, veritabanı, sahip erişimi | ✅ Tamamlandı (yerel; Supabase bağlantısı bekleniyor) |
| 3–7 | Bekliyor |

**Çalışanlar:** kutu oluşturma (iki bağlantı), public hatıra sayfası, yazı + şarkı bağlantısı gönderimi,
gizli düzenleme bağlantısı ve 5 düzenleme hakkı, sahip paneli (açılışa kadar yalnız sayılar), kabulü
kapatma, kutu/hatıra silme, gerçek istatistikler.
**Henüz yok (bilerek):** ses/fotoğraf/şarkı arama (Faz 3), e-posta doğrulama ve gönderimi (Faz 4 —
e-posta şimdilik yalnız doğrulanmamış olarak saklanır), rate limit / bot koruması (Faz 6), reklam.

## Teknoloji

Next.js 16.5 (App Router, Cache Components, Turbopack) · React 19.3 · TypeScript (strict) ·
Tailwind CSS 4.3 · Zod 4 · Lucide · Vitest 5. Sonraki fazlar: Supabase, Resend, Playwright.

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

### Supabase'e bağlanma

1. Supabase projesi oluştur (bölge: Frankfurt `eu-central-1` önerilir).
2. Project Settings → Database → Connection string → **Transaction pooler** (port 6543) adresini
   `.env.local` içindeki `DATABASE_URL`'e yaz.
3. Sırları üret ve `.env.local`'e yaz:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` (her biri için ayrı).
4. `npm run db:migrate` — `supabase/migrations/*.sql` dosyalarını uygular (tekrar çalıştırmak güvenli).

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

## Geliştirme önizlemeleri (yalnız dev)

`/dev/index` — kutu oluşturuldu, hatıra bırakma, gönderildi, sahip paneli, kapalı kutu ekranları.
Tüm veriler **MOCK** etiketli örnektir; production build'de bu sayfalar 404 döner.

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
