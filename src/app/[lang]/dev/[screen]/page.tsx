import Link from "next/link";
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { resolveCampaign } from "@/lib/campaign";
import { PageShell } from "@/components/ui/PageShell";
import { CreatedView, OwnerOpenedView, OwnerPendingView, SubmittedView } from "@/components/box/Views";

/**
 * Faz 1 ekran önizlemeleri. SADECE geliştirme ortamında vardır; production'da 404.
 * Buradaki tüm veriler açıkça işaretlenmiş MOCK verilerdir.
 */
const SCREENS = ["index", "created", "submitted", "owner", "opened", "closed"] as const;
type Screen = (typeof SCREENS)[number];

export async function generateStaticParams() {
  return SCREENS.map((screen) => ({ screen }));
}

const MOCK = {
  publicUrl: "http://localhost:3000/h/MOCK-ornek-slug",
  secretUrl: "http://localhost:3000/access/MOCK-ornek-slug#MOCK-gizli-token-gercek-degil",
  editUrl: "http://localhost:3000/edit/MOCK-ornek-slug#MOCK-duzenleme-token-gercek-degil",
  counts: { total: 7, message: 5, song: 4, audio: 0, photo: 0 },
  memories: [
    { id: "00000000-0000-4000-8000-000000000001", senderName: "MOCK Ece", message: "MOCK — Belki sana hiç söylemedim ama iyi ki tanışmışız.", songUrl: null, songTitle: null, artistName: null, songNote: null, audio: null, photo: null, publicConsent: true, createdAt: "2026-12-10T18:30:00.000Z" },
    { id: "00000000-0000-4000-8000-000000000002", senderName: null, message: null, songUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", songTitle: "MOCK Şarkı", artistName: "MOCK Sanatçı", songNote: "MOCK not", audio: null, photo: null, publicConsent: false, createdAt: "2026-12-12T09:05:00.000Z" },
  ],
};

export default async function DevScreen({ params }: PageProps<"/[lang]/dev/[screen]">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { screen } = await params;
  if (!(SCREENS as readonly string[]).includes(screen)) notFound();
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  const campaign = resolveCampaign();

  const banner = (
    <div role="note" className="sticky top-0 z-50 bg-warm px-4 py-2 text-center text-sm font-semibold text-cream">
      {dict.dev.banner}
    </div>
  );

  const s = screen as Screen;
  return (
    <PageShell homeLabel={dict.common.home} banner={banner}>
      {s === "index" ? (
        <div>
          <h1 className="font-display text-3xl text-cream">{dict.dev.title}</h1>
          <ul className="mt-4 flex flex-col gap-2">
            {SCREENS.filter((x) => x !== "index").map((x) => (
              <li key={x}>
                <Link className="text-accent underline underline-offset-4" href={`/dev/${x}`}>
                  /dev/{x}
                </Link>
              </li>
            ))}
            <li>
              <Link className="text-accent underline underline-offset-4" href="/create">/create</Link>
            </li>
          </ul>
        </div>
      ) : null}
      {s === "created" ? <CreatedView slug="MOCK-ornek-slug-000000" publicUrl={MOCK.publicUrl} secretUrl={MOCK.secretUrl} /> : null}
      {s === "submitted" ? <SubmittedView slug="MOCK-ornek-slug-000000" editUrl={MOCK.editUrl} remaining={5} /> : null}
      {s === "owner" ? (
        <OwnerPendingView
          slug="MOCK-ornek-slug-000000"
          counts={MOCK.counts}
          publicUrl={MOCK.publicUrl}
          unlockAt={campaign.unlockAt}
          timeZone={campaign.timeZone}
          accepting
          campaignOpen
        />
      ) : null}
      {s === "opened" ? (
        <OwnerOpenedView
          slug="MOCK-ornek-slug-000000"
          memories={MOCK.memories}
          nextCursor={null}
          total={MOCK.memories.length}
          sharing={{ visibility: "private", consentCount: 1 }}
          publicUrl={MOCK.publicUrl}
          siteUrl="https://example.invalid"
          deleteAt="2027-03-31T21:00:00.000Z"
        />
      ) : null}
      {s === "closed" ? (
        <div className="pt-10 text-center">
          <h1 className="font-display text-3xl text-cream">{dict.errors.closedTitle}</h1>
          <p className="mt-2 text-muted">{dict.errors.closedBody}</p>
        </div>
      ) : null}
    </PageShell>
  );
}
