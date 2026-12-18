import type { Locale } from "@/lib/i18n/config";
import { RETENTION_DAYS } from "@/lib/campaign";
import type { LegalInfo } from "./config";

/**
 * Yasal metinler (TR/EN). Uygulamanın GERÇEK veri akışına göre yazılmıştır; kod değişince
 * buradaki ilgili cümle de güncellenmeli. Yayın öncesi hukukçu incelemesi gerekir (README).
 *
 * Blok türleri: düz paragraf, madde listesi, iç bağlantılar.
 */
export type LegalBlock = string | { list: string[] } | { links: { href: string; label: string }[] };
export type LegalSection = { id: string; title: string; blocks: LegalBlock[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };
export type LegalSlug = "privacy" | "terms" | "community-guidelines" | "contact";

type Facts = { controller: string; email: string; deleteDay: string; unlockDay: string; ads: boolean };

function facts(locale: Locale, info: LegalInfo, unlockAt: string, deleteAt: string): Facts {
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(iso));
  const pending = locale === "en" ? "[to be announced before launch]" : "[yayından önce açıklanacak]";
  return {
    ads: info.ads,
    controller: info.controller ?? pending,
    email: info.email ?? pending,
    unlockDay: day(unlockAt),
    // Silme anı gece yarısıdır; kullanıcıya "o günün sonu" olarak bir önceki gün gösterilir.
    deleteDay: day(new Date(Date.parse(deleteAt) - 1).toISOString()),
  };
}

export function legalDoc(slug: LegalSlug, locale: Locale, info: LegalInfo, unlockAt: string, deleteAt: string): LegalDoc {
  const f = facts(locale, info, unlockAt, deleteAt);
  return (locale === "en" ? EN : TR)[slug](f);
}

/* ------------------------------------------------------------------ */
/* Türkçe                                                               */
/* ------------------------------------------------------------------ */

