# SAKLI KALSIN — Claude / Claude Code Proje Talimatları

> **Proje:** 2026 yıl sonu dijital hatıra kutusu  
> **İlk kampanya:** 1 Ocak 2027  
> **Öncelik:** Mobil öncelikli, üyelik gerektirmeyen, X üzerinden organik yayılan, güvenli ve düşük maliyetli bir web uygulaması.  
> **Sürüm:** 2.1 — 3 Aralık 2026, marka adı ve ana slogan güncellenmiştir; önceki ürün kararları korunmuştur.
> **Durum:** Geliştirme şartnamesi ve yapılacaklar listesi. Bu belge çalışan bir uygulama veya canlı servis kurulumu değildir.

---

## 0. Claude'a çalışma talimatı

Bu dosyayı projenin ana referansı olarak kullan. Benimle Türkçe iletişim kur; kod, değişken, dosya ve veritabanı isimleri İngilizce olabilir. Senior full-stack geliştirici, UI/UX tasarımcısı ve güvenlik odaklı ürün geliştiricisi gibi çalış. Kodların ne yaptığını gerektiğinde anlaşılır biçimde açıkla.

- [ ] Önce mevcut repository'yi ve package.json dosyasını incele. Boş proje ise altyapıyı kur; mevcut dosyaları gereksiz yere silme.
- [ ] Uygulamayı küçük, test edilebilir aşamalara böl. Önce planı ve dosya yapısını göster, sonra ilk aşamayı uygula. Her aşama sonunda değişiklikleri, test sonuçlarını ve sıradaki işi özetle.
- [ ] Güncel ve birbiriyle uyumlu kararlı paket sürümlerini seç; resmi dokümantasyonla API ve servis limitlerini doğrula. Sürüm numaraları uydurma.
- [ ] Çalışan kod üret; sahte API, işlevsiz buton, güvenlik yerine yalnızca görsel gizleme, tamamlanmamış TODO veya kullanıcıya gerçekmiş gibi sunulan demo veri bırakma.
- [ ] Bir özellik dış servis anahtarı gerektiriyorsa `.env.example` ve yerel kurulum yönergesi oluştur. Anahtar yokken güvenli biçimde hata ver veya açıkça işaretlenmiş geliştirme modu kullan.
- [ ] Sırları, gerçek kişisel verileri ve servis anahtarlarını Git'e yazma. Dış servislere gerçek e-posta gönderme, ücretli kaynak açma veya production'a deploy etme işlemlerini benim onayımla yap.
- [ ] Her aşamada lint, typecheck ve ilgili testleri çalıştır. Çalıştırılamayan testleri açıkça belirt. Güvenlik, tarih kilidi, mobil erişilebilirlik ve maliyet kontrolleri bitmeden yayınlanabilir ilan etme.
- [ ] `README.md` içinde kurulum, migration, storage, e-posta, cron, test ve deployment adımlarını güncel tut. Bu belgedeki tamamlanan maddeleri işaretle.

**İlk komut:** Bu dosyayı oku, repo durumunu incele, uygulama planını çıkar ve Faz 1'den başla. Büyük tasarım veya ürün kararlarını sessizce değiştirme. Belirtilmeyen küçük teknik ayrıntılarda makul varsayımlar yap ve bunları bildir.

---

## 1. Proje fikri ve ürün hedefi

**Saklı Kalsın**, insanların sevdiklerine dijital hatıralar bırakabildiği kişisel bir hatıra kutusu platformudur. Kullanıcı yalnızca görünen bir isim yazarak kutu oluşturur ve paylaşım bağlantısını X'te, WhatsApp'ta veya diğer sosyal platformlarda paylaşır. Arkadaşları hesap açmadan şarkı, yazılı hatıra, ses kaydı veya fotoğraf bırakabilir. Kutu sahibi 1 Ocak 2027 tarihine kadar hatıraların içeriğini göremez. Gönderici dört öğeyi tek hatırada birleştirebilir ve kapanışa kadar beş kez düzenleyebilir. Yeni yılın ilk günü kutusunu açabilir.

**Marka:** Saklı Kalsın (kesin ürün adı; alan adı ve marka uygunluğu henüz doğrulanmadı.)

**Ana slogan:** Zamanı geldiğinde aç.

**İngilizce slogan:** Open it when the time comes. (Önerilen çeviri; marka adı her iki dilde de Saklı Kalsın olarak kalır.)

**Kampanya mesajı:** 2026 bitmeden bana senden bir şey kalsın.

**Alt slogan:** Bir şarkı, bir ses, bir hatıra. Bazı şeyler unutulmasın diye.

**Hedef kitle:** X kullanıcıları, arkadaş grupları, çiftler, uzakta yaşayan arkadaşlar ve yıl sonunda kişisel hatıra toplamak isteyen herkes.

**Büyüme mekanizması:** Kutu oluştur → paylaş → arkadaş hatıra bırakır → arkadaş kendi kutusunu oluşturur → yeniden paylaşır.

**Başarı kriteri:** Yalnızca trafik değil; gerçekten oluşturulan kutular, başarılı hatıra gönderimleri, kutu başına hatıra sayısı ve hatıra bırakanların yeni kutu oluşturma oranı.

### Değiştirilmeyecek ürün kuralları

- Kutu oluşturmak ve temel hatıra türlerini göndermek ücretsizdir.
- Üyelik, şifre, telefon numarası ve e-posta zorunlu değildir.
- Kutu oluşturmak için tek zorunlu kullanıcı girdisi görünen isimdir. Gerçek isim olmak zorunda değildir; takma ad kabul edilir.
- Hatıra bırakan kişi de hesap açmaz. Gönderen adı isteğe bağlıdır; boş bırakılırsa anonim görünür.
- E-posta yalnızca isteğe bağlı açılış hatırlatması ve doğrulanan sahiplik erişimini kurtarma amacıyla kullanılabilir. Pazarlama listesine otomatik ekleme yoktur.
- Her kutunun iki farklı bağlantısı vardır: herkese açık gönderim bağlantısı ve gizli sahip erişim bağlantısı.
- Hatıralar varsayılan olarak özeldir. Açılıştan sonra kutu sahibi dilerse yayınlanmasına gönderen tarafından izin verilmiş hatıraları herkese açabilir; istediği an tekrar gizleyebilir. Gönderenin paylaşım izni yoksa ilgili hatıra özel kalır.
- Bir ziyaretçi aynı kutuya bir birleşik hatıra bırakabilir; hatıraya yazı, şarkı, fotoğraf ve ses kaydı birlikte eklenebilir. Göndericiye 5 başarılı düzenleme hakkı verilir; ilk gönderim hak sayılmaz. Yeni hatıra ve düzenleme kampanya kapanışında durur. Hesapsız kullanımda kişi başına kuralın teknik sınırları Bölüm 4.5'te tanımlanmıştır.
- Şarkı Spotify/YouTube linkiyle eklenir (5 Aralık 2026 ürün sahibi kararı: site içi katalog araması kaldırıldı; şarkı adı, sanatçı ve not isteğe bağlı alanlar olarak her zaman görünür). Ses kaydı en fazla 60 saniye. Arşiv ZIP indirme açılıştan sonra ücretsizdir.
- Google AdSense tek gelir modelidir; reklam yalnız ana sayfa ve gönderim başarı ekranında, uygunluk/onay sağlanırsa gösterilir. Premium, ücretli özellik, abonelik yok.
- Yönetici paneli kapsamlı ve güvenli olmalıdır; ana sayfada gerçek toplulaştırılmış istatistikler bulunur.
- Tarih kilidi tarayıcıda değil, sunucuda uygulanır. API, veritabanı veya storage yoluyla aşılamaz.
- İlk sürüm Türkçe ve İngilizce, mobil öncelikli ve 2026 yıl sonu kampanyasına odaklıdır. Her iki dil lansman gereksinimidir.

## 2. Kampanya takvimi ve tarih kuralları

| Ayar | Değer |
|---|---|
| Kampanya adı | Saklı Kalsın — 2027 Yılbaşı Hatıra Kutusu |
| Açılış zamanı | 1 Ocak 2027, 00.00 (Türkiye saati) |
| IANA saat dilimi | `Europe/Istanbul` |
| UTC açılış anı | `2026-12-31T21:00:00.000Z` |
| Varsayılan locale | `tr-TR` |
| Kampanya anahtarı | `new-year-2027` |

- [ ] Açılış tarihini sunucu yapılandırmasında veya campaigns tablosunda tek bir kaynaktan yönet. Tüm kutular aynı kampanya açılış anına bağlansın.
- [ ] Geri sayım gün/saat/dakika/saniye gösterebilir. Kullanıcının cihaz saatini değiştirmesi açılışı etkilememeli. Arayüz için sunucu saat farkı kullanılabilir; asıl yetki kontrolü sunucu saatine göre yapılmalı.
- [ ] `now >= unlock_at` olduğunda kutu içeriği açılır; cron veya e-posta servisi çalışmasa bile açılış gerçekleşir.
- [ ] Kesin karar: Açılış anında yeni hatıra gönderimi ve düzenleme kapanır; mevcut kutular görüntülenebilir, izinli paylaşım ayarları değiştirilebilir, arşivlenebilir ve silinebilir. Yeni kutu oluşturmanın da kapanması uygulama varsayımıdır. Tam sınırda gelen kayıtları sunucuda yeniden kontrol et. Kullanıcıya gönderim kapanışını önceden göster.
- [ ] Geliştirme ve test ortamlarında yakın tarihli ayrı test kampanyası kullan; production'da tarihi URL parametresiyle değiştirebilen hiçbir özellik bulunmasın.
- [ ] Sonraki yıl, doğum günü ve özel tarih kampanyalarına genişleyebilmek için tarih bilgisini bileşenlerin içine kopyalama.

## 3. Kullanıcı deneyimi ve sayfalar

### 3.1 Ana sayfa `/`

Amaç: Kullanıcı siteyi açtığında 5 saniyede ne yapacağını anlasın.

- [ ] Logo/yazı: `saklı kalsın.`
- [ ] Ana başlık/slogan: **Zamanı geldiğinde aç.**
- [ ] Kampanya alt başlığı: `2026 bitmeden bana senden bir şey kalsın.`
- [ ] Açıklama: `Sevdiklerin sana bir şarkı, bir mektup, bir fotoğraf veya ses kaydı bıraksın. Hatıralarını 1 Ocak 2027'de aç.`
- [ ] Belirgin geri sayım ve açılış tarihi.
- [ ] Dört hatıra türünün görsel olarak anlatılması.
- [ ] Gerçek canlı istatistikler: oluşturulan kutu, hediye edilen şarkı, toplam ses kaydı dakikası. Bölüm 10.1.
- [ ] Türkçe/English dil seçici; mobilde erişilebilir, seçimi kalıcı.
- [ ] AdSense için sayfa akışını bozmayan ayrı reklam alanı; onay veya izin yoksa hiç reklam gösterme.
- [ ] Birincil buton: `Hatıra kutumu oluştur`.
- [ ] Kısa açıklama: `Ücretsiz. Üyelik gerekmez.`
- [ ] Nasıl çalışır? Oluştur, paylaş, 1 Ocak'ta aç.
- [x] Gizlilik, kullanım koşulları, içerik kuralları ve iletişim bağlantıları. (Faz 6c: her sayfanın alt bilgisinde.)
- [x] Kampanya bitince uygun kapanış ekranı; yanlışlıkla aktif kutu oluşturma CTA'sı gösterilmesin. (Aşama sunucuda istek anında hesaplanır: toplama → açıldı → bitti; `/create` kapanışta form göstermez.)

### 3.2 Kutu oluşturma `/create`

Form minimum sürtünmeyle çalışmalı; e-posta veya hesap oluşturmak için kullanıcıyı zorlamamalı.

| Alan | Zorunluluk | Kural |
|---|---|---|
| İsmin | Evet | Takma ad olabilir; trim, 1–40 karakter |
| E-posta adresin (isteğe bağlı) | Hayır | Doldurulursa format kontrolü ve doğrulama |
| Açılış tarihi | Değiştirilemez | 1 Ocak 2027, 00.00 (TSİ) |

Form metni:

> **E-posta adresin (isteğe bağlı)**  
> Hatıra kutun açıldığında sana bir e-posta gönderelim. E-posta adresin arkadaşlarınla paylaşılmayacak. Boş bırakabilirsin.

