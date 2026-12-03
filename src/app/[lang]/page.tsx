import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { isLocale, defaultLocale } from "@/lib/i18n/config";
import { resolveCampaign } from "@/lib/campaign";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { Snow } from "@/components/landing/Snow";
import { Countdown } from "@/components/landing/Countdown";
import { CampaignCta } from "@/components/landing/CampaignCta";
import { MemoryTypeCards } from "@/components/landing/MemoryTypeCards";
import { LiveStats } from "@/components/landing/LiveStats";
import { AdSlot } from "@/components/ui/AdSlot";
import { MemoryBoxArt } from "@/components/box/MemoryBoxArt";

export default async function HomePage() {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  const campaign = resolveCampaign();

  return (
    <>
      <div className="relative">
        <Snow />
        <SiteHeader homeLabel={dict.common.home} />
        <main id="main" className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6">
          {/* Kahraman */}
          <section className="flex flex-col items-center pt-4 text-center sm:pt-10">
            <MemoryBoxArt className="mb-6" />
            <h1 className="font-display text-[2.6rem] leading-[1.05] font-semibold text-balance text-cream sm:text-6xl">
              {dict.home.tagline}
            </h1>
            <p className="mt-4 font-display text-xl text-balance text-accent sm:text-2xl">{dict.home.campaign}</p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-pretty text-muted sm:text-lg">
              {dict.home.description}
            </p>
            <div className="mt-8 w-full">
              <Countdown unlockAt={campaign.unlockAt} timeZone={campaign.timeZone} />
            </div>
            <div className="mt-8 w-full">
              <CampaignCta submissionsCloseAt={campaign.submissionsCloseAt} />
            </div>
          </section>

          {/* Nasıl çalışır */}
          <section aria-labelledby="how" className="mt-20">
            <h2 id="how" className="text-center font-display text-3xl text-cream">
              {dict.home.howTitle}
            </h2>
            <ol className="mt-6 grid gap-3 sm:grid-cols-3">
              {dict.home.how.map((step, i) => (
                <li key={step.title} className="rounded-[var(--radius-card)] border border-line bg-surface/70 p-5">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-accent font-semibold text-night" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 className="mt-3 font-display text-xl text-cream">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Hatıra türleri */}
          <section aria-labelledby="types" className="mt-16">
            <h2 id="types" className="text-center font-display text-3xl text-cream">
              {dict.home.typesTitle}
            </h2>
            <div className="mt-6">
              <MemoryTypeCards dict={dict} />
            </div>
          </section>

          {/* İstatistikler */}
          <section aria-labelledby="stats" className="mx-auto mt-16 max-w-2xl">
            <h2 id="stats" className="mb-4 text-center font-display text-2xl text-cream">
              {dict.home.statsTitle}
            </h2>
            <LiveStats />
          </section>

          <AdSlot placement="home" />
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
