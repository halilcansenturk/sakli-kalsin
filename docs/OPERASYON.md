# Operasyon: izleme, yedekleme, geri dönüş ve açılış gecesi

Bu belge, kurulum sonrasında sistemin nasıl izleneceğini, nasıl yedekleneceğini, sorun çıkınca nasıl geri dönüleceğini ve 31 Aralık gecesi neler yapılacağını anlatır. Kurulum adımları [DEPLOY.md](DEPLOY.md) belgesindedir.

> Production'a deploy, ücretli plan, gerçek e-posta gönderimi ve production veritabanında yapılan işlemler yalnız
> ürün sahibinin onayıyla yapılır.

## 1. Sağlık kontrolü

`GET /api/health` uç noktası önbelleğe alınmaz ve sır, sayı ya da kişisel veri döndürmez.

```json
{ "status": "ok | degraded | down", "checks": { "db": "...", "reminders": "...", "cleanup": "...", "mail": "..." }, "version": "abc1234" }
```

| Alan | Değerler | Anlamı |
|---|---|---|
| `db` | `ok` / `fail` | 3 sn içinde veritabanına sorgu atılabildi mi. `fail` ise **HTTP 503** döner. |
| `reminders` | `ok` / `stale` / `unknown` | E-posta zamanlayıcısı son 20 dk içinde çalıştı mı. Hiç çalışmadıysa `unknown`. |
| `cleanup` | `ok` / `stale` / `unknown` | Temizlik zamanlayıcısı son 26 saat içinde çalıştı mı. |
| `mail` | `ok` / `off` | E-posta göndericisi ve site adresi yapılandırılmış mı. |
| `version` | commit kısaltması | Vercel'de hangi sürümün yayında olduğunu gösterir; geri dönüşte doğrulamak için kullanılır. |

**Çalışma süresi izleyicisi (dış servis, onay gerekir):** UptimeRobot, Better Stack veya benzeri bir servis 1–5 dakikada bir `https://alanadi/api/health` adresini çağırmalı. HTTP 503 veya zaman aşımında e-posta ya da telefon bildirimi göndermeli. Yanıt `degraded` ise ayrıca uyarı kurmak için anahtar kelime kontrolü (`"status":"ok"`) kullanılabilir.

## 2. Hata izleme

Dış servis gerekmez. Hatalar `src/instrumentation.ts` içindeki `onRequestError` ile yakalanır.

- Beklenmeyen her sunucu hatası iki yere yazılır:
  - Tek satır JSON log: `{"level":"error","route":"/[lang]/box/[slug]","kind":"render","digest":"…","message":"…"}`. Vercel → Logs ekranında `level:error` ile süzülebilir.
  - `error_counts` tablosu: gün, rota kalıbı ve tür başına bir sayaç tutar. **Yönetim paneli → Sistem → Sunucu hataları (son 7 gün)** bölümünde görünür. 30 günden eski kayıtları temizlik işi siler.
- **Kişisel veri yok:** İstek yolu, sorgu, başlık, çerez ve gövde kaydedilmez. Yalnız dosya kalıbı (`/[lang]/box/[slug]`) yazılır. Mesajdaki token benzeri diziler, e-posta adresleri ve uzun sayılar maskelenir.
- Beklenen hatalar (doğrulama, 401/404/429) sayılmaz. Bu kayıtlar yalnız gerçek arızaları gösterir.
- **Dikkat:** Next.js aynı hatayı ayrıca kendi biçiminde ve **maskesiz** olarak loglar. Bu yüzden kodumuzda hata mesajlarına token, e-posta ya da içerik koyulmaz (mevcut kod buna uyuyor). Barındırma panelindeki loglara erişim yalnız ekibe açık tutulmalı.
- Paneldeki `özet` (digest) değeri, Vercel logundaki aynı satırı bulmak için kullanılır.
- İstenirse ileride Sentry gibi bir servis aynı kancaya eklenebilir. Bunun için hesap ve onay gerekir, şu an gerekmiyor.

## 3. Yedekleme

