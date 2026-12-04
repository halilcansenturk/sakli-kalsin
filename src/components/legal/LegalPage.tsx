import Link from "next/link";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { resolveCampaign } from "@/lib/campaign";
import { LEGAL_UPDATED, legalInfo } from "@/lib/legal/config";
import { legalDoc, type LegalBlock, type LegalSlug } from "@/lib/legal/content";
import { PageShell } from "@/components/ui/PageShell";

export const LEGAL_SLUGS: LegalSlug[] = ["privacy", "terms", "community-guidelines", "contact"];

export function legalTitle(slug: LegalSlug, locale: Locale): string {
  const c = resolveCampaign();
  return legalDoc(slug, locale, legalInfo(), c.unlockAt, c.deleteAt).title;
}

function Block({ b }: { b: LegalBlock }) {
  if (typeof b === "string") return <p>{b}</p>;
  if ("list" in b)
    return (
      <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
        {b.list.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    );
  return (
    <p className="flex flex-wrap gap-3">
      {b.links.map((l) => (
        <Link key={l.href} href={l.href} className="font-semibold text-accent underline underline-offset-4 hover:text-cream">
          {l.label}
        </Link>
      ))}
    </p>
  );
}

/** Statik yasal sayfa: başlık, güncelleme tarihi, içindekiler, bölümler ve diğer yasal sayfalara bağlantılar. */
export function LegalPage({ slug, locale }: { slug: LegalSlug; locale: Locale }) {
  const dict = getDictionary(locale);
  const c = resolveCampaign();
  const doc = legalDoc(slug, locale, legalInfo(), c.unlockAt, c.deleteAt);
  const updated = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(LEGAL_UPDATED),
  );
  return (
    <PageShell homeLabel={dict.common.home}>
      <article className="flex flex-col gap-6 pt-4 text-[15px] leading-relaxed text-cream/90">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-3xl text-cream sm:text-4xl">{doc.title}</h1>
          <p className="text-xs text-muted">{dict.legal.updated.replace("{date}", updated)}</p>
          <p className="text-muted">{doc.intro}</p>
        </header>
        {doc.sections.length > 3 ? (
          <nav aria-label={dict.legal.toc} className="rounded-2xl border border-line bg-surface/60 p-4 text-sm">
            <p className="mb-2 font-semibold text-cream">{dict.legal.toc}</p>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted">
              {doc.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="hover:text-accent">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {doc.sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="flex scroll-mt-20 flex-col gap-3">
            <h2 id={`${s.id}-h`} className="font-display text-xl text-cream">
              {s.title}
            </h2>
            {s.blocks.map((b, i) => (
              <Block key={i} b={b} />
            ))}
          </section>
        ))}
        <nav aria-label={dict.legal.other} className="flex flex-wrap gap-x-4 gap-y-2 border-t border-line/60 pt-4 text-sm">
          {LEGAL_SLUGS.filter((x) => x !== slug).map((x) => (
            <Link key={x} href={`/${x}`} className="text-muted underline underline-offset-4 hover:text-accent">
              {dict.legal.links[x]}
            </Link>
          ))}
        </nav>
      </article>
    </PageShell>
  );
}