- [ ] Boş e-posta ile form başarıyla gönderilebilsin; format hatası yalnızca doldurulmuş geçersiz adreste gösterilsin.
- [ ] E-posta verilirse doğrulama mesajı gönderilir; kullanıcı doğrulamayı tamamlamadan da kutusunu kullanabilir. Doğrulanmamış adrese yılbaşı hatırlatması gönderilmez.
- [ ] E-posta kullanım amacı formda açıkça açıklanmalı; hatırlatma tercihi bilinçli biçimde seçilmeli. Hukuki bilgilendirme ve gerekli onay mekanizmaları yayın öncesi doğrulanmalı.
- [ ] Kullanım koşulları ve gizlilik metni formun yanında erişilebilir olsun; gerekiyorsa ilgili onaylar ayrı ve açık gösterilsin. Pazarlama onayı istenmesin.
- [ ] Başarı sonrası paylaşım ve sahip erişim bilgisi gösterilsin. Ağ hatasında çift kutu oluşmasını önleyen idempotency kullan.

### 3.3 Kutu oluşturuldu ekranı `/created` (oturumla korunur)

- [ ] `Hatıra kutun hazır!` mesajı.
- [ ] Herkese açık gönderim bağlantısı, kopyalama butonu, X'te paylaşma, cihaz destekliyorsa native paylaşım.
- [ ] Gizli erişim bağlantısı ayrı bir bölümde, açık uyarı ile bir kez gösterilebilir; kullanıcı kopyalayabilir. Gizli bağlantı X paylaşımına asla dahil edilmez.
- [ ] `Bu bağlantı sadece sana ait. E-posta vermediysen bağlantıyı kaybettiğinde kutuna tekrar erişemeyebilirsin.`
- [ ] `Kutuma git` butonu. Aynı tarayıcı güvenli oturumla tekrar erişebilir; başka cihaz için kurtarma bağlantısı gerekir.
- [ ] E-posta verildiyse doğrulama durumu; yanlış adresi değiştirme veya hatırlatmayı kapatma seçeneği.
- [ ] Kopyalama ve paylaşım başarısı/hatası için erişilebilir geri bildirim.

### 3.4 Herkese açık hatıra bırakma sayfası `/h/[slug]`

Örnek başlık: `Deniz'in hatıra kutusu` (örnek isimdir).

> Bana senden bir şey kalsın. Bir şarkı, bir mektup, bir ses veya bir fotoğraf bırak. Ne bıraktığını 1 Ocak 2027'de öğreneceğim.

- [ ] Kutu sahibinin sadece görünen ismi ve kampanya bilgisi görünür; e-posta, sahip tokenı, hatıra içerikleri veya gönderenler görünmez.
- [ ] Dört tür için kart: Şarkı / Yazılı hatıra / Ses kaydı / Fotoğraf.
- [ ] Tek formda dört bağımsız alan: yazı, şarkı, ses ve fotoğraf; en az biri dolu olmak şartıyla dördü birden gönderilebilir. Her biri için ekle/değiştir/kaldır/önizle kontrolleri; birleşik gönderim tek hatıra sayılır.
- [ ] Aynı kutuya aynı tanınan gönderici yalnız bir hatıra oluşturur. Önceki hatırası varsa yeni form yerine `Hatıranı düzenle` ve kalan hak gösterilir.
- [ ] Şarkı için arama sekmesi ve bağlantı sekmesi; ses için kayıt ve ön dinleme; fotoğraf için yükleme/önizleme.
- [ ] Gönderenin kutu sahibine özel gönderim varsayılanı; ayrı ve işaretsiz `Kutu sahibi dilerse bu hatıramı herkese açık paylaşabilir` izni. İzin vermek gönderim şartı değildir.
- [ ] Gönderen adı isteğe bağlı; boş ise `Anonim`. Anonimlik alıcıya karşıdır, mutlak teknik anonimlik vaadi verilmez.
- [ ] `Hatıramı bırak` butonu. Gönderim sırasında loading ve yükleme durumu, çift gönderim koruması.
- [ ] Açılış tarihi, kutu sahibinin varsayılan özel erişimi ve izin verilirse açılış sonrası herkese açabilmesi açıkça anlatılır.
- [ ] Uygunsuz içerik bildirme ve gizlilik/kurallar erişimi.
- [ ] Olmayan, silinmiş, askıya alınmış veya gönderime kapanmış kutuda uygun hata/kapanış ekranı.

### 3.5 Hatıra gönderildi ekranı

- [ ] `2026'dan ona bir hatıra bıraktın. 🤎`
- [ ] `Hatıran 1 Ocak 2027'de açılacak.`
- [ ] Birincil CTA: `Sen de kendi hatıra kutunu oluştur`.
- [ ] Yeni kutu oluşturma bağlantısına isteğe bağlı anonim kampanya/referral etiketi ekle; kişisel veya gizli erişim bilgisi ekleme.
- [ ] Gönderimden sonra istemci tarafındaki geçici ses/fotoğraf verisini temizle.
- [ ] Gizli düzenleme bağlantısı, kopyalama ve saklama uyarısı; 5/5 hak başlangıcı. `Hatıranı düzenle` CTA'sı ve kalan hak. Düzenleme linki asla sosyal paylaşım URL'sine eklenmez.
- [ ] Başarı ekranındaki izinli AdSense alanı özel düzenleme tokenına, metne veya medya verisine erişemeyecek ayrı bir public, içeriksiz route üzerinde olsun. Gizli düzenleme bağlantısını reklamsız onay ekranında göster, reklama uygun başarı ekranına geçiş ayrı olsun. Kullanıcıyı reklam tıklamasına veya bu geçişe zorlama.

### 3.6 Kutu sahibi paneli `/box/[slug]`

Açılıştan önce:

- [ ] `Hatıraların seni bekliyor.`
- [ ] Sunucudan gelen toplam hatıra sayısı ve tür bazında adetler. Birleşik hatıra bir kez sayılır, türler ayrı ayrı artar.
- [ ] Her yeni kabul edilen hatıraya kutuda yeni bir anonim görsel nesne (zarf/plak/kaset/polaroid); Bölüm 5.1. İçerik veya gönderen bilgisi gösterme.
- [ ] Geri sayım ve tekrar paylaşma CTA'sı.
- [ ] Gönderen isimleri, mesaj önizlemeleri, dosya bağlantıları, şarkı adları ve medya metadata'sı döndürülmez.
- [ ] E-posta tercihini yönet, gönderimi kapat, kutuyu sil, kötüye kullanım desteğine ulaş.

Açılıştan sonra:

- [ ] `2026'dan sana kalanlar...` başlığı.
- [ ] Geri sayım sıfırlandığında sunucudan açılış durumunu doğrula, kutuyu yılbaşı gecesi animasyonuyla aç; ilk sonradan ziyarette de açılış animasyonu. `prefers-reduced-motion` ve atlama seçeneği. Bölüm 5.1.
- [ ] Hatıraları birleşik kartlar halinde, tarihe göre sıralı göster; tür filtresi, boş durum ekranı, zarf/plak/kaset/polaroid açılış animasyonları.
- [ ] Ücretsiz `Tüm hatıralarımı indir (ZIP)` butonu; Bölüm 8.2.
- [ ] `Kutumu herkese aç` / `Tekrar gizle` kontrolü, sadece izinli içerikler için önizleme ve açık onay. Public sayfa `/h/[slug]/memories`; varsayılan kapalı, 1 Ocak öncesi her koşulda kapalı.
- [ ] Şarkıyı orijinal servisinde aç, mektubu oku, ses kaydını oynat, fotoğrafı görüntüle.
- [ ] Her hatıra için silme ve şikâyet butonu; kutu için kalıcı silme onayı.
- [ ] Kullanıcı isterse kişisel içerik taşımayan bir istatistik kartını X'te paylaşabilir (örn. `2026'dan bana 24 hatıra kaldı`). Başka kişilerin sesi, fotoğrafı veya mesajı varsayılan olarak paylaşılmaz.

### 3.7 Sahip erişimi ve yardımcı sayfalar

- [ ] `/access/[slug]`: fragment içindeki gizli bağlantı tokenını güvenli oturuma dönüştüren erişim ekranı.
- [ ] `/edit/[slug]`: gizli gönderici tokenı ile hatırayı güvenli düzenleme oturumuna dönüştür; kalan haklar ve tarih kontrolü.
- [ ] `/h/[slug]/memories`: yalnızca açılıştan sonra, sahibi açmışsa ve gönderici paylaşım izni vermişse herkese açık salt okunur içerik.
- [x] `/admin`: yönetici giriş ve kapsamlı panel (Bölüm 11.1).
- [ ] `/recover`: doğrulanmış e-posta ile erişim kurtarma. Yanıtlar kutu/e-posta varlığını dışarıya sızdırmamalı.
- [ ] `/verify-email`: kısa ömürlü tek kullanımlık doğrulama akışı.
- [x] `/privacy`, `/terms`, `/community-guidelines`, `/contact`: gerçek veri işleme ve destek süreçlerini açıklayan sayfalar. (Faz 6c; veri sorumlusu/destek adresi env ile, hukukçu incelemesi yayın öncesi.)
- [x] `404`, erişim reddi, süresi dolmuş bağlantı, silinmiş kutu, servis hatası ekranları. (404 ve sahip erişim reddi önceden vardı; hata ekranına destek kodu + ana sayfa bağlantısı, kök düzen için iki dilli `global-error`.)

## 4. Hatıra türleri ve doğrulama kuralları

Bir hatıra bir birleşik kayıttır; `message`, `song`, `audio`, `photo` alanlarından en az biri dolu olmalıdır. Her alandan en fazla bir öğe. 60 saniye ve 5 düzenleme kesin ürün kuralıdır; diğer boyut/sayı limitleri başlangıç önerisidir ve sunucuda uygulanır.

| Alan | Zorunluluk | Limit / kural |
|---|---|---|
| Yazılı hatıra | İsteğe bağlı | 1–1500 karakter, boşsa null |
| Şarkı | İsteğe bağlı | 1 Spotify/YouTube bağlantısı veya katalog sonucu; not 500 karakter |
| Ses | İsteğe bağlı | 1 kayıt, en fazla 60 saniye ve önerilen 5 MiB |
| Fotoğraf | İsteğe bağlı | 1 görsel, önerilen 5 MiB ve 12 MP giriş |
| Gönderen adı | İsteğe bağlı | 1–40 karakter; boşsa anonim |
| Public paylaşım izni | İsteğe bağlı | Varsayılan false; ayrı açık seçim |

İlk gönderim ve her düzenleme aynı sunucu validasyonlarını geçmelidir. Hiçbir alan kalmayacak şekilde düzenleme yapılamaz; ayrı silme/geri çekme süreci tanımlanır.

### 4.1 Yazılı hatıra

- [ ] Canlı karakter sayacı, boşluk kontrolü, metni düz yazı olarak güvenli görüntüleme. HTML/Markdown çalıştırma yok.
- [ ] Mesaj örneği: `Belki sana hiç söylemedim ama iyi ki tanışmışız.`

### 4.2 Şarkı

- [ ] Kullanıcı Spotify veya YouTube şarkı/video linki yapıştırır. `https` ve izinli alan adı/yol şablonları üzerinden doğrula; güvenilmeyen host, yönlendirme, `javascript:` ve açık yönlendirme kabul etme.
- [ ] MVP için Spotify track ve standart YouTube video bağlantıları ile sınırlı kal. Desteklenen URL biçimlerini test et; YouTube linkinin mutlaka müzik olduğuna dair garanti verme.
- [ ] Şarkı adı ve sanatçı isteğe bağlı elle yazılabilir. Metadata otomatik gelmese de bağlantıyla gönderim çalışsın.
- [ ] Site içinden şarkı arama lansman özelliğidir. `MusicSearchProvider` adapter'ı kur; Spotify/YouTube resmi ve izinli arama servislerinin güncel kota, ticari kullanım, kimlik bilgisi ve erişim koşullarını doğrula. Uygun maliyetli/izinli en az bir katalogla gerçek sonuç döndür; ikinci katalog şart değildir. Arama sonuçları başlık, sanatçı, kaynak ve izinli görsel ile listelenir; seçilen sonuç normalize edilmiş resmi URL olarak kaydedilir.
- [ ] 2–3 karakter minimum, debounce, sayfalama, rate limit ve izin verilen kısa metadata cache. API anahtarları yalnız sunucuda. Arama servisinde hata/kota/izin sorunu olduğunda açık durum ve link yapıştırma alternatifi; sahte arama sonucu yok. Arama erişimi sağlanmadan tüm özellikler tamamlandı denmesin.
- [ ] Tam şarkı dosyası yüklenmesin, indirilmesin, yeniden barındırılmasın veya telifli müzik kaydı sunucudan dağıtılmasın. İlk sürümde resmi kaynağa güvenli dış bağlantı yeterli.
- [ ] Resmi embed isteğe bağlı; varsa güncel koşulları ve gizliliği doğrula. Otomatik oynatma yapma; resmi dış bağlantı yeterlidir.
- [ ] Link metadata'sı alınacaksa keyfi URL fetch etme; SSRF koruması ve izinli endpoint kullan.

### 4.3 Ses kaydı

- [ ] `MediaRecorder` ve `getUserMedia` ile HTTPS üzerinden mikrofon izni iste. İzin yalnızca kullanıcı kayıt düğmesine basınca istensin.
- [ ] Başlat/durdur, sayaç, 60 saniyede otomatik durdurma, yeniden kaydetme, ön dinleme ve silme özellikleri.
- [ ] İzin reddi, mikrofon yok, kayıt desteklenmiyor, sekme kapanıyor, ağ kesiliyor durumlarını yönet. Desteklenen cihazlarda dosyadan ses yükleme alternatifini sunabilirsin; aynı güvenlik ve limitler uygulanır.
- [ ] MIME tipini `MediaRecorder.isTypeSupported` ile belirle; mobil Safari ve Chrome format farklılıklarını hesaba kat. Oynatma için gerçek tarayıcı testi yap.
- [ ] Kayıt durunca veya bileşen kapanınca mikrofon track'lerini durdur; blob URL'lerini temizle.
- [ ] Sunucuda gerçek dosya tipini, boyutunu ve süresini doğrula. Client sayacı tek başına yeterli değil. Güvenli medya parser/worker kullan; 60 saniyelik süreyi doğrulayamıyorsan ses özelliğini yayına açma.
- [ ] Sadece özel storage'da sakla. Arayüzde kullanıcıya telifli müzik, başkalarının izinsiz ses kaydı ve hassas veri yüklememesi gerektiğini hatırlat.

### 4.4 Fotoğraf

- [ ] JPEG, PNG, WebP gibi desteklenen raster formatlar. SVG ve çalıştırılabilir içerik yok. HEIC ancak güvenli dönüşüm ve test varsa desteklensin; aksi halde anlaşılır hata göster.
- [ ] Dosya boyutu, gerçek dosya imzası ve çözünürlüğü sunucu tarafında doğrula. Decode sırasında kaynak limitleri uygula.
- [ ] Görseli güvenli yeniden encode et; EXIF ve GPS metadata'sını kaldır. Öneri: uzun kenar en fazla 1600 px, uygun kalite. Orijinali gereksiz yere saklama.
- [ ] Önizleme, değiştirme ve silme imkânı. Fotoğrafın paylaşım iznine sahip olduğunu kullanıcıya hatırlat.

### 4.5 Tek hatıra, beş düzenleme ve hesapsız gönderici yetkisi

- [ ] İlk ziyarette sunucu rastgele, imzalı/opaque bir gönderici oturumu oluşturur (HttpOnly/Secure/SameSite cookie). IP, ad, user-agent veya cihaz parmak izi kimlik olarak kullanılmaz. `(box_id, visitor_id)` unique constraint ilk gönderimi atomik olarak sınırlar; aynı tarayıcı başka kutuya hatıra bırakabilir.
- [ ] Hesap/e-posta zorunlu olmadığından farklı tarayıcı, cihaz veya cookie temizleme durumunda gerçek kişiyi kesin tanımak mümkün değildir. Kural tanınan anonim gönderici başına teknik olarak uygulanır; rate limit ve bot koruması kötüye kullanımı azaltır. Kesin kişi tekilliği vaat edilmez.
- [ ] İlk başarılı gönderimde düzenleme sayısı `0`; kalan `5`. En az 256 bit rastgele, hash'i tutulan gönderici düzenleme tokenı üret; örnek `/edit/<slug>#<token>`. İlk onay ekranında bir kez göster; kayıp bağlantı ve cookie halinde e-posta/hesap olmadığı için kurtarma garantisi yok. Sahip tokenından ayrı, sadece o hatıraya yetkili. Token exchange ve cookie güvenliği sahip akışıyla aynı; başka tarayıcıda geçerli link ile aynı kayda erişim.
- [ ] Düzenleme oturumu yalnız kendi hatırasını ve kalan hakkını kampanya kapanışına kadar okuyabilir; bu, alıcıya uygulanan tarih kilidinin kontrollü istisnasıdır. Başka hatıra veya kutu sahibi verisi dönmez. Gönderici kendi metin/medya önizlemesini açabilir.
- [ ] `PATCH` transaction: yetki + kampanya açık + kutu aktif/gönderime açık + `edit_count < 5` + beklenen version + tüm alanlar geçerli. Başarılı gerçek değişiklikte `edit_count += 1`, `version += 1`. Idempotency key ve optimistic locking ile çift tıklama/yarışta iki hak harcanmasın. Başarısız doğrulama, ağ tekrarları, aynı içerik ve iptal hak tüketmez.
- [ ] 5. başarılı düzenleme kabul, 6. reddedilir; ekranda `Kalan düzenleme hakkın: 0`. Kapanış anında düzenleme de kapanır; API 409/410 ve yerelleştirilmiş mesaj. İçerik silme/izin geri çekme talepleri ayrı gizlilik işlemleridir, düzenleme hakkını sıfırlamaz ve yeni kayıt hakkı oluşturmaz.
- [ ] Değiştirilen medya önce güvenli staging'e yüklenir; başarılı transaction sonrası eski dosya cleanup kuyruğuna girer. Hata halinde eski içerik korunur. Sayaç ve istatistikler değişen alanlara göre güncellenir; yeni hatıra/nesne oluşmaz. Eski içerik versiyonlarını gereksiz yere saklama.
- [ ] Gönderici aynı kutuya ikinci gönderim denediğinde kendi mevcut kayıt akışına yönlendir; ziyaretçi oturumunun başkalarının verilerini açmasına izin verme. Eşzamanlı gönderim, farklı kutular, token kaybı ve cookie temizleme testleri zorunlu.