| Ne | Nasıl | Sıklık | Not |
|---|---|---|---|
| Veritabanı | Supabase otomatik yedeği | Plana bağlı (günlük) | Saklama süresi ve PITR (anlık geri yükleme) plan özelliğidir; **doğrulanmalı**. |
| Veritabanı (elle) | `pg_dump` (aşağıda) | Her production migration'ından önce, 31 Aralık öğleden sonra | Dosya şifreli ve erişimi kısıtlı bir yerde tutulur; **Git'e girmez**. 90 gün sonunda silinir. |
| Medya (`memory-media`) | — | — | **Supabase veritabanı yedekleri Storage dosyalarını kapsamaz.** Dosyalar ayrıca yedeklenmez (bilinçli karar: kişisel medya kopyası çoğaltılmaz). Yanlışlıkla silmeye karşı koruma uygulama tarafındadır: silme yalnız onaylı akışlardan ve kuyruktan geçer. |
| Kod | Git + Vercel deploy geçmişi | Her commit | |

Elle yedek almak için (production bağlantı adresiyle, onaylı):

```bash
pg_dump "$DATABASE_URL_DIRECT" --format=custom --no-owner --file=sakli-kalsin-$(date +%Y%m%d-%H%M).dump
```

`DATABASE_URL_DIRECT`, Supabase'in **doğrudan bağlantı** adresidir (port 5432). Pooler adresi `pg_dump` için uygun değildir.

**Geri yükleme provası:** Yayından önce bu yedek bir kez staging projesine `pg_restore --clean --no-owner` ile yüklenmeli ve uygulama staging'de açılıp denenmeli. Prova edilmemiş yedek, yedek sayılmaz.

Gizlilik metni, silinen verinin yedeklerden "en geç 30 gün" içinde düştüğünü söyler. Hem Supabase'in yedek saklama süresi hem elle alınan yedeklerin saklanma süresi buna uymalıdır. Elle yedekler, kampanya silme tarihinden (31 Mart 2027) sonra en geç 30 gün içinde silinir.

## 4. Sürüm ve migration geri dönüş planı

**İlke:** Migration'lar yalnız ekleme yapar. Yeni tablo, yeni sütun veya genişletilmiş `check` olabilir; sütun silme ya da yeniden adlandırma olmaz. Böylece bir önceki uygulama sürümü yeni şemayla çalışmaya devam eder ve kod geri alınırken veritabanını geri almak gerekmez.

### Kod geri dönüşü

1. Vercel → Deployments ekranında son sağlam sürümü seçip **Instant Rollback** yapılır. Yeniden build gerekmez, saniyeler sürer.
2. `/api/health` çağrılır; `version` değerinin beklenen commit olduğu ve `status` değerinin `ok` olduğu doğrulanır.
3. `npm run smoke -- https://alanadi` çalıştırılır.
4. Sorunun nedeni ayrı bir dalda düzeltilir. Önce preview'da denenir, sonra onayla yayına alınır.

### Migration sorunu

1. Migration uygulanmadan önce elle yedek alınmış olmalıdır (Bölüm 3).
2. Migration dosyaları işlem (transaction) içinde çalışır; yarıda kalan migration hiç uygulanmamış sayılır.
3. Uygulanmış bir migration geri alınacaksa **ileri düzeltme** yapılır: tersini yapan yeni bir migration (`0010_…sql`) yazılır, önce staging'de denenir.
4. Veri bozulduysa son çare olarak yedekten geri yüklenir. Bu, yedekten sonraki kayıtları (yeni kutular ve hatıralar) kaybettirir, bu yüzden ürün sahibinin kararıdır.

### Acil durdurma anahtarları

Kod değiştirmeden **yönetim paneli → İşletme anahtarları** üzerinden açılır. Gerekçe yazmak zorunludur ve her değişiklik audit kaydına girer.

| Anahtar | Etki |
|---|---|
| `creation_paused` | Yeni kutu oluşturma durur. Mevcut kutular çalışır. |
| `submissions_paused` | Yeni hatıra ve düzenleme durur. |
| `uploads_paused` | Ses ve fotoğraf yükleme durur. Yazı ve şarkı bağlantısı çalışır (depolama veya maliyet sorunu için). |

Kutuların açılması bu anahtarlardan **etkilenmez**.

## 5. Kapasite

`npm run test:capacity` gerçek sunucu kodunu bellek içi Postgres (PGlite) üzerinde çalıştırır:

- Kutu oluşturma, e-posta doğrulama ve hatıra gönderimi yapılır.
- Ardından açılış anında bütün sahipler kutularını aynı anda açar.
- E-posta kuyruğu 5 dakikalık adımlarla boşaltılır. Sahte sağlayıcının her gönderimi gecikmelidir ve bir kısmı geçici hata verir.

PGlite tek bağlantılıdır. Ölçümler production Postgres'in eşzamanlı kapasitesini göstermez; **alt sınır ve gerileme ölçüsüdür**. Son ölçüm README'nin "Test sonuçları (Faz 7)" bölümündedir.

HTTP yük testi:

- `npm run load-test`, yalnız okuma yapan uçlara istek atar ve p50/p95/p99 gecikmelerini ve durum kodlarını raporlar.
- Uzak adres için `--confirm-remote` bayrağı gerekir. Bu test barındırma kotasını tüketir; **production'da değil, onayla preview'da** çalıştırılır.

Açılış gecesi için değerlendirme:

- **Kutu açılışı** e-postadan ve zamanlayıcıdan bağımsızdır. Sunucu saatine bakan tek bir karşılaştırmadır. Yük, sahip sayfası ve istatistik isteklerinden gelir. İstatistik ucu 30 sn CDN önbelleğindedir (`s-maxage=30`).
- **E-posta:** İşler 5 dakikada bir, 100'erli gruplar halinde ve sırayla gönderilir. Saatte en çok yaklaşık 1200 e-posta gider. Daha fazla doğrulanmış adres varsa hatırlatmalar sırayla gecikir; kutular yine zamanında açılır.
- **Sağlayıcı limiti (karar gerekli):** Resend'in ücretsiz planının günlük ve aylık gönderim limiti vardır. Açılış gecesi doğrulanmış adres sayısı bu limiti aşarsa hatırlatmaların bir kısmı ertesi güne kalır. Kayıt sayısı limite yaklaşınca ücretli plan kararı ürün sahibinindir. Güncel limit yayın öncesi doğrulanmalı.
- **Fonksiyon süresi:** 100 e-postalık bir zamanlayıcı çağrısı ölçümde p95 15.8 sn sürdü. Zamanlayıcı uçlarında `maxDuration = 60` tanımlı; seçilen planın bu süreye izin verdiği doğrulanmalı. Kesilen çağrıdaki işler 2 dk'lık lease sonunda yeniden alınır, kaybolmaz.
- **Veritabanı bağlantıları:** Transaction pooler (6543) kullanılmalıdır. Serverless örnekler doğrudan bağlantıyla bağlantı havuzunu tüketir.

## 6. Açılış gecesi (31 Aralık 2026) çalışma planı

Saatler TSİ'dir.

| Zaman | Yapılacak |
|---|---|
| 31 Ara 12.00 | Elle veritabanı yedeği. `npm run smoke -- https://alanadi`. Panelde kuyruk, hata ve zamanlayıcı durumuna bakılır. |
| 31 Ara 18.00 | **Kod donması:** gece yarısından 2 Ocak'a kadar deploy yapılmaz (acil geri dönüş hariç). |
| 31 Ara 23.00 | `/api/health` `ok` mi? Panelde `unlock_reminder` işleri `pending` görünüyor mu? |
| 1 Oca 00.00 | Açılış. Bir test kutusunun sahip sayfası açılış sahnesini gösteriyor mu? |
| 1 Oca 00.05–02.00 | Kuyrukta `sent` artıyor mu? `failed` var mı? Sunucu hataları artıyor mu? Vercel'de function hata oranı ve süresi. |
| 1 Oca sabah | Geri dönen (bounce) ve şikâyet sayıları; panelde şikâyet kuyruğu (açılış sonrası moderasyon yoğunlaşır). |

**Sorun çıkarsa:**

- E-posta gitmiyor: Kutular yine açıktır, panik yok. Önce sağlayıcının durum sayfasına bakılır. İşler geri çekilerek yeniden denenir; çift gönderim olmaz.
- Veritabanı yavaşsa: Supabase panelinden bağlantı sayısı ve CPU kontrol edilir. Gerekirse `uploads_paused` ve `creation_paused` anahtarlarıyla yazma yükü azaltılır.
- Yeni sürüm sorunluysa: Bölüm 4'teki geri dönüş uygulanır.
