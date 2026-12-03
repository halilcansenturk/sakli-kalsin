import { Suspense } from "react";
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell, Card } from "@/components/ui/PageShell";
import { PublicBoxView, type PublicBoxStatus } from "@/components/box/Views";
import { requestContext } from "@/lib/server/context";
import { getPublicBox, isValidSlug } from "@/lib/server/boxes";
import { visitorState } from "@/lib/server/memories";
import { readCookie, senderCookie, visitorCookie } from "@/lib/server/http";
import { isBoxPublic } from "@/lib/server/public-box";
import Link from "next/link";

/** Herkese açık hatıra bırakma sayfası. Yalnız görünen isim ve kampanya bilgisi gösterilir. */
export default async function PublicBoxPage({ params }: PageProps<"/[lang]/h/[slug]">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <Suspense
        fallback={
          <Card className="text-center text-muted" >
            <p role="status">{dict.common.loading}</p>
          </Card>
        }
      >
        <PublicBoxContent params={params} linkLabel={dict.publicMemories.link} />
      </Suspense>
    </PageShell>
  );
}

async function PublicBoxContent({ params, linkLabel }: { params: Promise<{ slug: string }>; linkLabel: string }) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const ctx = await requestContext();
  const box = await getPublicBox(ctx, slug);
  if (!box) notFound();

  let status: PublicBoxStatus;
  if (box.closedReason) status = { kind: "closed", reason: box.closedReason };
  else {
    const v = await visitorState(ctx, slug, await readCookie(visitorCookie()), await readCookie(senderCookie(slug)));
    status = v.hasMemory ? { kind: "already", canEdit: v.canEdit } : { kind: "open" };
  }
  const isPublic = await isBoxPublic(ctx, slug);
  return (
    <>
      {isPublic ? (
        <Link
          href={`/h/${slug}/memories`}
          className="mb-4 inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-accent/60 bg-surface px-4 font-semibold text-accent"
        >
          {linkLabel}
        </Link>
      ) : null}
      <PublicBoxView
        slug={slug}
        ownerName={box.displayName}
        unlockAt={box.unlockAt}
        timeZone={ctx.campaign.timeZone}
        status={status}
      />
    </>
  );
}