## 5. Görsel tasarım ve UX

**Duygu:** Modern, sade yılbaşı tasarımı; nostaljik bir hatıra kutusu hissi. İnce kar taneleri, sıcak ışıklar, çam dalı ve ufak altın yıldızlar; plak, kaset, mektup ve polaroid. Klasik aşırı kırmızı-yeşil ve kalabalık süslemeler yok. Mobil öncelik; ana CTA ve geri sayım görsel hiyerarşinin merkezinde.

### Tasarım tokenları (öneri; vurgu rengi kesin tercih)

| Token | Renk |
|---|---|
| Background / gece | `#121C24` |
| Surface / kart | `#1D2B35` |
| Raised surface | `#2A3A44` |
| Primary / accent | `#FEDA75` |
| Text / krem | `#FFF5E6` |
| Muted text | `#C2CCD0` |
| Pine green / dekoratif | `#36574B` |
| Warm red / dekoratif | `#A85D57` |
| Error | `#F2A3A3` |
| Border | `#43515A` |

- Marka/başlık fontu tercihi: **Tropic Fresh**. Fontun ticari web kullanım lisansı, gerçek font dosyası ve Türkçe karakterleri doğrulanmadan dahil etme. Ürün sahibi uygun lisanslı WOFF2 dosyası sağlarsa self-host; aksi halde okunaklı, lisanslı bir alternatif ve CSS fallback kullan, farkı bildir. Gövde ve form yazıları için Inter veya erişilebilir lisanslı sans-serif. `ı İ ş Ş ç Ç ğ Ğ ü Ü ö Ö` kontrolü zorunlu. Ana CTA sarı `#FEDA75` üzerinde koyu metin; kontrastı test et.

- Kart köşeleri 16–24 px; butonlar yüksek kontrast, en az 44 px dokunma hedefi; form alanları belirgin.
- Şarkı = plak, yazı = zarf/mektup, ses = kaset veya dalga formu, fotoğraf = polaroid. Kendi SVG/ikonların veya lisanslı özgün asset kullan; rastgele internet fotoğraflarını kopyalama.
- Mobilde rahat tek sütun ve küçük kartlarda iki sütun; masaüstünde 2–3 sütun. 320 px'den itibaren yatay taşma olmamalı.
- Ana sayfa büyük başlık, geri sayım, tek ana CTA; hatıra bırakma sayfası gereksiz navigasyonsuz.
- İnce hover/transition; kutu açılışı, zarf açılması, plak dönüşü gibi hareketler sade olsun. Ses otomatik başlamasın.
- WCAG AA kontrast hedefle; klavye navigasyonu, görünür focus, ekran okuyucu etiketleri, form hata ilişkileri, `aria-live` geri bildirimleri ve reduced motion desteği.
- Skeleton/boş/yükleme/hata durumları gerçek kullanıcı akışlarının parçası olsun. Ağ yavaşken form girdileri mümkün olduğunca korunsun.

### 5.1 Hareket ve nostaljik açılış deneyimi

| Olay | Davranış |
|---|---|
| Ana sayfa | Hafif kar ve ışık parıltısı; düşük cihaz gücünde statik alternatif |
| Yeni hatıra | Kutuya yeni bir nesne düşer/yerleşir; kabul edilmiş toplam hatıra sayısı kadar mantıksal nesne |
| Birleşik hatıra | Tek ana nesne, varsa küçük tür işaretleri; düzenleme yeni nesne yaratmaz |
| 1 Ocak gece yarısı | Sunucu kilidi açıldığında kapak açılır, altın ışık, sade kar/yıldız animasyonu; kutu görünümüne geç |
| Yazı | Zarf açılır ve mektup ortaya çıkar |
| Şarkı | Plak kılıftan çıkar; plak animasyonu, resmi müzik bağlantısı |
| Ses | Kaset yerleşir, kullanıcı oynatınca ses dalgası hareket eder |
| Fotoğraf | Polaroid kartı görünür; kullanıcı tıklayarak büyütür |

- [ ] Yeni nesne animasyonu server-approved count değişimi ile tetiklenir. Sahip sayfasında düşük maliyetli 30–60 sn polling veya yetkili aggregate-only realtime; sekme görünmüyorsa durdur, hata/backoff uygula. Büyük kutularda görsel nesneleri grupla, tam sayı rozetle göster; DOM'a yüzlerce animasyon ekleme.
- [ ] Geri sayım sıfırlandığında tekrar API doğrulaması; bağlantı yoksa `Açılış doğrulanıyor` mesajı. Kilit kalkmadan hiçbir içerik istemciye gönderilmez. Açılış animasyonu atlanabilir, sonraki ziyaretlerde yeniden oynat düğmesi olabilir. Gece yarısı açık sekmede de çalışmalı.
- [ ] Ses dalgası: HTMLAudioElement + Web Audio API analyser veya gerçek önceden hesaplanmış waveform; play/pause/seek, süre göstergesi. Durdurulduğunda animasyon durur, audio context ve raf cleanup. Gerçek oynatma olmadan ses varmış gibi dalga gösterme. Tarayıcı desteklemiyorsa erişilebilir native player. Ses otomatik başlamaz.
- [ ] `prefers-reduced-motion`, düşük performanslı cihazlar, keyboard ve ekran okuyucu desteği; statik SVG/CSS tercih et, ağır video/3D zorunlu değil.
- [ ] 320/375/390/768/1440 px görsel testleri; hızlı yüklenen optimize edilmiş, lisanslı dekoratif assetler. Mobil X tarayıcısında da form ve geri sayım çalışır.

### 5.2 İki dil ve metin yönetimi

- [ ] Marka adı her iki dilde de `Saklı Kalsın`; ana slogan Türkçede `Zamanı geldiğinde aç.`, İngilizcede önerilen `Open it when the time comes.` Metinlerde, logo, sayfa başlıkları, e-posta gönderici adı, OG/X Card ve admin arayüzünde tek merkezi marka yapılandırması kullan. ASCII teknik slug gerekiyorsa `sakli-kalsin` kullan; doğrulanmamış alan adı yazma.
- [ ] `tr` ve `en` tam sözlükleri; varsayılan Türkçe, tarayıcı dili ve kullanıcının açık seçimini dikkate al. Dil değiştirme sırasında form girdileri korunur.
- [ ] Tüm sayfa, hata, admin temel etiketleri, tarih/sayaç, X paylaşım metni, OG, e-posta ve hukuki metinler iki dilde. Gönderilen kişisel içerikleri otomatik çevirme.
- [ ] E-posta locale kutuda saklanır, `Intl` ile tarih/sayı formatı; İngilizce arayüz aynı Türkiye saati açılış anını yerel karşılığı ve TSİ açıklamasıyla gösterir.
- [ ] Eksik translation key testi, UTF-8 ve font testleri.

## 6. Teknik mimari ve kurulum