const TR: Record<LegalSlug, (f: Facts) => LegalDoc> = {
  privacy: (f) => ({
    title: "Gizlilik ve kişisel verilerin korunması",
    intro:
      "Saklı Kalsın'da hesap yok ve olabildiğince az veri topluyoruz. Bu metin hangi bilgiyi neden aldığımızı, kimlerin görebildiğini, ne kadar sakladığımızı ve nasıl sildirebileceğini anlatır (KVKK aydınlatma metni).",
    sections: [
      {
        id: "sorumlu",
        title: "Veri sorumlusu",
        blocks: [`Veri sorumlusu: ${f.controller}. İletişim: ${f.email}.`],
      },
      {
        id: "toplanan",
        title: "Hangi bilgileri alıyoruz?",
        blocks: [
          "Kutu oluşturduğunda:",
          {
            list: [
              "Kutuda görünecek isim (takma ad olabilir) ve site dili.",
              "İstersen e-posta adresin. Yalnız adresini doğrulamak, kutuna erişimi kurtarmak, açılışta haber vermek ve kutun silinmeden önce seni uyarmak için kullanılır. Pazarlama e-postası göndermeyiz.",
            ],
          },
          "Hatıra bıraktığında (hepsi isteğe bağlı, en az biri gerekir):",
          {
            list: [
              "İsmin (boş bırakırsan anonim görünürsün).",
              "Yazın; şarkı bağlantısı, başlığı, sanatçısı ve şarkı notun.",
              "En fazla 60 saniyelik ses kaydın.",
              "Fotoğrafın. Fotoğraf sunucuda yeniden işlenir: konum (GPS) dahil tüm EXIF bilgileri silinir, orijinal dosya saklanmaz.",
              "Hatıranın herkese açık sayfada görünmesine izin verip vermediğin (varsayılan: hayır).",
            ],
          },
          "Teknik olarak:",
          {
            list: [
              "Zorunlu çerezler (aşağıda listeli). Reklam veya takip çerezi kullanmıyoruz.",
              "Kötüye kullanımı sınırlamak için IP adresinden gizli bir anahtarla üretilmiş tek yönlü bir özet; ham IP adresini veritabanında saklamıyoruz. Bu özetler en geç 1 gün sonra silinir.",
              "Barındırma sağlayıcısının standart istek kayıtları (IP adresi, zaman, istenen sayfa); sağlayıcının kısa saklama süresine tabidir.",
              "Şikâyet ederken seçtiğin neden ve yazdığın açıklama. Herkese açık sayfadan şikâyet edenlerin adresi saklanmaz.",
              "Siteyi geliştirmek için yalnız günlük toplam sayılar: oluşturulan kutu, bırakılan hatıra, doğrulanan e-posta, ilk kez açılan kutu ve paylaşım düğmelerine (X, WhatsApp, Instagram, kopyala) tıklama sayısı. Bu sayılar kim olduğun, hangi kutu ya da hangi bağlantı bilgisini içermez; çerez veya dış analiz servisi kullanılmaz.",
            ],
          },
        ],
      },
      {
        id: "kim-gorur",
        title: "Kimler görebilir?",
        blocks: [
          {
            list: [
              `${f.unlockDay} 00.00'dan (Türkiye saati) önce kimse hatıraların içeriğini göremez; kutu sahibi de yalnız türlerine göre sayıları görür. Bu kilit sunucuda uygulanır.`,
              "Açılıştan sonra kutu sahibi kendi kutusundaki hatıraları görür.",
              "Kutu sahibi kutusunu herkese açarsa, yalnız göndericisinin izin verdiği ve şikâyet edilmemiş hatıralar herkese açık sayfada görünür. Sahip kutuyu istediği an yeniden gizleyebilir.",
              "Yöneticiler içerikleri rutin olarak okumaz. Bir şikâyet ya da güvenlik nedeni olduğunda, yetkili bir moderatör gerekçesini yazarak ilgili hatırayı görebilir; her görüntüleme kayıt altına alınır.",
              "Gizli bağlantını kaybedersen ve e-posta eklemediysen, bize ulaşıp kutunun sahibi olduğunu doğrularsan sana yeni bir gizli bağlantı verebiliriz. Bu yalnız senin isteğinle, gerekçesi yazılarak ve kayıt altına alınarak yapılır; eski bağlantı geçersiz olur ve yeni bağlantı saklanmaz.",
              "Bir hatıra bıraktıysan ve düzenleme bağlantını kaybettiysen, bize ulaşıp hatırayı senin yazdığını doğrularsan sana yeni bir düzenleme bağlantısı verebiliriz. Hatırayı bulmak için senin hatırladığın bilgileri (yazdığın ad, bıraktığın gün, eklediğin şarkı ya da yazdığın bir kelime) kullanırız. Karşılaştırmayı sistem yapar; bu sırada ne biz ne de kutu sahibi içeriği ya da başka gönderenlerin adlarını görür. İşlem yalnız senin isteğinle, gerekçesi yazılarak ve kayıt altına alınarak yapılır; eski düzenleme bağlantısı geçersiz olur.",
              "E-posta adresin kimseye gösterilmez, arkadaşlarınla paylaşılmaz.",
            ],
          },
        ],
      },
      {
        id: "amac",
        title: "Neden işliyoruz? (Amaçlar ve hukuki sebepler)",
        blocks: [
          {
            list: [
              "Hizmeti sunmak: kutuyu oluşturmak, hatıraları saklayıp açılışta sahibine göstermek, düzenleme ve silme hakkını sağlamak (sözleşmenin kurulması ve ifası, KVKK m. 5/2-c).",
              "Herkese açık paylaşım: yalnız gönderici izin verdiyse ve kutu sahibi kutuyu açtıysa (açık rıza; izin her zaman geri çekilebilir).",
              "Güvenlik ve kötüye kullanımı önlemek: hız sınırı, bot doğrulaması, şikâyet ve moderasyon (meşru menfaat, KVKK m. 5/2-f).",
              "Yasal yükümlülükler ve yetkili makamların talepleri (KVKK m. 5/2-ç).",
            ],
          },
        ],
      },
      {
        id: "saglayicilar",
        title: "Hizmet sağlayıcılar ve yurt dışına aktarım",
        blocks: [
          "Hizmeti çalıştırmak için aşağıdaki sağlayıcıları kullanıyoruz. Bazıları verileri Türkiye dışında işler; aktarım yalnız hizmetin gerektirdiği ölçüde ve sağlayıcıların veri işleme sözleşmeleri kapsamında yapılır.",
          {
            list: [
              "Vercel: sitenin barındırılması ve istek kayıtları.",
              "Supabase: veritabanı ve ses/fotoğraf dosyalarının saklanması (Avrupa Birliği bölgesi).",
              "Resend: e-posta gönderimi (yalnız e-posta verdiysen).",
              "Cloudflare Turnstile: bot doğrulaması; tarayıcı bilgileri ve IP adresi Cloudflare'e iletilir.",
              "Google / YouTube: ♪ düğmesine basarsan arka plan müziği YouTube'un gizlilik odaklı (youtube-nocookie) oynatıcısıyla yüklenir; basmazsan YouTube'a hiçbir istek gitmez.",
              ...(f.ads
                ? [
                    "Google AdSense: yalnız ana sayfadaki reklam alanında. Google reklam göstermek için çerez ve cihaz bilgisi kullanabilir; bunun için Google'ın rıza ekranı gösterilir. Hatıraların, bağlantıların, e-postan veya kutu bilgilerin reklam sağlayıcısına hiçbir zaman gönderilmez.",
                  ]
                : []),
            ],
          },
          f.ads
            ? "Verilerini satmıyoruz. Reklam yalnız ana sayfada gösterilir; kutu, hatıra, yasal ve yönetim sayfalarında reklam yoktur."
            : "Verilerini satmıyoruz ve reklam amacıyla kimseyle paylaşmıyoruz.",
        ],
      },
      {
        id: "saklama",
        title: "Ne kadar saklıyoruz?",
        blocks: [
          `Kutular açılıştan sonra ${RETENTION_DAYS} gün sitede kalır. ${f.deleteDay} gününün sonunda tüm kutular, hatıralar, ses kayıtları, fotoğraflar ve kutulara bağlı e-posta adresleri kalıcı olarak silinir. Silinmeden yaklaşık 14 gün önce, e-postasını doğrulamış ve hatırlatmaları kapatmamış kutu sahiplerine bir uyarı gönderilir; tüm hatıraları ücretsiz ZIP olarak indirebilirsin.`,
          {
            list: [
              "Kutunu ya da hatıranı daha önce silersen, bilgiler hemen silinir; dosyalar silme kuyruğuyla kısa sürede kaldırılır.",
              "Barındırma sağlayıcılarının otomatik yedeklerinde kalan kopyalar yedek döngüsü tamamlanınca (en geç 30 gün) kendiliğinden silinir.",
              "Teslim edilemeyen ya da şikâyet edilen adresler, tekrar e-posta göndermemek için yalnız tek yönlü özet olarak tutulur.",
              "Yönetici işlem kayıtları içerik, e-posta veya bağlantı içermez.",
            ],
          },
        ],
      },
      {
        id: "cerezler",
        title: "Çerezler",
        blocks: [
          "Yalnız sitenin çalışması için zorunlu çerezler kullanılır; hepsi HttpOnly'dir (sayfadaki betikler okuyamaz):",
          {
            list: [
              "sk_v: aynı kutuya iki kez hatıra bırakılmasını önleyen rastgele ziyaretçi kimliği (400 gün).",
              "sk_o_…: kutu sahibinin bu tarayıcıdaki oturumu (180 gün).",
              "sk_e_…: hatıra göndericisinin düzenleme oturumu (120 gün).",
              "sk_h: bot doğrulamasını geçtiğini gösteren geçiş (30 dakika).",
            ],
          },
          f.ads
            ? "Analiz çerezi yoktur. Ana sayfadaki reklam alanı için Google AdSense kendi çerezlerini yalnız Google'ın rıza ekranında verdiğin izne göre kullanır; diğer sayfalarda reklam çerezi yoktur."
            : "Analiz veya reklam çerezi yoktur; bu yüzden ayrı bir çerez onayı istenmez.",
        ],
      },
      {
        id: "haklar",
        title: "Hakların ve nasıl kullanırsın?",
        blocks: [
          "KVKK m. 11 (ve uygulanıyorsa GDPR) kapsamında verilerine erişme, düzeltilmesini, silinmesini ve işlenmesine itiraz etmeyi isteyebilirsin. Hesap olmadığı için çoğunu kendin hemen yapabilirsin:",
          {
            list: [
              "Kutunu silmek: sahip panelindeki \"Kutumu kalıcı olarak sil\".",
              "Hatıranı düzenlemek, silmek ya da paylaşım iznini geri çekmek: hatıra bıraktıktan sonra verilen düzenleme bağlantın. Kampanya kapandıktan sonra da silme ve izin geri çekme çalışır.",
              "E-postaları durdurmak: her e-postadaki bağlantı.",
              "Tüm hatıraları indirmek: açılıştan sonra sahip panelindeki ZIP.",
            ],
          },
          `Diğer talepler için ${f.email} adresine yaz. Hesap olmadığından kimliğini ancak gizli bağlantınla ya da doğrulanmış e-postanla eşleştirebiliriz; bu nedenle bağlantıyı açmanı veya doğrulanmış adresten yazmanı isteyebiliriz. Taleplere en geç 30 gün içinde yanıt veririz. Kişisel Verileri Koruma Kurulu'na şikâyet hakkın saklıdır.`,
        ],
      },
      {
        id: "yas",
        title: "Yaş sınırı",
        blocks: ["Saklı Kalsın 16 yaşından küçükler için değildir. 16 yaşından küçük birine ait olduğunu öğrendiğimiz kutu ve hatıraları sileriz."],
      },
      {
        id: "guvenlik",
        title: "Güvenlik",
        blocks: [
          "Bağlantılar HTTPS ile şifrelenir. Gizli sahip ve düzenleme bağlantıları veritabanında yalnız tek yönlü özet olarak tutulur; bağlantıyı kaybedersen biz de göremeyiz. Yönetici erişimi iki adımlı doğrulama, rol kısıtı ve işlem kaydıyla korunur. Hiçbir sistem kusursuz değildir; bir ihlal olursa yasal süre içinde bildiririz.",
        ],
      },
      {
        id: "degisiklik",
        title: "Değişiklikler",
        blocks: ["Bu metni değiştirirsek güncel hâlini bu sayfada, tarihiyle yayınlarız. Önemli bir değişiklik olursa sitede ayrıca duyururuz."],
      },
    ],
  }),

  terms: (f) => ({
    title: "Kullanım koşulları",
    intro: "Saklı Kalsın'ı kullanarak bu koşulları kabul etmiş olursun. Kısa tutmaya çalıştık.",
    sections: [
      {
        id: "hizmet",
        title: "Hizmet",
        blocks: [
          `Saklı Kalsın, sevdiklerinin sana yazı, şarkı, ses ve fotoğraf bırakabildiği, ${f.unlockDay} 00.00'da (Türkiye saati) açılan ücretsiz bir hatıra kutusudur. Hesap gerekmez. Hizmeti ${f.controller} sunar.`,
        ],
      },
      {
        id: "yas",
        title: "Kimler kullanabilir?",
        blocks: ["Kutu oluşturmak ve hatıra bırakmak için en az 16 yaşında olmalısın."],
      },
      {
        id: "kurallar",
        title: "Kutular ve hatıralar",
        blocks: [
          {
            list: [
              "Açılış tarihi herkes için aynıdır ve değiştirilemez. Açılış anında yeni kutu, yeni hatıra ve düzenleme kapanır.",
              "Her kişi bir kutuya bir hatıra bırakabilir ve en fazla 5 kez düzenleyebilir. Hesap olmadığından bu kural tarayıcı başına uygulanır.",
              "Kutu başına sınırlar vardır (ör. en fazla 100 hatıra, 20 ses kaydı, 20 fotoğraf).",
              "Gizli sahip bağlantın ve düzenleme bağlantın senin anahtarındır. Bağlantıyı alan kişi kutuyu ya da hatırayı yönetebilir; paylaşma. E-posta vermediysen kaybolan bağlantıyı geri getiremeyiz.",
              `Kutular açılıştan sonra ${f.deleteDay} gününün sonuna kadar sitede kalır, sonra kalıcı olarak silinir. Saklamak istediklerini o tarihe kadar ZIP olarak indir.`,
            ],
          },
        ],
      },
      {
        id: "icerik",
        title: "İçeriğin sana ait",
        blocks: [
          "Bıraktığın yazı, ses ve fotoğrafın hakları sende kalır. Bize yalnız hizmeti sunmak için gereken izni verirsin: içeriği saklamak, açılışta kutu sahibine göstermek ve izin verdiysen kutu sahibi kutuyu açtığında herkese açık sayfada göstermek. Bu izin içeriği sildiğinde sona erer.",
          "Yalnız paylaşma hakkın olan içeriği gönder. Başkalarının fotoğrafını veya sesini paylaşmadan önce onlardan izin al. Şarkılar için yalnız resmi bağlantılar saklanır; müzik dosyası yükleme.",
          "İçerik, Topluluk kurallarına uymalıdır. Kurallara aykırı içeriği önceden haber vermeden gizleyebilir, kaldırabilir, kutuyu askıya alabilir veya silebiliriz.",
        ],
      },
      {
        id: "garanti",
        title: "Garanti ve sorumluluk",
        blocks: [
          "Hizmet olduğu gibi, ücretsiz sunulur. Kesintisiz ve hatasız çalışmasını ya da tüm uygunsuz içeriklerin yakalanmasını garanti edemeyiz. Kullanıcıların bıraktığı içerikten içeriği bırakan kişi sorumludur. Kanunun izin verdiği ölçüde, dolaylı zararlardan sorumlu değiliz; kasıt ve ağır ihmal hâlleri saklıdır.",
          "Önemli hatıraların bir kopyasını ZIP olarak indirmeni öneririz.",
        ],
      },
      {
        id: "hukuk",
        title: "Uygulanacak hukuk",
        blocks: ["Bu koşullara Türkiye Cumhuriyeti hukuku uygulanır. Tüketici olarak sahip olduğun yasal haklar saklıdır."],
      },
      {
        id: "degisiklik",
        title: "Değişiklikler ve iletişim",
        blocks: [`Koşulları değiştirirsek güncel hâlini tarihiyle bu sayfada yayınlarız. Sorular için: ${f.email}.`],
      },
    ],
  }),

  "community-guidelines": () => ({
    title: "Topluluk kuralları",
    intro:
      "Saklı Kalsın sevgi, teşekkür ve güzel anılar için var. Bir hatıra bırakırken bunu ileride okuyacak, dinleyecek kişiyi düşün.",
    sections: [
      {
        id: "yasak",
        title: "İzin verilmeyenler",
        blocks: [
          {
            list: [
              "Tehdit, taciz, zorbalık, aşağılama veya birini korkutmaya yönelik içerik.",
              "Irk, etnik köken, din, cinsiyet, cinsel yönelim, engellilik gibi özelliklere yönelik nefret söylemi.",
              "Cinsel içerik; 18 yaşından küçükleri içeren her türlü cinsel içerik (yetkililere bildirilir).",
              "Bir kişinin rızası olmadan paylaşılan mahrem görüntü veya ses.",
              "Başkasının telefon numarası, adresi, IBAN'ı gibi kişisel bilgileri.",
              "Reklam, spam, dolandırıcılık, zararlı bağlantılar. Bir metinde en fazla 2 bağlantı olabilir.",
              "Başkası adına konuşmak, kimliğe bürünmek.",
              "Şiddeti, kendine zarar vermeyi özendiren ya da yasa dışı içerik.",
              "Telif hakkı başkasına ait müzik dosyaları (şarkılar yalnız resmi bağlantıyla eklenir).",
            ],
          },
        ],
      },
      {
        id: "nasil",
        title: "Nasıl uyguluyoruz?",
        blocks: [
          {
            list: [
              "Kutu sahibi açılıştan sonra her hatırayı şikâyet edebilir veya silebilir; herkese açık sayfadaki her kartta \"Şikâyet et\" düğmesi var.",
              "Şikâyet edilen hatıra, inceleme bitene kadar herkese açık sayfadan hemen kaldırılır.",
              "Telefon numarası, e-posta adresi, IBAN veya tehdit ifadesi içeren hatıralar otomatik olarak incelemeye alınır ve herkese açık sayfada gösterilmez. Kararı her zaman bir insan verir.",
              "Moderatör, gerekçesini yazarak içeriği inceler ve hatırayı uygun bulur, karantinaya alır ya da kalıcı olarak kaldırır. Gerekirse kutuyu askıya alır.",
              "Hiçbir sistem her uygunsuz içeriği yakalayamaz; gördüğün sorunu bildirmen çok yardımcı olur.",
            ],
          },
        ],
      },
      {
        id: "acil",
        title: "Acil durumlar",
        blocks: ["Biri ciddi bir tehlike altındaysa önce 112'yi ara. Sonra içeriği şikâyet et ve bize yaz."],
      },
    ],
  }),

  contact: (f) => ({
    title: "Destek ve veri silme",
    intro: "Çoğu işlemi bize yazmadan, hemen kendin yapabilirsin. Önce aşağıya bak.",
    sections: [
      {
        id: "kendin",
        title: "Kendin yapabileceklerin",
        blocks: [
          {
            list: [
              "Kutumu silmek istiyorum → gizli sahip bağlantınla kutunu aç, en alttaki \"Kutumu kalıcı olarak sil\". Silme kalıcıdır, geri alınamaz.",
              "Bıraktığım hatırayı değiştirmek, silmek ya da paylaşım iznimi geri çekmek istiyorum → hatıranı bıraktıktan sonra verilen düzenleme bağlantını aç. Kampanya kapandıktan sonra da silme ve izin geri çekme çalışır.",
              "Kutumun bağlantısını kaybettim → kutuna e-posta eklediysen ve doğruladıysan aşağıdaki sayfadan yeni giriş bağlantısı iste.",
              "E-posta almak istemiyorum → e-postadaki \"Hatırlatmaları kapat\" bağlantısı.",
              "Uygunsuz bir içerik gördüm → hatıranın yanındaki \"Şikâyet et\" düğmesi.",
              "Hatıraların kopyasını istiyorum → açılıştan sonra sahip panelindeki \"Anı Defteri'ni indir (PDF)\" ya da \"Tüm dosyaları indir (ZIP)\".",
            ],
          },
          { links: [{ href: "/recover", label: "Erişimimi kurtar" }] },
        ],
      },
      {
        id: "baglanti-yok",
        title: "Bağlantım da e-postam da yok",
        blocks: [
          "Hesap olmadığı için bir kutunun sana ait olduğunu başka bir yolla doğrulayamayız. Bu yüzden kutuyu sana açamayız ya da içeriğini gönderemeyiz; bu, kutunu başkalarına karşı da korur. Bir kutunun ya da hatıranın silinmesini istiyorsan ve sebebi güvenlik veya kişisel verilerinse bize yaz; kutunun herkese açık bağlantısını ve sebebini belirt. Gizli bağlantını bize gönderme.",
        ],
      },
      {
        id: "yaz",
        title: "Bize yaz",
        blocks: [
          `Destek, veri talepleri (KVKK m. 11) ve hukuki bildirimler için: ${f.email}. En geç 30 gün içinde yanıt veririz. Ses kaydı, fotoğraf ya da gizli bağlantı gönderme.`,
          `Veri sorumlusu: ${f.controller}.`,
        ],
      },
    ],
  }),
};

