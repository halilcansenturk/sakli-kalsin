# Kabul testleri matrisi (T01–T50)

Plan Bölüm 14'teki zorunlu senaryoların hangi testle karşılandığını gösterir. Test sonuçları uydurma değildir. Otomatik olanlar `npm test` ile çalışır, son koşu README'de yazar. Elle yapılacak denetimler için kimin, nerede ve neyle yapacağı yazılıdır.

**Durum işaretleri**

| İşaret | Anlamı |
|---|---|
| ✅ | Otomatik testle doğrulanıyor |
| 🟡 | Kısmen otomatik; kalan kısım not sütununda yazar |
| 🖐 | Elle veya tarayıcıda denenecek |
| ⏳ | Dış servis ya da hesap bekliyor |

**Dosya kısaltmaları** (hepsi `src/tests/` altında)

| Kısaltma | Dosya |
|---|---|
| `srv` | `server.integration.test.ts` |
| `media` | `media.integration.test.ts` |
| `mail` | `email.integration.test.ts` |
| `pub` | `public-export.integration.test.ts` |
| `sec` | `security.integration.test.ts` |
| `adm` | `admin.integration.test.ts` |
| `rep` | `reports.integration.test.ts` |
| `grw` | `growth.integration.test.ts` |
| `ret` | `retention.integration.test.ts` |