| Katman | Önerilen çözüm |
|---|---|
| Web | Next.js App Router + TypeScript (strict) |
| Stil | Tailwind CSS + CSS variables |
| Bileşenler | Kendi erişilebilir UI bileşenleri, Lucide ikonları |
| Animasyon | Motion veya CSS (gereksiz kütüphane yükleme yok) |
| Veritabanı | Supabase PostgreSQL |
| Storage | Supabase Storage, private bucket |
| E-posta | Resend, transactional mail |
| Zamanlama | Vercel Cron veya güvenli eşdeğer zamanlayıcı + DB outbox |
| Validation | Zod ve sunucu tarafı dosya doğrulama |
| Yayınlama | Vercel veya uygun alternatif; ticari koşul ve limitleri doğrula |
| Test | Vitest + Playwright, DB/RLS entegrasyon testleri |
| Müzik arama | Resmi izinli katalog API adapter'ı; link fallback |
| ZIP | Akış tabanlı ZIP kütüphanesi veya kotalı private export worker |
| Yönetici | Ayrı Supabase Auth + MFA + role-based access; ziyaretçi hesabından bağımsız |
| Spam | Rate limit + CAPTCHA/Turnstile + metin kuralları + moderasyon |
| Reklam | Yalnız Google AdSense; onay, consent, page allowlist |
| i18n | Türkçe/İngilizce sözlük ve locale routing |

- [ ] Next.js ve Supabase kurulumu, environment kontrolü, TypeScript/lint ayarları.
- [ ] Sahiplik için bu ürüne özgü sunucu tarafı token/oturum sistemi; kullanıcıya klasik hesap ekranı sunulmayacak.
- [ ] Supabase service role anahtarı yalnızca server-only modüllerde. İstemciye asla gitmez. Veritabanı ve storage erişim kuralları varsayılan olarak kapalı.
- [ ] Küçük dosyalar için güvenli private geçici upload akışı; Next.js/Vercel request body limitlerini kontrol et. Gerekirse yalnızca belirli upload path'ine yetkili, kısa ömürlü signed upload kullan; finalized dosyalar ayrı private path'e taşınsın.
- [ ] Dosya doğrulama/re-encode işini güvenli Node runtime veya kaynak sınırları olan ayrı worker'da yap. Hosting ortamında medya araçlarının gerçekten çalıştığını test et.
- [ ] Ölçeklenebilir sayfalama, indeksler, limitler, bağlantı havuzu ve büyük blob'ları veritabanı yerine storage'da tutma.
- [ ] Açılış günü hatıra erişimi ile e-posta gönderimini birbirinden ayır. Cron gecikse bile kutu tam tarihinde açılır.

### Önerilen repo yapısı

```text
src/
  app/
    page.tsx
    create/page.tsx
    created/page.tsx
    h/[slug]/page.tsx
    box/[slug]/page.tsx
    access/[slug]/page.tsx
    edit/[slug]/page.tsx
    h/[slug]/memories/page.tsx
    submitted/page.tsx
    admin/
    recover/page.tsx
    verify-email/page.tsx
    privacy/page.tsx
    terms/page.tsx
    community-guidelines/page.tsx
    contact/page.tsx
    api/
      boxes/route.ts
      boxes/[slug]/route.ts
      boxes/[slug]/memories/route.ts
      boxes/[slug]/uploads/route.ts
      boxes/[slug]/share-stats/route.ts
      owner/session/route.ts
      owner/recovery/route.ts
      owner/email/route.ts
      owner/memories/[id]/route.ts
      owner/memories/[id]/media/route.ts
      owner/box/route.ts
      sender/session/route.ts
      sender/memory/route.ts
      sender/media/route.ts
      music/search/route.ts
      stats/route.ts
      public/boxes/[slug]/memories/route.ts
      public/boxes/[slug]/media/[id]/route.ts
      owner/export/route.ts
      admin/
      reports/route.ts
      cron/reminders/route.ts
      cron/cleanup/route.ts
  components/
    ui/
    landing/
    memory/
    box/
    audio/
    share/
  lib/
    server/
      db.ts
      storage.ts
      owner-auth.ts
      sender-auth.ts
      admin-auth.ts
      music-provider.ts
      moderation.ts
      export.ts
      stats.ts
      rate-limit.ts
      mail.ts
      campaign.ts
      media-validation.ts
    validation/
    i18n/
    utils/
  styles/
  types/
  tests/
supabase/
  migrations/
  seed.sql
public/
  images/
  icons/
.env.example
README.md
```

Bu yapıda gerektiğinde route grupları ve service modülleri eklenebilir. Her route'un kimlik, yetki ve tarih kontrolünü açıkça tanımla.

### Environment örneği (değerler gerçek anahtar değildir)

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
RESEND_API_KEY=
MAIL_FROM=
CRON_SECRET=
OWNER_TOKEN_PEPPER=
SESSION_SECRET=
OUTBOX_ENCRYPTION_KEY=
RATE_LIMIT_SECRET=
CAMPAIGN_KEY=new-year-2027
SENDER_TOKEN_PEPPER=
MUSIC_PROVIDER_API_KEY=
BOT_CHALLENGE_SECRET=
NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY=
NEXT_PUBLIC_ADSENSE_CLIENT_ID=
NEXT_PUBLIC_ADSENSE_HOME_SLOT=
NEXT_PUBLIC_ADSENSE_SUCCESS_SLOT=
ADS_ENABLED=false
```

Kullanılmayan değişkenleri ekleme; gerekli ek değişkenleri dokümante et. Public olarak işaretlenen hiçbir env değişkeni sır içermesin. Production ve test veritabanları ayrı olmalı.

## 7. Veritabanı tasarımı

PostgreSQL migration dosyaları oluştur; aşağıdaki şema kavramsal referanstır. Gerçek SQL'de veri tipleri, `NOT NULL`, check constraint, unique index, foreign key, RLS, transaction ve silme davranışlarını açıkça belirt. Zaman alanları `timestamptz` olmalı. UUID ve public slug farklı amaçlara hizmet eder.

| Tablo | Önemli alanlar | Amaç |
|---|---|---|
| `campaigns` | `id`, `key`, `unlock_at`, `submissions_close_at`, `created_at` | Kampanya ve zaman kuralları |
| `boxes` | `id`, `campaign_id`, `public_slug`, `display_name`, `status`, `accepting_memories`, `created_at`, `deleted_at`, `visibility`, `locale` | Hatıra kutusu |
| `box_owner_credentials` | `box_id`, `token_hash`, `created_at`, `revoked_at` | Gizli sahip bağlantısının doğrulaması |
| `owner_sessions` | `id`, `box_id`, `session_hash`, `expires_at`, `revoked_at` | Güvenli sahip oturumları |
| `box_emails` | `box_id`, `email`, `verified_at`, `reminder_opt_in`, `updated_at` | İsteğe bağlı ve özel e-posta bilgisi |
| `email_tokens` | `id`, `box_id`, `token_hash`, `purpose`, `expires_at`, `used_at`, `email_version` | Tek kullanımlık doğrulama/kurtarma tokenları |
| `visitors` | `id`, `session_hash`, `created_at`, `expires_at` | Hesapsız gönderici kimliği |
| `memories` | `id`, `box_id`, `visitor_id`, `sender_name`, `message`, `song_url`, `song_title`, `artist_name`, `song_note`, `audio_asset_id`, `photo_asset_id`, `public_consent`, `status`, `edit_count`, `version`, `created_at`, `updated_at`, `deleted_at` | Birleşik hatıra, 5 düzenleme |
| `sender_credentials` | `memory_id`, `token_hash`, `created_at`, `revoked_at` | Gizli düzenleme bağlantısı |
| `sender_sessions` | `id`, `memory_id`, `session_hash`, `expires_at`, `revoked_at` | Yalnız tek hatıra düzenleme oturumu |
| `mutation_idempotency` | `scope`, `key_hash`, `request_hash`, `result_ref`, `expires_at` | Çift işlem koruması |
| `campaign_stats` | `campaign_id`, `box_count`, `song_count`, `audio_duration_ms`, `updated_at` | Tutarlı ve toplulaştırılmış sayaçlar |
| `export_jobs` | `id`, `box_id`, `status`, `private_path`, `expires_at`, `created_at` | ZIP gerekiyorsa geçici iş kuyruğu |
| `admin_roles` | `auth_user_id`, `role`, `active` | Yönetici rolü |
| `admin_audit_logs` | `id`, `admin_id`, `action`, `target_id`, `reason`, `created_at` | İçerik ve sır içermeyen denetim izi |
| `media_assets` | `id`, `box_id`, `storage_path`, `mime_type`, `size_bytes`, `duration_ms`, `width`, `height`, `status`, `created_at` | Özel ses/fotoğraf dosyaları |
| `upload_intents` | `id`, `box_id`, `object_path`, `type`, `expires_at`, `status` | Geçici dosya yükleme yetkileri |
| `email_outbox` | `id`, `box_id`, `kind`, `dedupe_key`, `status`, `scheduled_at`, `attempts`, `next_attempt_at`, `provider_message_id`, `last_error_code`, `sent_at` | E-posta kuyruğu ve yeniden deneme |
| `reports` | `id`, `box_id`, `memory_id`, `reason`, `status`, `created_at`, `resolved_at` | İçerik şikâyetleri |
| `rate_limit_buckets` | `key_hash`, `window_start`, `count`, `expires_at` | Gerekirse dağıtık istek limiti |

### Kurallar ve indeksler

- [ ] `public_slug` tahmin edilmesi zor, kriptografik rastgele ve unique olsun; örn. en az 96 bit rastgelelik. Public slug bir sahiplik anahtarı değildir.
- [ ] `memories` en az bir içerik alanı dolu olacak; `edit_count BETWEEN 0 AND 5`, `version >= 1`, `UNIQUE(box_id, visitor_id)` (silme sonrası yeniden gönderimi önlemek için gerektiğinde veri içermeyen kısa ömürlü tombstone). `visibility` private/public; `public_consent` default false. Durum alanları kısıtlı değerler.
- [ ] İki ayrı medya FK'sı; fotoğraf yalnız photo, ses yalnız audio. Her ikisi aynı kutuya ait ve finalized olmalı. Kimlik/session/consent bilgilerini public view'dan çıkar.
- [ ] Başarılı ekleme, düzenleme, silme, moderasyon ve sayaç güncellemesi aynı DB transaction veya doğrulanabilir reconciliation içinde. Açılış ve edit count kontrolü atomik. Idempotency sonucu gizli tokenı açık metin saklamamalı; token recovery gerekiyorsa kısa ömürlü şifreli veya güvenli oturum yaklaşımı seç.
- [ ] Bir kutuya ait medya başka kutunun hatırasına bağlanamaz. Finalized dosya tek bir hatıraya bağlanır. Upload intent tekrar kullanılamaz.
- [ ] `memories(box_id, created_at, id)`, `memories(box_id, status)`, `email_outbox(status, next_attempt_at)`, `email_tokens(token_hash)` ve gereken diğer sorgu indekslerini ekle.
- [ ] Hatıra ekleme ve kampanya kapanış kontrolü aynı güvenilir sunucu işlemi içinde gerçekleşsin; yarış durumlarında limit ve kapanış korunmalı.
- [ ] E-posta tercihi ayrı ve özel tabloda; public view/API kesinlikle içermez.
- [ ] Tüm özel tablolarda RLS etkin; anonim istemciye doğrudan select/insert/update/delete izni verme. Public veriyi server-side API üzerinden açık allowlist ile döndür. Service-role RLS'yi aşabildiğinden server route'larının sahiplik kontrolleri ayrıca zorunludur.
- [ ] Özel storage bucket: `memory-media`; geçici yüklemeler için ayrı prefix/bucket ve cleanup. Açık public-read policy bulunmasın.
- [ ] Silme işlemlerinde ilişkili storage nesnelerini ve e-posta kuyruğunu da ele al. DB ile storage arasında yarım kalan silmeleri güvenli bir cleanup kuyruğuyla tamamla. Yedeklerde kalan kopyaların süresini gizlilik metninde doğru belirt.
- [ ] Migration'lar sıralı ve yeniden üretilebilir olsun; gerçek kullanıcı verisi içermeyen seed hazırla.

## 8. API sözleşmesi ve erişim güvenliği

| Method + örnek route | Erişim | İşlev |
|---|---|---|
| `POST /api/boxes` | Public, rate limited | Kutu oluştur, iki bağlantı üret, varsa doğrulama e-postasını kuyruğa al |
| `GET /api/boxes/:slug` | Public | Yalnızca isim, kampanya, gönderime açık mı, açılış zamanı |
| `POST /api/boxes/:slug/uploads` | Public, rate limited | Kısıtlı ve kısa ömürlü upload intent oluştur |
| `POST /api/boxes/:slug/memories` | Public, rate limited | Hatıra doğrula ve kaydet; gerekiyorsa upload finalize et |
| `POST /api/sender/session` | Gizli gönderici tokenı | Düzenleme oturumu oluştur |
| `GET /api/sender/memory` | Gönderici oturumu, kapanış öncesi | Sadece kendi hatırası ve kalan hak |
| `PATCH /api/sender/memory` | Gönderici oturumu, kapanış öncesi | Atomik düzenleme, 5 hak ve version kontrolü |
| `GET /api/sender/media` | Gönderici oturumu, kapanış öncesi | Sadece kendi dosyasına önizleme |
| ~~`GET /api/music/search`~~ | — | Kaldırıldı (5 Aralık 2026 ürün kararı) |
| `GET /api/stats` | Public, cache | Toplulaştırılmış gerçek sayaçlar |
| `GET /api/public/boxes/:slug/memories` | Public, açılış + izin | Yalnız herkese açılmış izinli içerikler |
| `GET /api/public/boxes/:slug/media/:id` | Public, açılış + izin | Her istekte yetki kontrolü, no-store proxy |
| `POST /api/owner/export` | Sahip oturumu, açılış sonrası | Ücretsiz ZIP üret/başlat |
| `GET /api/owner/export/:id` | Sahip oturumu, açılış sonrası | Kendi ZIP dosyası veya iş durumu |
| `GET/PATCH /api/admin/...` | Admin Auth, MFA, RBAC | İstatistik, moderasyon ve operasyon; audit |
| `POST /api/owner/session` | Gizli token | Tokenı güvenli cookie oturumuna dönüştür |
| `POST /api/owner/recovery` | Public, rate limited | Doğrulanmış e-postaya tek kullanımlık erişim bağlantısı iste |
| `GET /api/owner/box` | Sahip oturumu | Tarih öncesi adetler; tarih sonrası sayfalanmış hatıralar |
| `PATCH /api/owner/box` | Sahip oturumu | Gönderimi kapatma, açılıştan sonra private/public ayarı ve izinli kutu ayarları |
| `DELETE /api/owner/box` | Sahip oturumu + onay | Kutu, veriler ve bekleyen e-postaları silme sürecine al |
| `PATCH /api/owner/email` | Sahip oturumu | E-posta tercihini değiştir, yeniden doğrulama |
| `DELETE /api/owner/memories/:id` | Sahip oturumu, açılış sonrası | Tek hatıra silme |
| `GET /api/owner/memories/:id/media` | Sahip oturumu, açılış sonrası | Doğrulanmış private medya erişimi |
| `POST /api/reports` | Uygun public/sahip erişimi | İzinli şikâyeti kaydet |
| `POST /api/cron/reminders` | Cron secret veya güvenilir platform kimliği | Zamanı gelen e-posta işlerini gönder |
| `POST /api/cron/cleanup` | Cron secret veya güvenilir platform kimliği | Süresi dolan upload, token, oturum, silme işlerini temizle |

Route taslağıdır; kullanılan zamanlayıcı yalnızca GET çağırıyorsa korumalı GET handler ekle ve güncel platform belgelerini kontrol et. Side-effect içeren endpoint'ler için uygun cache ve tekrar çağrı koruması uygulanmalı.

### Kutu sahibinin güvenli erişimi (hesap olmadan)

- [ ] Her kutuda CSPRNG ile en az 256 bit rastgele sahip tokenı üret. Veritabanında yalnızca güçlü hash/HMAC tut. Tokenı hiçbir log, analytics, hata raporu veya public response'a yazma.
- [ ] Public link örneği: `https://<domain>/h/<slug>`.
- [ ] Gizli link örneği: `https://<domain>/access/<slug>#<secret-token>`; URL fragment'ı normal HTTP isteklerinde sunucuya veya referrer'a gönderilmez. Erişim sayfasında üçüncü taraf script/analytics kullanma. Tokenı client üzerinden HTTPS POST ile doğrulat, ardından `history.replaceState` ile fragment'ı kaldır. Tokenı e-posta veya başka üçüncü taraf URL parametresine yazma.
- [ ] İlk oluşturma yanıtında gizli linki sahibine göster; aynı zamanda HttpOnly, Secure (production), SameSite uygun değerli, dar kapsamlı cookie ile oturum kur. Token/oturum localStorage'da tutulmasın.
- [ ] Cookie oturumu her istekte doğrulanmalı. Çoklu kutu oluşturma senaryosunda oturumun kutu kapsamı karışmamalı; başka slug/UUID ile IDOR mümkün olmamalı.
- [ ] CSRF koruması: state-changing isteklerde Origin/Host kontrolü ve gerekli CSRF mekanizması. Cookie alanı ve path'i sınırlandır.
- [ ] Özel sayfalar ve API yanıtları `Cache-Control: private, no-store` ve uygun noindex/referrer policy. Next.js ISR, CDN veya framework cache'e özel içerik girmez.
- [ ] Kutu sahibi tokenı kaybeder ve doğrulanmış e-posta yoksa otomatik kurtarma yapılamaz. Sadece isim veya public slug ile erişim verilmez. Doğrulanmış e-posta varsa tek kullanımlık kurtarma ile erişim/credential rotation yapılabilir.
- [ ] Kutu silindiğinde veya sahip bağlantısı yenilendiğinde eski yetkiler ve bekleyen linkler gerekli şekilde iptal edilsin.

