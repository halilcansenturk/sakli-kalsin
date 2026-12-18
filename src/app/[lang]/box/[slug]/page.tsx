import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BridgePrompt } from "@/components/box/BridgeViews";
import { bridgeOutUrl, isLegacyBox } from "@/lib/server/bridge";
import { lang } from "next/root-params";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell, Card } from "@/components/ui/PageShell";
import { OwnerOpenedView, OwnerPendingView } from "@/components/box/Views";
import { accepting, requestContext } from "@/lib/server/context";
import { getOwnerView, isValidSlug } from "@/lib/server/boxes";
import { AppError } from "@/lib/server/errors";
import { getOwnerEmail } from "@/lib/server/email";
import { LostAccessActions } from "@/components/email/EmailViews";
import { ownerCookie, readCookie } from "@/lib/server/http";
import { headers } from "next/headers";
import { getOwnerSharing } from "@/lib/server/public-box";

/**
 * Kutu sahibi paneli. TARİH KİLİDİ sunucuda: açılıştan önce bu sayfanın HTML'ine,
 * RSC yüküne veya gizli DOM'a hiçbir hatıra içeriği girmez — yalnız adetler.
 */
export default async function OwnerBoxPage({ params }: PageProps<"/[lang]/box/[slug]">) {
  const l = await lang();
  const dict = getDictionary(isLocale(l) ? l : defaultLocale);
  return (
    <PageShell homeLabel={dict.common.home}>
      <Suspense
        fallback={
          <Card className="text-center text-muted">
            <p role="status">{dict.common.loading}</p>
          </Card>
        }
      >
        <OwnerContent params={params} noAccess={{ title: dict.owner.noAccessTitle, body: dict.owner.noAccessBody }} />
      </Suspense>
    </PageShell>
  );
}

async function OwnerContent({
  params,
  noAccess,
}: {
  params: Promise<{ slug: string }>;
  noAccess: { title: string; body: string };
}) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const ctx = await requestContext();
  let view;
  try {
    view = await getOwnerView(ctx, slug, await readCookie(ownerCookie(slug)));
  } catch (e) {
    if (e instanceof AppError && e.code === "unauthorized") {
      return (
        <Card className="text-center">
          <h1 className="font-display text-2xl text-cream">{noAccess.title}</h1>
          <p className="mt-2 text-muted">{noAccess.body}</p>
          {(await isLegacyBox(ctx, slug)) ? <BridgePrompt kind="box" href={bridgeOutUrl(slug, "box")} /> : null}
          <LostAccessActions slug={slug} />
        </Card>
      );
    }
    throw e;
  }

  const email = await getOwnerEmail(ctx, slug, await readCookie(ownerCookie(slug)));
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${h.get("host")}`;
  const siteUrl = origin.replace(/\/$/, "");
  const publicUrl = `${siteUrl}/h/${slug}`;

  if (view.state === "locked") {
    return (
      <OwnerPendingView
        slug={slug}
        counts={view.counts}
        publicUrl={publicUrl}
        unlockAt={view.unlockAt}
        timeZone={ctx.campaign.timeZone}
        accepting={view.acceptingMemories}
        campaignOpen={accepting(ctx)}
        email={email}
      />
    );
  }
  const sharing = await getOwnerSharing(ctx, slug, await readCookie(ownerCookie(slug)));
  return (
    <OwnerOpenedView
      slug={slug}
      memories={view.memories}
      nextCursor={view.nextCursor}
      total={view.counts.total}
      email={email}
      sharing={sharing}
      publicUrl={publicUrl}
      siteUrl={siteUrl}
      deleteAt={ctx.campaign.deleteAt}
    />
  );
}