| ID | Durum | Nerede | Not |
|---|---|---|---|
| T01 | ✅ | `create-box` T01, `srv` T01, `mail` "e-postasız kutu" | |
| T02 | ✅ | `create-box` T02 (iki test) | |
| T03 | ✅ | `srv` T09/T10, T05/T18 | Farklı tarayıcıyı ziyaretçi çerezi temsil eder |
| T04 | ✅ | `srv` T04, "token veritabanında açık metin olarak tutulmaz" | Log, önbellek ve analitik yolunda token yok: `growth` ölçümleri kimliksiz, sahip sayfaları `no-store` |
| T05 | ✅ | `srv` T05/T18, T29 | |
| T06 | ✅ | `srv` T09/T10/T06/T08, `media` tarih kilidi | Saat yalnız sunucudan alınır |
| T07 | ✅ | `campaign` T07, `srv` T07 | |
| T08 | 🟡 | `srv` T06/T08, `media` tarih kilidi, `npm run smoke` | Servis ve medya katmanı otomatik. RSC/önbellek için kutu sayfası `no-store`; tarayıcıda ağ sekmesiyle bir kez daha bakılacak 🖐 |
| T09 | ✅ | `media` "dört tür tek hatırada", "yalnız ses… geçerli" | |
| T10 | ✅ | `srv` T09/T10 | |
| T11 | ✅ | `media` ses/fotoğraf ret testleri, "temizlik: süresi dolmuş yükleme" | |
| T12 | 🖐 | — | Mikrofon izni reddi ve desteklenmeyen tarayıcı yalnız gerçek cihazda denenebilir |
| T13 | ✅ | `mail` "doğrulanmamış… kutuya gitmez" | |
| T14 | ✅ | `mail` "açılıştan önce gönderilmez; sonra tek kez gider" | |
| T15 | ✅ | `mail` geri çekilme, kalıcı hata, lease ve eşzamanlı çağrı; `capacity` | |
| T16 | ✅ | `mail` "e-posta servisi çökse de kutu tam vaktinde açılır" | |
| T17 | ✅ | `mail` erişim kurtarma (3 test) | |
| T18 | ✅ | `srv` T05/T18, `mail` "bilinmeyen… adreste aynı yanıt" | |
| T19 | ✅ | `srv` T19, `media` silme, `mail` silinmiş kutu, `ret` | |
| T20 | 🟡 | `grw` "görünen isim kartta temizlenir", `npm run smoke` (OG görseli) | Canlı alan adında X ve WhatsApp önizlemesi ⏳ |
| T21 | ✅ | `sec` hız sınırı (4 test), `srv` idempotency, `media` yükleme yetkisi | |
| T22 | 🖐 | — | 320 px, klavye ve reduced motion ile tam akış tarayıcıda denenecek |
| T23 | ✅ | `srv` T23 | |
| T24 | ✅ | `media` "EXIF/GPS temizlenir" | |
| T25 | ⏳🖐 | — | Gerçek iOS Safari, Android Chrome ve X uygulama içi tarayıcı (test kullanıcıları) |
| T26 | ✅ | `adm` moderasyon (3 test), `sec` herkese açık şikâyet, `rep` | |
| T27 | ✅ | `srv` T27 | |
| T28 | ✅ | `srv` T28 | |
| T29 | ✅ | `srv` T29 | |
| T30 | ✅ | `srv` T30/T31 | |
| T31 | ✅ | `srv` T30/T31, T31 eşzamanlı | |
| T32 | ✅ | `media` "düzenleme: medya değiştirme", "depo silmesi başarısız olursa" | |
| T33 | ✅ | `pub` "açılıştan önce açılamaz", "herkese açık medya yalnız açıkken" | |
| T34 | ✅ | `pub` "herkese açık liste yalnız izinli…" | |
| T35 | ✅ | `pub` "gizleyince anında kesilir" | Medya `no-store` proxy'den gelir |
| T36 | ✅ | `pub` ZIP "yalnız sahip, yalnız açılıştan sonra" | |
| T37 | ✅ | `pub` ZIP içerik testi | |
| T38 | 🟡 | `pub` "aynı anda tek indirme", "iptal edilen indirme kilidi bırakır" | Büyük arşiv akış halindedir; gerçek boyutla deneme preview'da yapılacak ⏳ |
| T39 | ✅ | `srv` "boş, geçersiz URL ve izinsiz host reddedilir", T07 (şarkı URL'si normalize) | Site içi arama ürün sahibi kararıyla kaldırıldı (5 Aralık 2026); yalnız bağlantı yapıştırma |
| T40 | ✅ | `srv` T40, `pub` istatistik tutarlılığı | |
| T41 | 🟡 | `srv` T07 (sunucu kilidi) | Sunucu kilidi otomatik. Açık sekmede sıfıra inme ve çevrimdışı durum dev kampanyasıyla tarayıcıda denenecek 🖐 |
| T42 | 🖐 | — | Yeni hatırada kutuya nesne düşer, düzenlemede düşmez. Tarayıcıda denenecek |
| T43 | 🖐 | — | Ses dalgası, oynat/durdur/ileri sar, reduced motion. Gerçek cihazda |
| T44 | ✅ | `i18n` (sözlük eşitliği, yer tutucular), `legal` | E-posta ve OG için TR/EN şablonları test ediliyor |
| T45 | ✅ | `adm` giriş, TOTP, roller, audit | |
| T46 | 🟡 | `adm` roller ve gerçek sayılar | Maliyet ve kota verisi barındırma panelinden; dış servisler bağlanınca ⏳ |
| T47 | ✅ | `grw` "varsayılan kapalı…" | |
| T48 | ⏳ | `grw` (yalnız yapılandırma) | AdSense onayı ve gerçek yerleşim testi |
| T49 | ✅ | `sec`, `adm` risk bayrakları, `media` kötü dosya | Küfür listesinin genişletilmesi ürün sahibi kararıyla |
| T50 | ✅ | `srv` "kapanıştan sonra gönderici… silebilir (T50)" | |

## Faz 7 ile eklenen otomatik kontroller

| Dosya | Ne yapar |
|---|---|
| `src/tests/env-check.test.ts` | Production ortam denetim kuralları |
| `src/tests/monitoring.integration.test.ts` | Hata kaydının kişisel veri içermemesi, sayaçlar, sağlık kontrolü |
| `src/tests/capacity.bench.test.ts` | Açılış gecesi kapasite ölçümü. Normal koşuda atlanır; `npm run test:capacity` ile çalışır |
| `scripts/smoke.mjs` | Çalışan sitede yalnız okuyan duman testi (`npm run smoke`) |

## Tam akış (E2E) — elle, lansman öncesi

Plan'daki E2E zinciri dev kampanyası (`CAMPAIGN_KEY=dev-test`, yakın açılış tarihi) ile tarayıcıda bir kez baştan sona yürütülür:

1. Kutu oluştur.
2. Herkese açık bağlantıyla dört öğeli tek hatıra bırak.
3. Hatırayı düzenle.
4. Açılmadan önce sahip panelini kontrol et.
5. Açılış saatini bekle.
6. Kutuyu aç.
7. ZIP indir.
8. Sil.

Bu zincir e-postasız ve e-postalı olarak iki kez yürütülür. Playwright gibi bir araçla otomatikleştirmek, tarayıcı indirmesi gerektirdiği için ayrı bir karar olarak bekliyor.