### Tarih kilidi: kritik güvenlik gereksinimi

```text
canReadRecipientOrPublicMemory =
  boxIsActive AND serverNow >= campaignUnlockAt
  AND memoryBelongsToBox AND memoryIsAvailable
  AND (validOwnerSessionForBox OR
       (boxVisibility == public AND memoryPublicConsent == true))

canReadOwnDraftForEdit =
  validSenderSessionForMemory AND boxIsActive
  AND memoryBelongsToSender AND memoryIsAvailable
  AND serverNow < submissionsCloseAt
```

- [ ] Bu koşulu içerik listesi, tekil hatıra, indirme, medya, export gibi her özel okuma yolunda uygula. HTML içine, hydration payload'a, RSC/metadata'ya veya gizli DOM'a erken içerik yerleştirme.
- [ ] Alıcı ve public istemci için açılıştan önce sadece tür bazlı adetler; şarkı URL'si, gönderen adı veya içerik satırları yok. Sadece doğrulanmış göndericinin kendi düzenleme akışı ve denetimli moderasyon ayrı istisnalardır.
- [ ] Private storage nesneleri için ancak yetki ve tarih kontrolünden sonra kısa süreli signed URL üret veya authenticated streaming proxy kullan. Signed URL paylaşılırsa süre bitene kadar erişilebileceğini hesaba kat; mümkün olan en kısa süreyi kullan ve loglardan çıkar.
- [ ] Sahiplik ve tarih kontrolleri media path veya id değiştirildiğinde de geçerli olmalı. Süresi geçmiş veya silinmiş dosyalar yeniden erişilebilir olmamalı; kısa signed URL'nin geçerlilik penceresini hesaba kat.

### 8.1 Herkese açma ve gizlilik

- [ ] Kutular varsayılan private. Açılıştan sonra sahibi bir önizleme ve onay ile `visibility=public` yapabilir. Public görünüm yalnız `public_consent=true` ve moderasyonda uygun durumdaki hatıraları döndürür; izin yoksa private içerik kalır.
- [ ] Kutu sahibinin e-postası, tokenlar, visitor id, düzenleme sayısı, teknik metadata asla public değil. Anonim isim anonim kalır; public dosyalar da EXIF içermemeli. Public sayfa noindex; erişim için linki bilmek yeterlidir, kopyalanmayı engelleme garantisi yok.
- [ ] Tekrar private yapıldığında public API ve medya proxy erişimi anında kesilir; public içerik için kalıcı/signed CDN URL veya cache kullanma. İndirilmiş/kopyalanmış içerikler geri alınamaz; açıkça uyar.
- [ ] Gönderici izin geri çekme ve içerik silme talebi, gizli gönderici yetkisiyle veya destek süreciyle yapılabilir; kapanış/5 hak sınırlaması gizlilik haklarını engellemez. Moderasyon ve silme her erişim yolunda uygulanır.

### 8.2 Ücretsiz ZIP arşivi

- [ ] Yalnız kutu sahibine ve `serverNow >= unlock_at` durumunda. Public kutu ziyaretçilerine toplu arşiv yok. Silinmiş/karantinadaki kayıtları dahil etme.
- [ ] `README.txt`, `memories.json`, okunabilir `hatiralar.txt`, `photos/`, `audio/`, şarkıların resmi URL ve başlıklarının bulunduğu `songs.csv`/`songs.txt`. Gönderen adı veya anonim etiketi ve tarihler; e-posta/token/IP/ziyaretçi id yok. Kullanıcının seçili dilinde okunabilir içerik. Telifli şarkı dosyası veya platformdan indirilmiş müzik yok. (5 Aralık 2026 ürün sahibi kararı: düzen kişi klasörlerine geçti — `Saklı Kalsın/<gönderen>/Hatıra.txt`, `Ses kaydı.*`, `Fotoğraf.*`; şarkılar yalnız `Hatıra.txt` içinde, ayrı `songs.csv` yok; kökte `Beni Oku.txt`, `memories.json` ve internetsiz açılan `Hatıra Albümü.html`.)
- [ ] UTF-8, güvenli benzersiz dosya adları, path traversal ve CSV formula injection koruması. ZIP'i belleğe tamamen almadan stream et veya sınırlı worker ve private geçici storage kullan. Hosting timeout/body/egress limitlerini gerçek verilerle test et.
- [ ] Öneri: kutu başına bir eşzamanlı export, 10 dakikada bir yeni üretim; gerektiğinde yeniden indirilebilir kısa süreli iş. Limit aşımında açık uyarı ve yeniden deneme. İndirme ücretsiz, reklam izlemesi gerekmez.
- [ ] Geçici ZIP önerilen 1 saat sonunda silinir. İndirme anında tekrar sahiplik, tarih, kutu aktifliği ve export snapshot/version kontrolü; silme veya consent/karantina değişimi varsa eski export iptal/yeniden üretim. İndirilen dosyanın kullanıcı cihazında geri alınamayacağını bildir.

## 9. E-posta hatırlatma sistemi

**Ana kural:** E-posta yazmak zorunlu DEĞİL. Kullanıcı e-posta vermeden kutu oluşturur, paylaşır ve sakladığı gizli bağlantıyla 1 Ocak'ta kutusuna erişir. E-posta özelliği ayrı bir kolaylıktır; uygulamanın ana akışını engellemez.

### 9.1 Doğrulama

- [ ] E-posta girilmişse formun açıklamasında hatırlatma amacı görünür; doğrulama bağlantısı gönderilir. Kullanıcı kutu oluşturma sonucunu beklemeden görür.
- [ ] Doğrulama linki tek kullanımlık, kısa süreli (öneri: 24 saat), hash ile saklanan token içerir. E-posta değiştiğinde eski doğrulama ve bekleyen işler iptal edilir.
- [ ] E-posta doğrulama/yeniden gönderme işlemlerine limit koy; üçüncü kişilerin adreslerine spam atılmasını engelle. Gönderici domaini SPF/DKIM/DMARC yapılandırması, bounce ve complaint işlemleri kontrol edilmeli.
- [ ] Token doğrulamada link tarayıcılarının GET ile otomatik tüketmesini önle; kullanıcı tarafından yapılan açık POST onay adımı kullanılabilir.
- [ ] E-posta boş veya doğrulanmamış ise yılbaşı hatırlatması yok. Kullanıcı hatırlatmayı kapatabilir. E-posta adresi arkadaşlarına, sosyal paylaşım görseline ve public API'ye gitmez.

### 9.2 1 Ocak e-postası

- [ ] `scheduled_at` kampanyanın açılış zamanına eşit veya daha sonra olsun. Uygulamada kutular tam 00.00'da açılsa da servis kapasitesi nedeniyle maillerin kademeli ulaşabileceğini belirt. Teslimatın tam saniyesi garanti edilmez.
- [ ] DB outbox içinde kutu/kampanya/iş türü başına unique dedupe anahtarı kullan. Yalnız aktif, doğrulanmış, hatırlatmaya izin veren kutuları gönderim anında yeniden kontrol et.
- [ ] Cron job zamanı gelen işleri batch halinde claim eder; transaction + güvenli locking/lease ile iki worker aynı işi göndermesin. Provider idempotency destekliyorsa kullan. Belirsiz provider yanıtında körlemesine tekrar göndermeden reconcile et.
- [ ] Geçici hatalarda sınırlı exponential backoff; kalıcı hatada failed durumuna al ve kontrol panelinde kişisel veri içermeyen özet göster. Rate limit ve günlük gönderim kotasını aşma.
- [ ] E-posta içeriğinde hatıraların kendisi, gönderen adları, özel dosyalar veya kalıcı sahip tokenı bulunmasın. CTA, kutu slug'ı ile kurtarma sayfasına gidebilir. Kullanıcı aynı tarayıcıda oturumluysa kutusu doğrudan açılır; değilse doğrulanmış adres üzerinden kısa ömürlü tek kullanımlık erişim bağlantısı alır. Böylece kalıcı gizli tokenı yeniden saklamak gerekmez.
- [ ] Unverified, opted-out, silinmiş kutu ve e-posta vermeyen kişilerin reminder job'ları çalışmamalı.
- [ ] Mail provider başarısız olduğunda kutu açılışı çalışmaya devam etmeli.
- [ ] Geliştirme ortamında mail sink/test alıcısı kullan, gerçek yılbaşı e-postalarını testte gönderme.

