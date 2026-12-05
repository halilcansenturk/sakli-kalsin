/** Merkezi marka yapılandırması (logo, başlık, OG, e-posta gönderici adı, admin). */
export const brand = {
  name: "Saklı Kalsın",
  wordmark: "saklı kalsın.",
  slug: "sakli-kalsin",
  tagline: {
    tr: "Zamanı geldiğinde aç.",
    en: "Open it when the time comes.",
  },
  /**
   * İsteğe bağlı arka plan müziği. Yalnız kullanıcı ♪ düğmesine basınca, YouTube'un
   * resmi gömülü oynatıcısıyla (youtube-nocookie) çalar; dosya sunucuda tutulmaz.
   * Gömmeye açık olduğu oEmbed ile doğrulandı (3 Aralık 2026).
   */
  ambientMusic: {
    /**
     * Telifsiz/lisanslı bir ses dosyası (ör. "/audio/ambient.mp3", public/ altında) verilirse
     * müzik görünür oynatıcı olmadan, kısık sesle arka planda çalar ve YouTube kullanılmaz.
     * Dosyanın kullanım hakkı (lisans) belgelenmeden buraya yol yazılmamalı.
     */
    file: null as string | null,
    // Resmi yükleme (WhamVEVO), YouTube'un gömülü oynatıcısıyla; dosya barındırılmaz. Ürün sahibi seçimi, 5 Aralık 2026.
    videoId: "E8gmARGvPlI",
    title: "Last Christmas",
    artist: "Wham!",
  },
} as const;