/* ------------------------------------------------------------------ */
/* English                                                              */
/* ------------------------------------------------------------------ */

const EN: Record<LegalSlug, (f: Facts) => LegalDoc> = {
  privacy: (f) => ({
    title: "Privacy notice",
    intro:
      "Saklı Kalsın has no accounts and collects as little as possible. This notice explains what we collect and why, who can see it, how long we keep it and how you can have it deleted.",
    sections: [
      { id: "controller", title: "Data controller", blocks: [`Data controller: ${f.controller}. Contact: ${f.email}.`] },
      {
        id: "collect",
        title: "What we collect",
        blocks: [
          "When you create a box:",
          {
            list: [
              "The name shown on your box (a nickname is fine) and your site language.",
              "Your email address, only if you add it. It is used only to verify the address, recover access to your box, tell you when it opens and warn you before it is deleted. We never send marketing emails.",
            ],
          },
          "When you leave a memory (all optional, at least one required):",
          {
            list: [
              "Your name (leave it empty to appear as anonymous).",
              "Your letter; a song link, its title, artist and your note.",
              "A voice recording of up to 60 seconds.",
              "A photo. Photos are re-processed on our server: all EXIF data, including location (GPS), is removed and the original file is not kept.",
              "Whether you allow the memory to appear on a public page (default: no).",
            ],
          },
          "Technical data:",
          {
            list: [
              "Strictly necessary cookies (listed below). No advertising or tracking cookies.",
              "To limit abuse, a one-way hash of your IP address made with a secret key; raw IP addresses are not stored in our database. These hashes are deleted within 1 day.",
              "Our hosting provider's standard request logs (IP address, time, requested page), kept for the provider's short retention period.",
              "When you report something: the reason and note you choose. The address of people reporting from a public page is not stored.",
              "To improve the site, only daily totals: boxes created, memories left, emails verified, boxes opened for the first time and clicks on the share buttons (X, WhatsApp, Instagram, copy). These totals contain nothing about who you are, which box or which link; no cookies or external analytics services are used.",
            ],
          },
        ],
      },
      {
        id: "who",
        title: "Who can see what",
        blocks: [
          {
            list: [
              `Before ${f.unlockDay} 00:00 (Türkiye time) nobody can see what's inside the memories; even the box owner only sees counts by type. This lock is enforced on the server.`,
              "After the opening, the box owner sees the memories in their own box.",
              "If the owner makes the box public, only memories whose senders allowed it and that have not been reported appear on the public page. The owner can hide it again at any time.",
              "Administrators don't read content routinely. When there is a report or a security reason, an authorised moderator can view the memory concerned after writing down why; every view is logged.",
              "If you lose your secret link and didn't add an email, you can contact us; once you confirm you own the box, we can give you a new secret link. This is done only at your request, with a written reason, and is logged; the old link stops working and the new one isn't stored.",
              "If you left a memory and lost your edit link, you can contact us; once you confirm you wrote it, we can give you a new edit link. To find it we use what you remember (the name you wrote, the day you left it, the song you added or a word you wrote). The system does the matching; neither we nor the box owner see its content or other senders' names. This is done only at your request, with a written reason, and is logged; the old edit link stops working.",
              "Your email address is never shown to anyone or shared with your friends.",
            ],
          },
        ],
      },
      {
        id: "purposes",
        title: "Why we process it (purposes and legal bases)",
        blocks: [
          {
            list: [
              "Providing the service: creating the box, keeping memories and showing them to the owner at the opening, letting senders edit and delete (performance of a contract).",
              "Public sharing: only if the sender allowed it and the owner made the box public (consent, which can be withdrawn at any time).",
              "Security and abuse prevention: rate limits, bot checks, reports and moderation (legitimate interests).",
              "Legal obligations and requests from competent authorities.",
            ],
          },
        ],
      },
      {
        id: "providers",
        title: "Service providers and international transfers",
        blocks: [
          "We use the following providers to run the service. Some process data outside Türkiye; transfers are limited to what the service needs and covered by the providers' data processing terms.",
          {
            list: [
              "Vercel: hosting and request logs.",
              "Supabase: database and storage of voice recordings and photos (European Union region).",
              "Resend: sending emails (only if you added an email address).",
              "Cloudflare Turnstile: bot checks; browser signals and your IP address are sent to Cloudflare.",
              "Google / YouTube: if you press the ♪ button, background music loads in YouTube's privacy-enhanced (youtube-nocookie) player; if you don't, no request goes to YouTube.",
              ...(f.ads
                ? [
                    "Google AdSense: only in the ad space on the home page. Google may use cookies and device information to show ads, and shows its own consent screen for this. Your memories, links, email or box details are never sent to the ad provider.",
                  ]
                : []),
            ],
          },
          f.ads
            ? "We don't sell your data. Ads appear only on the home page; box, memory, legal and admin pages have no ads."
            : "We don't sell your data or share it with anyone for advertising.",
        ],
      },
      {
        id: "retention",
        title: "How long we keep it",
        blocks: [
          `Boxes stay on the site for ${RETENTION_DAYS} days after the opening. At the end of ${f.deleteDay}, all boxes, memories, voice recordings, photos and the email addresses linked to boxes are permanently deleted. About 14 days before, owners who verified their email and didn't turn off reminders get a warning; you can download all memories as a free ZIP file.`,
          {
            list: [
              "If you delete your box or memory earlier, the data is deleted right away; files are removed shortly after through a deletion queue.",
              "Copies in our hosting providers' automatic backups are removed when the backup cycle completes (within 30 days at most).",
              "Addresses that bounced or complained are kept only as a one-way hash so we never email them again.",
              "Administrator activity logs contain no content, email addresses or links.",
            ],
          },
        ],
      },
      {
        id: "cookies",
        title: "Cookies",
        blocks: [
          "We only use cookies needed for the site to work; all are HttpOnly (scripts on the page can't read them):",
          {
            list: [
              "sk_v: a random visitor ID that prevents leaving two memories in the same box (400 days).",
              "sk_o_…: the box owner's session in this browser (180 days).",
              "sk_e_…: a memory sender's editing session (120 days).",
              "sk_h: shows you passed the bot check (30 minutes).",
            ],
          },
          f.ads
            ? "There are no analytics cookies. For the ad space on the home page, Google AdSense uses its own cookies only as you allow in Google's consent screen; other pages have no ad cookies."
            : "There are no analytics or advertising cookies, so no separate cookie consent is requested.",
        ],
      },
      {
        id: "rights",
        title: "Your rights",
        blocks: [
          "You can ask to access, correct or delete your data, or object to its processing. Since there are no accounts, you can do most of this yourself right away:",
          {
            list: [
              "Delete your box: \"Delete my box permanently\" in the owner panel.",
              "Edit or delete your memory, or withdraw sharing consent: the edit link you got after leaving it. Deleting and withdrawing consent keep working after the campaign closes.",
              "Stop emails: the link in every email.",
              "Download all memories: the ZIP in the owner panel after the opening.",
            ],
          },
          `For anything else, write to ${f.email}. With no accounts, we can only match you to data through your secret link or a verified email, so we may ask you to open the link or write from the verified address. We reply within 30 days. You also have the right to complain to a data protection authority.`,
        ],
      },
      { id: "age", title: "Age limit", blocks: ["Saklı Kalsın is not for anyone under 16. If we learn a box or memory belongs to someone under 16, we delete it."] },
      {
        id: "security",
        title: "Security",
        blocks: [
          "Connections are encrypted with HTTPS. Secret owner and edit links are stored only as one-way hashes; if you lose a link, we can't see it either. Administrator access is protected by two-step verification, role limits and activity logs. No system is perfect; if a breach happens we will report it within the legal deadlines.",
        ],
      },
      { id: "changes", title: "Changes", blocks: ["If we change this notice, we'll publish the current version here with its date, and announce important changes on the site."] },
    ],
  }),

  terms: (f) => ({
    title: "Terms of use",
    intro: "By using Saklı Kalsın you agree to these terms. We kept them short.",
    sections: [
      {
        id: "service",
        title: "The service",
        blocks: [
          `Saklı Kalsın is a free memory box where the people you love can leave you letters, songs, voices and photos, opening on ${f.unlockDay} at 00:00 (Türkiye time). No account is needed. The service is provided by ${f.controller}.`,
        ],
      },
      { id: "age", title: "Who can use it", blocks: ["You must be at least 16 to create a box or leave a memory."] },
      {
        id: "rules",
        title: "Boxes and memories",
        blocks: [
          {
            list: [
              "The opening date is the same for everyone and can't be changed. At the opening, new boxes, new memories and edits close.",
              "Each person can leave one memory per box and edit it up to 5 times. With no accounts, this is applied per browser.",
              "Each box has limits (for example up to 100 memories, 20 voice recordings and 20 photos).",
              "Your secret owner link and edit link are your keys. Anyone who has the link can manage the box or memory, so don't share it. If you didn't add an email, we can't restore a lost link.",
              `After the opening, boxes stay on the site until the end of ${f.deleteDay} and are then permanently deleted. Download what you want to keep as a ZIP before then.`,
            ],
          },
        ],
      },
      {
        id: "content",
        title: "Your content stays yours",
        blocks: [
          "You keep the rights to the letters, recordings and photos you leave. You give us only the permission needed to run the service: to store the content, show it to the box owner at the opening and, if you allowed it, show it on the public page when the owner makes the box public. This permission ends when you delete the content.",
          "Only share content you have the right to share. Ask people before sharing their photos or voices. For songs, only official links are stored; don't upload music files.",
          "Content must follow the Community guidelines. We may hide or remove content that breaks them, or suspend or delete a box, without prior notice.",
        ],
      },
      {
        id: "warranty",
        title: "Warranty and liability",
        blocks: [
          "The service is provided as is, free of charge. We can't guarantee it will always work without interruption or errors, or that every inappropriate item will be caught. People are responsible for the content they leave. To the extent permitted by law, we are not liable for indirect damages; liability for intent and gross negligence is unaffected.",
          "We recommend downloading a ZIP copy of memories that matter to you.",
        ],
      },
      { id: "law", title: "Governing law", blocks: ["These terms are governed by the laws of the Republic of Türkiye. Your statutory rights as a consumer are not affected."] },
      { id: "changes", title: "Changes and contact", blocks: [`If we change these terms, we'll publish the current version here with its date. Questions: ${f.email}.`] },
    ],
  }),

  "community-guidelines": () => ({
    title: "Community guidelines",
    intro: "Saklı Kalsın is for love, thanks and good memories. When you leave a memory, think of the person who will read or hear it later.",
    sections: [
      {
        id: "not-allowed",
        title: "Not allowed",
        blocks: [
          {
            list: [
              "Threats, harassment, bullying, humiliation or anything meant to frighten someone.",
              "Hate speech targeting traits such as race, ethnicity, religion, gender, sexual orientation or disability.",
              "Sexual content; any sexual content involving minors (reported to the authorities).",
              "Intimate images or recordings shared without the person's consent.",
              "Other people's personal details such as phone numbers, addresses or bank accounts.",
              "Ads, spam, scams or harmful links. A text can contain at most 2 links.",
              "Speaking for or impersonating someone else.",
              "Content promoting violence or self-harm, or illegal content.",
              "Music files whose copyright belongs to someone else (songs are added only as official links).",
            ],
          },
        ],
      },
      {
        id: "how",
        title: "How we enforce this",
        blocks: [
          {
            list: [
              "After the opening the box owner can report or delete any memory; every card on a public page has a \"Report\" button.",
              "A reported memory is removed from the public page immediately until it is reviewed.",
              "Memories containing a phone number, email address, IBAN or threatening phrase are automatically queued for review and kept off the public page. A human always makes the decision.",
              "A moderator reviews the content after writing down why, and then keeps it, quarantines it or removes it permanently. If needed, the box is suspended.",
              "No system catches everything; reporting what you see really helps.",
            ],
          },
        ],
      },
      { id: "emergency", title: "Emergencies", blocks: ["If someone is in serious danger, call your local emergency number first (112 in Türkiye and the EU). Then report the content and write to us."] },
    ],
  }),

  contact: (f) => ({
    title: "Support and data deletion",
    intro: "You can do most things yourself, right away, without writing to us. Check below first.",
    sections: [
      {
        id: "self-service",
        title: "Things you can do yourself",
        blocks: [
          {
            list: [
              "I want to delete my box → open your box with your secret owner link and use \"Delete my box permanently\" at the bottom. Deletion is permanent.",
              "I want to change or delete my memory, or withdraw my sharing consent → open the edit link you got after leaving it. Deleting and withdrawing consent keep working after the campaign closes.",
              "I lost my box link → if you added and verified an email, request a new sign-in link on the page below.",
              "I don't want emails → the \"Turn off reminders\" link in the email.",
              "I saw something inappropriate → the \"Report\" button next to the memory.",
              "I want a copy of my memories → \"Download the Memory Book (PDF)\" or \"Download all files (ZIP)\" in the owner panel after the opening.",
            ],
          },
          { links: [{ href: "/recover", label: "Recover my access" }] },
        ],
      },
      {
        id: "no-link",
        title: "I have neither the link nor an email",
        blocks: [
          "With no accounts, we have no other way to confirm a box is yours. So we can't open it for you or send you its content; this also protects your box from others. If you want a box or memory deleted for safety or privacy reasons, write to us with the box's public link and the reason. Never send us your secret link.",
        ],
      },
      {
        id: "write",
        title: "Write to us",
        blocks: [
          `Support, data requests and legal notices: ${f.email}. We reply within 30 days. Please don't send recordings, photos or secret links.`,
          `Data controller: ${f.controller}.`,
        ],
      },
    ],
  }),
};