**Konu:** Saklı Kalsın — Artık zamanı geldi. 🤎

```text
Mutlu yıllar!

Geçtiğimiz yıl sevdiklerinden sana bir hatıra bırakmalarını istemiştin.
Belki bir şarkı, belki birkaç cümle, belki yıllar sonra yeniden duymak isteyeceğin bir ses...

Artık beklemene gerek yok.
Hatıra kutun açıldı.

[Hatıralarını keşfet]

Yeni yıl sana güzel hatıralar getirsin.
Sevgiler,
saklı kalsın.
```

Hem HTML hem düz metin versiyonunu hazırla; tek CTA, sade marka görünümü. İstatistik veya kişisel içerik kullanmak zorunlu değil. Hatırlatma tercihini iptal etme yolu sun.

## 10. X paylaşımı ve yayılma stratejisi

### Kutu sahibi için varsayılan paylaşım metni

```text
2026 bitmeden bana senden bir şey kalsın.

Bir şarkı, bir fotoğraf, küçük bir mektup ya da sesin…
Ne bıraktığını 1 Ocak 2027'ye kadar öğrenemeyeceğim.

Zamanı geldiğinde açacağım. 🤎

[HERKESE AÇIK HATIRA KUTUSU BAĞLANTISI]
```

### Proje lansman paylaşımı (site çalışır duruma gelince)

```text
2026 bitmeden insanlar birbirlerine bir şeyler bıraksın istedim.

Bir şarkı, bir mektup, bir fotoğraf ya da bir ses kaydı.
Kendi hatıra kutunuzu oluşturuyorsunuz, sevdikleriniz içine hatıralar bırakıyor.
1 Ocak 2027'ye kadar hiçbirini göremiyorsunuz.

Ücretsiz, üyelik yok.

Saklı Kalsın. Zamanı geldiğinde aç. 🤎
[ANA SAYFA URL'Sİ]
```

### Teknik ve ürün yapılacakları

- [ ] X web intent URL'si ile metin ve public bağlantıyı doğru encode et. X'in güncel paylaşım parametrelerini kontrol et; API entegrasyonu veya OAuth zorunlu değil.
- [ ] Public link kopyalama, WhatsApp ve destekleyen cihazlarda Web Share API; paylaşım metnini düzenlemeye izin ver.
- [x] OG title, description, image; X Card metadata. (6d) 1200×630 önerilen paylaşım görseli, marka ve kampanya tarihi. Kullanıcıya özel metadata yalnız görünen isim içerir; güvenli escape ve uzunluk sınırı uygula.
- [x] (6d: robots.txt + sitemap; /h/ önizleme botları için açık, noindex) Gizli erişim, yönetim, doğrulama ve kurtarma sayfalarına noindex ve üçüncü taraf analytics yasağı. Sitemap yalnız uygun public marketing sayfalarını içersin; bireysel kutuların arama motorlarında listelenmemesi önerilir. Sosyal önizleme robotlarının public paylaşım kartına erişimini bozma.
- [ ] Hatıra gönderim başarısından sonra `Sen de kendi hatıra kutunu oluştur` CTA'sı. Kutu sahibi panelinde yeniden paylaşım CTA'sı.
- [ ] Sahte kullanıcı sayısı, yapay sosyal kanıt, otomatik X spam'i yok.
- [x] (6d: event_counts, çerezsiz/kimliksiz) Gizlilik dostu ve toplulaştırılmış event ölçümü: `box_created`, `share_clicked`, `memory_submitted`, `create_from_success`, `email_verified`, `box_opened`. İçerik, ses, e-posta, özel token, tam kişisel URL event payload'ına eklenmez. Gerekli cookie/analytics izinleri doğrulanır.
- [ ] Paylaşım önizlemesi gerçek X ve mobil WhatsApp tarayıcılarında test edilir. Özellikle X in-app browser mikrofon izinleri test edilir; kayıt desteklenmiyorsa harici tarayıcıya geçiş önerilir.

### 10.1 Canlı istatistikler

- [ ] Ana sayfa üç gerçek sayaç: bugüne kadar oluşturulan kutu sayısı (silinen kutu düşmez; ürün sahibinin 1 Ocak 2027 kararı), hediye edilen aktif şarkı sayısı, kabul edilmiş aktif ses kayıtlarının toplam süresi (dakika). `audio_duration_ms` sunucuda doğrulanmış sürelerden toplanır; örn. 90 saniye = 1,5 dakika. Örnek sayıları gerçekmiş gibi gösterme.
- [ ] Önerilen sayım tanımı: silinen/karantinadaki/spam kayıtlar hariç; düzenleme ek hatıra veya şarkı sayılmaz, eklenen/kaldırılan alan farkı uygulanır. Yönetici paneli yaşam boyu/toplam ve aktif sayıları ayrı gösterebilir. Şarkı ve ses sayaçlarının düşebileceğini normal kabul et.
- [ ] `/api/stats` sadece kampanya aggregate değerleri ve `updated_at`; isim, e-posta, kutu/hatıra id, şarkı başlığı, ses URL yok. 30–60 sn cache/polling, görünmeyen sekmede durdur, backoff ve periyodik DB reconciliation. Websocket gerekmiyor. Açılış öncesi özel veri sızdırma yok.
- [ ] Yükleme skeleton, hata halinde son doğrulanmış değeri zaman damgasıyla göster; veri yoksa `İstatistikler şu anda alınamıyor`. Sahte sayaç artışı veya tahmini kullanıcı sayısı yok.

## 11. Kötüye kullanım, kişisel veriler ve maliyet kontrolü

Bu site anonim kullanıcı içeriği ve kişisel medya kabul edeceği için bu bölüm MVP'nin zorunlu parçasıdır; sonra yapılacak bir iyileştirme değildir.

- [ ] Metin girdilerinde XSS/HTML injection, SQL injection, URL doğrulama, CSRF, IDOR, SSRF ve secret leakage testleri. CSP, HSTS, frame-ancestors, referrer policy, microphone permissions policy ve uygun diğer header'ları ayarla.
- [ ] Public kutu oluşturma, hatıra gönderimi, upload, doğrulama/kurtarma, raporlama için kalıcı/dağıtık rate limit; IP tek başına kimlik değildir. Kısa süreli HMAC'li limit anahtarları ve düşük veri saklama tercih et. NAT kullanan gerçek kullanıcıları gereksiz yere engelleme.
- [ ] Önerilen başlangıç limitleri (ayarlanabilir, ürün sahibinin onayına tabi): kutu başına en fazla 100 birleşik hatıra, 20 ses, 20 fotoğraf; upload başına 5 MiB, ses en fazla 60 saniye, metin limitleri Bölüm 4'te. Toplam medya bütçesini kutu ve proje bazında sınırlandır; ayarlanabilir olsun.
- [ ] Kutu ve upload oluşturma limitlerinde atomik sayaç/transaction kullan. Public oluşturma/gönderim ve riskli upload/düzenleme isteklerinde sunucuda doğrulanan CAPTCHA/Turnstile gibi bot koruması zorunludur; erişilebilir alternatif düşün. İstek başarısız olsa bile maliyet oluşturan upload niyetlerine limit uygula.
- [ ] Başarısız/terk edilmiş upload dosyalarını kısa süre içinde temizle (öneri: 24 saat). Upload doğrulaması tamamlanmadan hatıra kaydedilmiş sayılmasın.
- [ ] Taciz, tehdit, nefret, cinsel istismar, izinsiz görüntü/ses, doxxing, spam ve telif ihlali için açık kurallar, raporlama ve kaldırma süreçleri. Anonim gönderim tacizi kolaylaştırabileceği için kutu sahibine gönderimi kapatma ve tüm kutuyu silme kontrolü ver.
- [ ] Açılıştan önce kutu sahibi içerikleri görmez. Güvenlik amacıyla yetkili, sınırlı ve denetlenebilir moderasyon erişimi olabilir; bunu gizlilik metninde açıkla. Moderatörler rutin olarak kişisel mesajları okumamalı; yalnızca güvenlik/şikâyet ve gerekli yasal süreçlerde erişim. Admin işlemleri MFA, rol kontrolü ve audit ile korunmalı.
- [ ] Türkçe/İngilizce normalize metin kontrolü (küfür, taciz, tehdit, spam, tekrarlı mesaj/link), aşırı istek ve URL kontrolleri. Kelime listesi tek başına yeterli değil; yanlış pozitifleri inceleme kuyruğu ve açıklanabilir kurallarla yönet. Medya tip/süre doğrulaması içerik moderasyonu değildir; şikâyet, risk tabanlı karantina ve yetkili inceleme süreci kur. Her medya için ücretli AI taraması zorunlu değil; yeterli güvenlik/operasyon yoksa özelliği kontrollü durdur.
- [ ] Şikâyet geldiğinde içerik/kutu karantinaya alınabilmeli. Uygunsuz içeriklerin kaçırılmayacağı garantisi verme. Acil veya yasa dışı içerik için uygulanacak destek prosedürü yayın öncesi belirlenmeli. Medya moderasyonu kapasitesi yeterli değilse ses/fotoğraf kabulünü sınırlandır veya geçici kapat.
- [ ] KVKK ve ilgili diğer mevzuat (örneğin hedeflenen pazarlarda GDPR), veri sorumlusu, aydınlatma, hukuki dayanaklar, yurt dışı aktarım, saklama, ilgili kişi başvuruları ve çocuk kullanıcı riskleri açısından yayın öncesi değerlendirilmelidir. Hukuki metni uygulamanın gerçek veri akışına göre hazırlat; otomatik metni hukukçu incelemesi olmadan tam uyumlu kabul etme.
- [ ] Gizlilik metninde e-posta, kullanıcı adı, mesaj, ses, fotoğraf, teknik loglar, servis sağlayıcılar, kullanım amaçları, saklama ve silme sürecini açıkça belirt.
- [x] Önerilen saklama kararı (Faz 6c: ürün sahibi 90 gün + otomatik silme seçti; 31 Mart 2027 sonu): 1 Ocak 2027'den sonra kutular en az 90 gün erişilebilir; sonrasındaki arşiv/silme politikasını yayın öncesi netleştir ve kullanıcıya baştan bildir. Süresiz saklama sözü verme. Kullanıcının silme hakkı her zaman kullanılabilir olmalı. Doğrulanmış e-posta olmadan erişim kaybında destek süreci güvenli ve veri ifşa etmeyecek şekilde tasarlanmalı.
- [ ] Depolama, egress, e-posta, database ve hosting maliyetlerini ölç. Kota veya bütçe sınırı yaklaşınca yeni medya kabulünü kontrollü durdur; mevcut kutuları okuyabilme önceliklidir. Ücretli planlara kendiliğinden geçme.

### 11.1 Kapsamlı yönetici paneli

Ziyaretçiler için üyelik yok; yönetici için ayrı, davetli ve güvenli kimlik doğrulama zorunlu. Public admin kaydı yok. Admin sayfalarında reklam/analytics üçüncü taraf script yok.

| Modül | Gereksinimler |
|---|---|
| Dashboard | Toplam/aktif kutu, birleşik hatıra, tür dağılımı, düzenleme sayısı, ses dakikası, günlük oluşturma/gönderim, referral dönüşümü, açılış durumu |
| Kutu yönetimi | Arama/filtre/sayfalama, slug/oluşturma/durum/visibility, askıya alma/yeniden açma, gönderimi kapatma, silme iş akışı; özel içerik varsayılan gizli |
| Hatıra yönetimi | Metadata ve risk/rapor durumu, düzenleme sayısı, karantina/kaldırma/geri yükleme; sadece gerekçeli yetkili içerik incelemesi |
| Şikâyet ve moderasyon | Yeni/incelemede/çözüldü durumları, öncelik, atama, karar nedeni, kutu/hatıra bazında işlem, güvenli medya görüntüleme |
| E-posta | Doğrulanmış/opt-in/sent/failed/bounce sayıları, outbox durumları, güvenli tekrar deneme, kota takibi; e-posta varsayılan maskeli |
| Sistem ve maliyet | Storage boyutu, upload/egress, orphan/cleanup işleri, export kuyruğu, DB kullanım, cron heartbeat, arama kotası, hata oranı; gerçek metrik yoksa 'veri yok' |
| Reklam | Açık/kapalı feature flag, izinli slotlar, onay/kurulum durumu; AdSense geliri ancak yetkili gerçek entegrasyon varsa gösterilir, yoksa panel bağlantısı |
| Kampanya | Açılış/kapanış zamanı salt okunur; global yeni gönderim/upload durdurma anahtarı, bakıma alma. Production tarihini değiştirerek erken açma yok |
| Yönetici ve audit | Rol yönetimi, MFA, aktif oturumlar, işlem geçmişi, hassas işlemde yeniden doğrulama, neden/kim/zaman |

