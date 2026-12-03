import { brand } from "@/lib/brand";

/**
 * Altbilgi. Gizlilik / koşullar / içerik kuralları / iletişim sayfaları gerçek
 * veri akışı ve hukuki inceleme ile Faz 6'da eklenecek; o zamana kadar çalışmayan
 * bağlantı gösterilmez.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line/60">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-1 px-4 py-6 text-center text-xs text-muted sm:px-6">
        <p className="font-display text-base text-cream">
          {brand.wordmark.slice(0, -1)}
          <span className="text-accent">.</span>
        </p>
        <p>© 2026 {brand.name}</p>
      </div>
    </footer>
  );
}
