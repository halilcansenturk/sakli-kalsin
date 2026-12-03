"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import { useServerNow } from "@/lib/use-server-clock";

/**
 * Ana CTA. Sunucu saatine göre kampanya kapandıysa kutu oluşturma çağrısı yerine
 * kapanış mesajı gösterilir. (Asıl kapanış kontrolü Faz 2'de API'de uygulanır.)
 */
export function CampaignCta({ submissionsCloseAt }: { submissionsCloseAt: string }) {
  const { dict } = useI18n();
  const { now, clock } = useServerNow(1000);
  const closed =
    clock.status === "synced" &&
    now !== null &&
    now >= Date.parse(clock.submissionsCloseAt ?? submissionsCloseAt);

  if (closed) {
    return (
      <div role="status" className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-5 text-center">
        <p className="font-display text-xl text-cream">{dict.home.closedTitle}</p>
        <p className="mt-2 text-sm text-muted">{dict.home.closedBody}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <Link
        href="/create"
        className="inline-flex min-h-14 w-full max-w-xs items-center justify-center rounded-2xl bg-accent px-6 text-lg font-semibold text-night shadow-[0_10px_40px_-10px_rgb(254_218_117/0.6)] transition-transform hover:-translate-y-0.5 active:translate-y-0"
      >
        {dict.home.cta}
      </Link>
      <p className="text-sm text-muted">{dict.home.free}</p>
    </div>
  );
}