- [ ] Roller `super_admin`, `moderator`, `viewer`; least privilege, her route için server-side RBAC. MFA doğrulanmadan admin verisine erişim yok. Viewer yalnız aggregate, moderator gerekli şikâyet içeriği, super admin operasyonel ayarlar. Admin rolü istemciden değiştirilemez.
- [ ] Açılıştan önce admin içeriği varsayılan görmez. Yalnız somut güvenlik/şikâyet/yasal neden, yetkili moderator ve kayıt altına alınmış gerekçe ile sınırlı erişim. Bulk içerik/kişisel veri export yok. Admin audit içerik/token/e-posta ham değerleri içermez.
- [ ] Silme/askıya alma/rol değişimi/tekrar mail gönderme gibi işlemlerde doğrulama, onay ve audit. Rate limit, CSRF, no-store, noindex, pagination. Kutu sahibi tokenı veya gönderici tokenı admin panelinde okunamaz.
- [ ] Yönetici filtreleri ve dashboard gerçek veri kullanır; örnek kart/seed yalnız test ortamında. Admin hesap kurulumu ve acil erişim dokümante edilir.

## 12. Gelir modeli ve kapsam dışı özellikler

**Tek gelir kaynağı Google AdSense.** Kullanıcı ödeme yapmaz; premium, ücretli tasarım, arşiv, abonelik, reklam kaldırma paketi veya sponsorlu satış yok. Kutu oluşturma, dört hatıra türü, beş düzenleme, public paylaşım ve ZIP ücretsizdir.

