"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Share2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { track } from "@/lib/track";

/** X web intent'i yalnızca herkese açık bağlantıyı içerir; gizli bağlantı asla buraya verilmez. */
export function xIntentUrl(text: string, publicUrl: string): string {
  const params = new URLSearchParams({ text, url: publicUrl });
  return `https://x.com/intent/post?${params.toString()}`;
}

/** WhatsApp paylaşım bağlantısı (metin + herkese açık bağlantı). */
export function whatsappUrl(text: string, publicUrl: string): string {
  return `https://wa.me/?${new URLSearchParams({ text: `${text}
${publicUrl}` }).toString()}`;
}

/** Instagram hikâyesi görselinin adresi (yalnız görünen isim içerir; bkz. /api/story). */
export function storyImageUrl(slug: string, locale: string): string {
  return `/api/story/${encodeURIComponent(slug)}?lang=${locale}`;
}

const subscribe = () => () => {};

const btn =
  "inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-2xl px-3 text-center font-semibold leading-tight whitespace-nowrap";
const btnRaised = `${btn} border border-line bg-raised text-cream hover:bg-line`;

export function ShareButtons({ slug, publicUrl, text }: { slug: string; publicUrl: string; text: string }) {
  const { dict } = useI18n();
  const [igStatus, setIgStatus] = useState<IgStatus>(null);
  const canShare = useSyncExternalStore(
    subscribe,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );

  return (
    <div className="flex flex-col gap-2">
      {/* 2×2 ızgara: dar ekranda bile her düğme kendi metnine yetecek genişlikte kalır. Tek kalan son düğme tam satır olur. */}
      <div className="grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">
        <a
          href={xIntentUrl(text, publicUrl)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track({ event: "share_clicked", channel: "x" })}
          className={`${btn} bg-cream text-night`}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.3l-4.9-6.4L5.2 21H2.1l7.3-8.3L1.8 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" />
          </svg>
          {dict.created.shareX}
        </a>
        <a
          href={whatsappUrl(text, publicUrl)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track({ event: "share_clicked", channel: "whatsapp" })}
          className={btnRaised}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path
              fill="currentColor"
              d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"
            />
          </svg>
          {dict.created.shareWhatsapp}
        </a>
        <InstagramButton slug={slug} publicUrl={publicUrl} onStatus={setIgStatus} />
        {canShare ? (
          <button
            type="button"
            onClick={() => {
              track({ event: "share_clicked", channel: "native" });
              navigator.share({ text, url: publicUrl }).catch(() => {});
            }}
            className={btnRaised}
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden />
            {dict.created.shareNative}
          </button>
        ) : null}
      </div>
      {igStatus ? (
        <p role="status" className={`text-sm ${igStatus === "failed" ? "text-error" : "text-muted"}`}>
          {igStatus === "shared" ? dict.created.instagramShared : igStatus === "downloaded" ? dict.created.instagramDownloaded : dict.created.instagramFailed}
        </p>
      ) : null}
    </div>
  );
}

type IgStatus = "shared" | "downloaded" | "failed" | null;

/**
 * Instagram'ın web'den doğrudan paylaşım bağlantısı yoktur. Bunun yerine:
 * 1. Herkese açık bağlantı panoya kopyalanır (hikâyedeki "bağlantı" çıkartmasına yapıştırmak için).
 * 2. Telefonda dosya paylaşımı destekleniyorsa hikâye görseli paylaşım menüsüyle açılır (Instagram seçilir);
 *    desteklenmiyorsa (masaüstü) görsel indirilir.
 * Görsel sayfa açılınca önceden alınır: Safari paylaşım menüsünü yalnız tıklamanın hemen ardından açar,
 * tıklamadan sonra ağ isteği beklenirse menü açılmaz.
 */
function InstagramButton({ slug, publicUrl, onStatus: setStatus }: { slug: string; publicUrl: string; onStatus: (s: IgStatus) => void }) {
  const { dict, locale } = useI18n();
  const file = useRef<File | null>(null);
  const src = storyImageUrl(slug, locale);

  useEffect(() => {
    let alive = true;
    fetch(src, { credentials: "omit" })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (alive) file.current = new File([b], "sakli-kalsin-hikaye.png", { type: "image/png" });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [src]);

  const onClick = () => {
    track({ event: "share_clicked", channel: "instagram" });
    const copied = navigator.clipboard?.writeText(publicUrl).then(
      () => true,
      () => false,
    ) ?? Promise.resolve(false);
    const f = file.current;
    if (f && typeof navigator.canShare === "function" && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).then(
        () => setStatus("shared"),
        // Kullanıcı menüyü kapattıysa (AbortError) sessiz kal; bağlantı yine panoda.
        (e: unknown) => setStatus(e instanceof DOMException && e.name === "AbortError" ? null : "failed"),
      );
      return;
    }
    // Masaüstü: görsel indirilir (önceden alınamadıysa doğrudan adresinden).
    const a = document.createElement("a");
    const objectUrl = f ? URL.createObjectURL(f) : null;
    a.href = objectUrl ?? src;
    a.download = "sakli-kalsin-hikaye.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    void copied.then((ok) => setStatus(ok ? "downloaded" : "failed"));
  };

  return (
    <button type="button" onClick={onClick} className={btnRaised}>
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
      {dict.created.shareInstagram}
    </button>
  );
}
