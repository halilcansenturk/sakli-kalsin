# Saklı Kalsın

> Zamanı geldiğinde aç.

2026 yıl sonu dijital hatıra kutusu. Üyeliksiz kutu oluşturma, arkadaşların hesapsız hatıra bırakması,
1 Ocak 2027 00.00 (TSİ) sunucu tarafı tarih kilidi. Tam şartname: [docs/PROJE_PLANI.md](docs/PROJE_PLANI.md).

## Durum

| Faz | Durum |
|---|---|
| 1 — Proje temeli ve görsel tasarım | ✅ Tamamlandı (Tropic Fresh fontu bekleniyor) |
| 2 — Kutu oluşturma, veritabanı, sahip erişimi | ⏳ Sırada |
| 3–7 | Bekliyor |

**Henüz çalışmayanlar (bilerek):** Kutu kaydı, hatıra gönderimi, istatistikler, e-posta, reklam.
Form gönderimleri açıkça işaretlenmiş "Geliştirme modu" mesajı gösterir; hiçbir veri gönderilmez.
`/api/stats` veritabanı bağlanana kadar `503 stats_unavailable` döner; arayüz sayı uydurmaz.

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
  Sıfırda sunucu yeniden doğrulanır. Asıl kilit Faz 2'de her özel okuma yolunda sunucuda uygulanacak.
- **Tasarım tokenları:** `src/app/globals.css` (`--sk-*`, Tailwind'de `bg-night`, `text-accent` vb.).
- **Font:** Başlık fontu tercihi Tropic Fresh; lisanslı WOFF2 + Türkçe glif kontrolü sağlanana kadar
  **Fraunces (OFL)** yedek olarak kullanılıyor. Dosya gelince `next/font/local` ile `--font-tropic`
  değişkenine bağlanacak (CSS zaten öncelikle onu arar). Gövde: Inter (OFL), `latin-ext` alt kümesi.

## Geliştirme önizlemeleri (yalnız dev)

`/dev/index` — kutu oluşturuldu, hatıra bırakma, gönderildi, sahip paneli, kapalı kutu ekranları.
Tüm veriler **MOCK** etiketli örnektir; production build'de bu sayfalar 404 döner.

## Test sonuçları (Faz 1, 3 Aralık 2026)

- `lint` ✅ · `typecheck` ✅ · `test` ✅ 27/27 · `build` ✅
- Tarayıcı: 320 px ve 1440 px'te yatay taşma yok; form doğrulaması, hata odaklama, TR↔EN geçişinde
  girdi korunması, geri sayım (sunucu saatiyle) elle doğrulandı.
- Henüz yok: Playwright e2e, gerçek iOS Safari / X in-app browser testi, ekran okuyucu testi.