- [ ] AdSense yalnız `/` ana sayfa ve uygun `/submitted` public başarı ekranında. Diğer tüm sayfalar (kutu, gönderim formu, sahip/gönderici erişimi, düzenleme, public hatıra içeriği, ZIP, admin, yasal sayfalar) reklamsızdır. Site geneli Auto Ads açma. Reklam scriptini token içeren DOM'da veya özel oturum verisi gösteren sayfada yükleme; tercihen içeriksiz ayrı başarı sayfası.
- [ ] Başarı ekranı yeterli özgün yayıncı içeriği/uygunluk taşımıyorsa veya AdSense kuralları izin vermiyorsa o slot devre dışı kalır. Ana sayfa da hesap/site onayı ve güncel kurallara uygunluk sağlanmadan reklam göstermez. Onay garanti değildir.
- [ ] Reklam alanı kullanıcı CTA'sından görsel olarak ayrı, `Reklam` / `Advertisement` etiketi ve layout shift önleme. Reklama tıklamayı isteme, teşvik etme, zorunlu izletme, otomatik yenileme veya sahte trafik yok. Reklam engelleyici kullanımı temel deneyimi bozmaz.
- [ ] `ADS_ENABLED=false` varsayılan; onay sonrası client/slot ID, ads.txt, gerekli consent yönetimi (hedef ülkelere göre Google'ın güncel şartlarını doğrula), CSP ve gerçek yerleşim testleri. Consent reddi/eksik reklam halinde slot güvenli biçimde gizlenir. Kişisel hatıra, token, e-posta, ses/fotoğraf reklam sağlayıcısına aktarılmaz.
- [ ] Reklam hesabı açma, domain doğrulama, gerçek onay ve ücretli servis aktivasyonu ürün sahibine aittir. Geliştirme/test ortamında gerçek reklam isteği yok; açıkça işaretli placeholder olabilir.

### Kapsam dışında

Native mobil uygulama, ücretli sistem, sosyal ağ/takip/sohbet, herkesin hatıralarını gösteren public feed, telifli müzik streaming servisi, kişiselleştirilmiş tarih, ek kampanyalar. Kutu sahibinin izinli hatıralarını paylaşması kapsam dahilidir. Gelecekteki kampanya genişlemesi ayrı ürün kararıdır.

## 13. Geliştirme fazları ve checklist

### Faz 1 — Proje temeli ve görsel tasarım
- [x] Repo kurulumu, env, lint/typecheck, tema tokenları, responsive layout.
- [x] Ana sayfa, geri sayım bileşeni, hatıra türü kartları, create form tasarımı.
- [x] Public, owner, success ve error ekranlarının responsive iskeleti.
- [ ] Modern yılbaşı/nostaljik tema, #FEDA75, Tropic Fresh lisans/fallback kontrolü; iki dil sözlüğü ve klavye/küçük ekran testleri. *(Kısmen: tema, iki dil, 320 px testi tamam; Tropic Fresh WOFF2 ve ekran okuyucu/klavye testi bekliyor.)*
- [x] Bu fazda kullanılan demo veriler açıkça mock olmalı ve production'da bulunmamalı.

### Faz 2 — Kutu oluşturma, veritabanı, sahip erişimi
- [x] Supabase migration, RLS, env bağlantısı, test DB.
- [x] Public slug + gizli token + owner session.
- [x] E-posta boşken kutu oluşturma ve iki link ile erişim.
- [x] Public hatıra sayfası, owner paneli, güvenli tarih kilidi ve sayım endpoint'i.
- [x] Birleşik hatıra şeması, yazı gönderimi, ziyaretçi kimliği, gizli düzenleme oturumu, 5 hak atomik kontrolü ve silme; yetki/tarih testleri.

### Faz 3 — Şarkı ve özel medya
- [x] Şarkı URL doğrulama, isteğe bağlı ad/sanatçı/not, açılış sonrası dış link. (Katalog araması ürün sahibi kararıyla kaldırıldı, 5 Aralık 2026.)
- [x] Private upload intent, boyut ve tür limitleri, finalize/cleanup. (Periyodik temizlik işi Faz 4 cron'una bağlanacak.)
- [x] Ses kaydı ve oynatma; gerçek süre ve dosya doğrulama. (Gerçek iOS Safari cihaz testi bekliyor.)
- [x] Fotoğraf yükleme, yeniden encode ve metadata temizleme.
- [x] Dört tür aynı hatırada; medya değiştirme ve hak sayımı. Ses dalgası, zarf/plak/kaset/polaroid açılışları, yeni nesne animasyonu. (Gerçek iOS Safari cihaz testi bekliyor.)
- [x] Tüm içeriklerde kilit, sahiplik, limit, rapor ve silme testleri. (Sahip şikâyeti; public şikâyet Faz 5, moderasyon Faz 6.)

### Faz 4 — E-posta ve zamanlama
- [x] İsteğe bağlı e-posta alanı, doğrulama ve hatırlatma tercihi.
- [x] Doğrulanmış e-postadan güvenli erişim kurtarma.
- [x] Mail şablonu, outbox, cron, retry/dedupe, unsubscribe, bounce/complaint. (Resend hesabı, alan adı SPF/DKIM/DMARC ve cron kurulumu ürün sahibinde bekliyor.)
- [x] Sahte zamanlı test kampanyasında mail olmadan açılış, e-posta gönderimi ve tekrar çağrı senaryoları.

### Faz 5 — Açılış deneyimi, herkese açma, ZIP ve istatistik
- [x] Gece yarısı otomatik server doğrulama, açılış animasyonu, reduced motion.
- [x] Public izin yönetimi, ayrı görünüm, private'a geri dönüş; no-store medya proxy. (Herkese açık sayfadan şikâyet bot korumasıyla Faz 6'da.)
- [x] Ücretsiz ZIP, kaynak/egress limitleri, arşiv silme ve güvenlik testleri. (Akış halinde; geçici arşiv dosyası oluşmaz.)
- [x] Gerçek aggregate istatistikler, polling/cache ve tutarlılık testleri.

### Faz 6 — Paylaşım, güvenlik, yönetici ve reklam
- [x] X paylaşım metni, OG görseli, native share/kopyalama. (6d: site geneli + kutuya özel OG/X kartı, WhatsApp.)
- [ ] Rate limit, bot koruması, içerik kuralları, şikâyet ve moderasyon süreci. (6a: kalıcı rate limit, Turnstile, kutu başı sınırlar, link kuralı, herkese açık şikâyet, CSP ✅; 6b: otomatik risk işaretleme (telefon/e-posta/IBAN/tehdit) + moderasyon kuyruğu ✅; küfür listesi ürün sahibi onayıyla genişletilecek.)
- [x] Gizlilik, şartlar, destek ve veri silme mekanizması. (Faz 6c: yasal sayfalar, kendi kendine silme yolları, 90 günlük saklama + otomatik silme + uyarı e-postası.)
- [ ] Analytics tercihi, kota ve maliyet alarmları; kritik hatalarda kişisel veri loglama yok.
- [x] Kapsamlı admin paneli, MFA/RBAC/audit; moderasyon ve operasyon akışları. (6b: davetli hesap + scrypt + zorunlu TOTP, roller, şikâyet kuyruğu, gerekçeli içerik görüntüleme, karantina, kutu işlemleri, durdurma anahtarları, audit. Maliyet/kota paneli dış servisler bağlanınca.)
- [ ] AdSense sadece izinli iki sayfa; feature flag, consent ve onay kontrolü. Onay bekleniyorsa reklamsız çalışır. (6d: bayrak, ana sayfa slotu, CSP, ads.txt, gizlilik metni hazır; hesap onayı, CMP yapılandırması, içeriksiz /submitted sayfası ve gerçek yerleşim testi onay sonrası.)
- [x] Production/preview ortam ayrımı ve domain/e-posta sağlayıcısı ayarlarının belgelenmesi. (Faz 6e: `docs/DEPLOY.md` + `npm run check:env` denetim betiği; zamanlayıcı ve barındırma planı kararı ürün sahibinde.)

### Faz 7 — Yayın öncesi ve lansman
- [ ] Aşağıdaki kabul testlerinin tamamı. (Faz 7: `docs/KABUL_TESTLERI.md` matrisi; otomatik olanlar geçiyor, elle/cihaz ve dış servis gerektirenler işaretli.)
- [ ] 1 Ocak 2027 açılış yükü ve e-posta kuyruğu için kapasite testi. E-posta gecikse bile site çalışır. (Faz 7: yerel ölçüm `npm run test:capacity` ✅; preview'da HTTP yük testi `npm run load-test` onay ve ortam bekliyor.)
- [ ] Test kullanıcılarıyla X in-app browser, mobil Safari ve Android Chrome denemeleri.
- [ ] Ücretli servis limitleri, domain/marka adı, hukuk ve içerik moderasyonu hazırlığının doğrulanması.
- [x] Sürüm ve migration geri dönüş planı, health check, hata izleme ve yedekleme. (Faz 7: `/api/health`, `onRequestError` + `error_counts` + panel, `docs/OPERASYON.md`; çalışma süresi izleyicisi ve geri yükleme provası dış adım.)
- [ ] Kullanıcı onayıyla production deploy; X üzerinden ilk kampanya duyurusu.

Önerilen hedef: Aralık ortasında temel akışın test edilebilir olması, 19 Aralık civarında lansman. Bu süre kesin taahhüt değil; güvenlik ve medya doğrulaması tamamlanmazsa ürün sahibine eksik ve riskleri bildir; özelliği sessizce çıkarmadan kontrollü açılış veya erteleme kararını al. Dört tür, iki dil, arama, düzenleme, arşiv ve admin ürün hedefi olarak korunur.

## 14. Zorunlu kabul testleri (Definition of Done)

| ID | Senaryo | Beklenen sonuç |
|---|---|---|
| T01 | İsim var, e-posta boş | Kutu oluşur, public ve gizli link verilir, mail gönderilmez |
| T02 | İsim boş veya geçersiz e-posta dolu | Açık validasyon; boş e-posta hata değildir |
| T03 | Farklı tarayıcıda public link | Hesap açmadan hatıra bırakılır; özel içerik görünmez |
| T04 | Gizli link doğru | Sahip oturumu oluşur; token log/cache/analytics'e gitmez |
| T05 | Yanlış token, başka kutunun slug/id'si | Erişim reddedilir; veri sızmaz |
| T06 | Cihaz tarihi 1 Ocak'a alınır | Server unlock zamanı gelmediyse içerik kilitli kalır |
| T07 | Açılıştan 1 ms önce ve tam açılış anı | Öncesinde kilitli; eşit veya sonrasında yetkili erişim açık |
| T08 | API, RSC, cache, storage ile erken okuma denemesi | Metin, isim, URL ve medya hiçbir yoldan elde edilemez |
| T09 | Dört tür tek hatırada ve tek tek | Birleşik kayıt başarılı; en az bir alan; tüm öğeler doğru görüntülenir |
| T10 | Anonim gönderim | Gönderen alanı boş kabul edilir, alıcıya anonim gösterilir |
| T11 | Sahte MIME, büyük dosya, 60 sn üstü ses, geçersiz görsel | Server reddeder; orphan dosya temizlenir |
| T12 | Mikrofon izni reddi / tarayıcı desteklemiyor | Anlaşılır hata veya güvenli alternatif; kayıt zorunlu değil |
| T13 | Doğrulanmamış e-posta | Kutu çalışır; yılbaşı hatırlatması gönderilmez |
| T14 | Doğrulanmış e-posta ve opt-in | Açılıştan önce mail yok; sonra bir mantıksal reminder işi |
| T15 | Cron tekrar çalışır, provider hata verir | Dedupe/retry çalışır; normal tekrar çağrıda çift mail yok |
| T16 | Mail provider tamamen kapalı | Kutu yine tam tarihte açılır |
| T17 | Doğrulanmış e-posta ile kurtarma | Tek kullanımlık ve süreli link; başka kutuya erişim yok |
| T18 | E-posta yok ve gizli link kayıp | Public linkten sahip erişimi sağlanmaz; veri ifşa edilmez |
| T19 | Kutu/hatıra silinir, hatırlatma iptal edilir | Yetki kesilir, ilgili dosya ve işler uygun şekilde temizlenir |
| T20 | X paylaşımı ve OG önizlemesi | Yalnız public URL, uygun görsel ve metin; gizli bilgi yok |
| T21 | Abuse/spam, aynı isteğin tekrarı | Limit ve idempotency çalışır; kontrolsüz medya maliyeti yok |
| T22 | 320 px mobil, klavye, reduced motion | Temel akış erişilebilir ve yatay taşma yok |
| T23 | Kampanya kapanışında gönderim/düzenleme | Yeni hatıra/düzenleme (varsayım: yeni kutu da) kapanır; eski kutular açılabilir |
| T24 | Fotoğraf EXIF/GPS içerir | Finalized görselde kişisel konum metadata'sı kalmaz |
| T25 | X in-app browser, iOS Safari, Android Chrome | Kutu, metin/şarkı, paylaşım çalışır; ses desteği test edilir |
| T26 | Şikâyet edilmiş veya karantinaya alınmış içerik | Moderasyon politikası gereği erişim sınırlandırılır |
| T27 | Aynı ziyaretçi aynı kutuya iki gönderim ve eşzamanlı POST | Tek kayıt, yeni gönderim reddi/düzenlemeye yönlendirme |
| T28 | Aynı ziyaretçi farklı kutuya gönderim | Başarılı; her kutu ayrı |
| T29 | Gizli gönderici linki farklı cihazda | Yalnız kendi hatırasına erişim; başka id/slug reddedilir |
| T30 | İlk gönderim ve beş geçerli düzenleme | İlkinde 0; beşincide 5; altıncı reddedilir |
| T31 | Geçersiz/no-op/çift PATCH ve eşzamanlı son hak | Başarısızlar hak tüketmez, yarışta en fazla bir başarılı düzenleme |
| T32 | Medya değiştirme başarısı ve hatası | Eski medya sadece başarılı değişimde cleanup; hata içerik kaybettirmez |
| T33 | Public ayarı kapalı veya tarih öncesi | Public içerik ve medya erişimi reddedilir |
| T34 | Public ayarı açılır, iki hatıradan biri izinli | Yalnız izinli içerik görünür; gönderenin anonimliği korunur |
| T35 | Public'ten private'a geçiş veya consent geri çekme | Yeni public API/medya erişimi kesilir; cache sızıntısı yok |
| T36 | ZIP tarih öncesi/başka sahip/public ziyaretçi | Yetkisiz; arşiv yok |
| T37 | ZIP açılış sonrası | Ücretsiz, mesaj/fotoğraf/ses/link mevcut, sır/telifli müzik dosyası yok |
| T38 | Büyük ZIP, eşzamanlı export, silme sonrası eski ZIP | Kota, cleanup ve yeniden yetki kontrolü çalışır |
| T39 | Katalog arama ve link yapıştırma | İkisi de gerçek kaynaklarla çalışır; servis kesilirse link fallback |
| T40 | İstatistikte birleşik kayıt, düzenleme, silme | Doğru kutu/şarkı/süre sayımı, PII yok |
| T41 | Geri sayım açık sekmede sıfır | Server onayından sonra açılış animasyonu, offline erken açılmaz |
| T42 | Yeni hatıra ve mevcut hatırayı düzenleme | Yeni kayıtta nesne, düzenlemede yeni nesne yok |
| T43 | Ses oynat/durdur/seek ve reduced motion | Dalga gerçek oynatmaya bağlı, temizleme ve erişilebilir alternatif |
| T44 | TR/EN dil değişimi, hata/OG/e-posta | Eksik anahtar yok, form korunur, aynı UTC açılışı |
| T45 | Admin giriş, MFA yok/yanlış rol, doğrudan API | Yetkisiz erişim reddi; hassas işlem audit kaydı |
| T46 | Admin dashboard, moderasyon, maliyet/kota verisi | Gerçek veri, maskeli kişisel bilgi, rol sınırları |
| T47 | AdSense onaysız/kapalı/consent yok | Reklam yüklenmez; ana akış ve arşiv çalışır |
| T48 | Reklam etkin ve izinli koşullar | Yalnız ana sayfa/uygun başarı ekranı, özel token veya UGC script'e gitmez |
| T49 | Bot/spam/küfür/taciz ve kötü dosya | Rate limit, challenge, moderasyon/kaldırma akışı |
| T50 | Gönderici izin geri çekme veya silme talebi kapanış sonrası | Gizlilik işlemi mümkün; yeni hatıra veya edit hakkı doğmaz |

- [ ] Unit test: tarih karşılaştırması, URL allowlist, input schema, token doğrulama, sayaç ve outbox durumları.
- [ ] Integration test: RLS, private storage, transaction/idempotency, farklı kutu yetkileri, gerçek dosya validasyonu.
- [ ] E2E: kutu oluştur → public link → dört öğeli tek hatıra → düzenle → açılmadan owner paneli → test saati ilerlet → aç → sil; e-posta yok/var akışları.
- [ ] Üretim saatini değiştirmeden enjekte edilen test clock veya ayrı test kampanyası kullan.
- [ ] `lint`, `typecheck`, `test`, `build`, `e2e` sonuçlarını README veya release checklist'te raporla. Test sonucu uydurma.

## 15. Claude ile çalışma çıktıları

Proje tamamlanırken aşağıdaki teslimatlar bulunmalı:

- [ ] Kaynak kod ve çalışan responsive web uygulaması.
- [ ] SQL migration'lar, RLS/storage policy'ler, örnek seed.
- [ ] `.env.example`, `.gitignore`, gerçek anahtar içermeyen yapılandırma.
- [ ] `README.md` (yerel kurulum, test, servis kurulum ve deployment adımları).
- [ ] Otomatik testler ve kabul testi kontrol listesi.
- [ ] Güvenlik/veri akışı özeti, moderasyon/cleanup ve e-posta kuyruğu çalışma yönergesi.
- [ ] Tasarım tokenları, TR/EN sözlükleri, animasyonlar, OG paylaşım görseli ve X lansman metni.
- [ ] Admin işletim kılavuzu, müzik katalog entegrasyonu, ZIP arşiv iş akışı ve AdSense kurulum/uygunluk rehberi.
- [ ] Açılış günü operasyon planı ve hata/kota durumları için uygulanabilir aksiyonlar.

Her geliştirme aşamasında Claude şu formatta kısa rapor versin:

```text
Tamamlananlar:
Değiştirilen dosyalar:
Çalıştırılan testler ve sonuçları:
Varsayımlar veya karşılaşılan sorunlar:
Benim yapmam gereken dış servis/anahtar adımları:
Bir sonraki faz:
```

## 16. Yayın öncesi doğrulanacak kararlar ve dış bağımlılıklar

Ürün sahibinin kesin kararları: Saklı Kalsın, ana slogan “Zamanı geldiğinde aç.”, modern sade nostaljik yılbaşı, #FEDA75, TR/EN, 1 Ocak 2027, e-posta/isimli gönderim isteğe bağlı (kutu adı zorunlu), tek birleşik hatıra ve beş başarılı düzenleme, 60 saniye, arama + link, açılış sonrası isteğe bağlı public, gönderim kapanışı, ücretsiz ZIP, kapsamlı admin, istatistik/animasyonlar, yalnız AdSense ve iki reklam konumu. Bunları sessizce değiştirme.

- [ ] Alan adı/marka uygunluğu: Saklı Kalsın kesin ürün adı; domain ve marka tescil uygunluğu doğrulanmadı.
- [ ] Açılış: Türkiye saati 00.00 ve tüm dünya için aynı UTC anı önceki plandan korunan varsayım. Yeni kutu oluşturma da kapanır; düzenlemeler kapanışta biter. Gizlilik/silme işlemleri devam eder.
- [ ] Public görünümde gönderen izni şartı, ücretsiz anonim cihaz oturumu ile kişi tekilliği sınırı, düzenleme linki ve başarılı işlem sayımı uygulama/gizlilik kararlarıdır; ürün sahibine açıkça bildir.
- [ ] Tropic Fresh fontunun kaynağı, lisansı, webfont dosyası ve TR glyph kapsamı henüz doğrulanmadı; lisanslı fallback.
- [ ] Saklama süresi (önceki öneri: en az 90 gün), fotoğraf/medya/kutu toplam limitleri ve trafik bütçesi ürün sahibince yayın öncesi onaylanmalı; sonsuz saklama vaadi yok.
- [ ] Gerçek müzik API sağlayıcısı/erişim anahtarı, izinler ve kota; site içi arama ürün şartı, link fallback tek başına tamamlanmış özellik sayılmaz.
- [ ] Mümkün olduğunca ücretsiz: Vercel/Supabase/Resend/alternatiflerin güncel ticari kullanım, storage, egress, cron ve mail limitleri doğrulanmalı. Domain, e-posta ve medya maliyeti sıfır garanti değil. Ücretli plana yalnız açık onayla geç. Ücretsiz kota karşılamıyorsa ticari kullanıma uygun alternatif/limitli beta öner.
- [ ] AdSense hesabı, onay, consent, uygun sayfa içerikleri ve güncel politika; onay yoksa reklamsız yayın. İzinli iki konum dışına reklam ekleme.
- [ ] Gerçek domain, veri sorumlusu bilgisi, destek adresi, moderasyon sorumlusu, hukuki metinler; e-posta doğrulama ve hatırlatma tercihi.
- [ ] Admin kimlik kurulumu, rol/MFA, güvenli secret yönetimi ve 1 Ocak yük/ZIP/e-posta kapasite testi. Bu belge servislerin kurulduğu veya kodun çalıştığı anlamına gelmez.

## 17. Lansman sırası ve operasyon notları

- Önce güvenli temel akış ve iki dil; sonra birleşik medya/düzenleme, animasyon, public/ZIP/istatistik, admin ve reklam feature flag. Reklam onayını beklerken güvenli ücretsiz çekirdek çalışabilir.
- Açılış günü için sunucu saatinin, DB indekslerinin, sorgu performansının, private storage erişiminin, public cache kurallarının ve outbox throughput'unun staging'de yük testi. Mail gecikmesi kutu kilidini etkilemez.
- Acil durdurma: bot saldırısında yeni gönderim/upload flag'ini kapat, var olan kutu okumalarını koru; medya riskinde ilgili türü kapat; reklam sorunu varsa ADS_ENABLED kapat. Admin audit kaydı, kullanıcıya şeffaf durum ve yeniden açma planı.
- Claude her faz sonunda gerçek test sonucu, kalan işler, varsayımlar, maliyet ve güvenlik risklerini raporlar. Ürün sahibi onayı olmadan ücretli kaynak/deploy/gerçek mail yok.

---

**Ürünün özü:** İnsanlara bir hesap daha açtırmak değil, birbirlerinden güzel bir şeyler saklamaları için bir alan vermek. 2026'nın son günlerinde tek bir bağlantı paylaşacaklar; 1 Ocak 2027'de kendileri için bırakılmış hatıralarla karşılaşacaklar.

**Saklı Kalsın — Zamanı geldiğinde aç.**
