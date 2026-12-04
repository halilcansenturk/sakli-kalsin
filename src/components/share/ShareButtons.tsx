"use client";

import { useSyncExternalStore } from "react";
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

const subscribe = () => () => {};

export function ShareButtons({ publicUrl, text }: { publicUrl: string; text: string }) {
  const { dict } = useI18n();
  const canShare = useSyncExternalStore(
    subscribe,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={xIntentUrl(text, publicUrl)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track({ event: "share_clicked", channel: "x" })}
        className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-cream px-5 font-semibold text-night"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.3l-4.9-6.4L5.2 21H2.1l7.3-8.3L1.8 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" />
        </svg>
        {dict.created.shareX}
      </a>
      <a
        href={whatsappUrl(text, publicUrl)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track({ event: "share_clicked", channel: "whatsapp" })}
        className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-raised px-5 font-semibold text-cream"
      >
        {dict.created.shareWhatsapp}
      </a>
      {canShare ? (
        <button
          type="button"
          onClick={() => {
            track({ event: "share_clicked", channel: "native" });
            navigator.share({ text, url: publicUrl }).catch(() => {});
          }}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-raised px-5 font-semibold text-cream"
        >
          <Share2 className="h-4 w-4" aria-hidden />
          {dict.created.shareNative}
        </button>
      ) : null}
    </div>
  );
}
