import Link from "next/link";
import { brand } from "@/lib/brand";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MusicToggle } from "./AmbientMusic";

export function SiteHeader({ homeLabel }: { homeLabel: string }) {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link
        href="/"
        aria-label={`${brand.name} — ${homeLabel}`}
        className="font-display text-2xl font-semibold tracking-tight text-cream sm:text-[1.7rem]"
      >
        {brand.wordmark.slice(0, -1)}
        <span className="text-accent">.</span>
      </Link>
      <div className="flex items-center gap-2">
        <MusicToggle />
        <LanguageSwitcher />
      </div>
    </header>
  );
}
