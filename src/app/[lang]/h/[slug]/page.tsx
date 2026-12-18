import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { format, getDictionary } from "@/lib/i18n";
import { possessive } from "@/lib/i18n/possessive";
import { ogSafeName } from "@/lib/og/card";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { PageShell, Card } from "@/components/ui/PageShell";
import { PublicBoxView, type PublicBoxStatus } from "@/components/box/Views";
import { requestContext } from "@/lib/server/context";
import { getPublicBox, isValidSlug } from "@/lib/server/boxes";
import { visitorState } from "@/lib/server/memories";
import { readCookie, senderCookie, visitorCookie } from "@/lib/server/http";
import { isBoxPublic } from "@/lib/server/public-box";
import Link from "next/link";
import { BridgePrompt } from "@/components/box/BridgeViews";
import { bridgeOutUrl, isLegacyBox } from "@/lib/server/bridge";

/**
 * Paylaşım önizlemesi: yalnız görünen isim (escape React/Next tarafından yapılır, uzunluk sınırlı).
 * Bireysel kutular arama motorlarında listelenmez (noindex), ama X/WhatsApp önizleme botları kartı okuyabilir.
 */
export async function generateMetadata({ params }: PageProps<"/[lang]/h/[slug]">): Promise<Metadata> {
  const l = await lang();
  const locale = isLocale(l) ? l : defaultLocale;
  const dict = getDictionary(locale);
  const { slug } = await params;
  const box = isValidSlug(slug) ? await getPublicBox(await requestContext(), slug) : null;
  const name = box && box.closedReason !== "suspended" ? ogSafeName(box.displayName) : "";
  const robots = { index: false, follow: false };
  if (!name) return { title: dict.meta.title, robots };
  const owner = possessive(name, locale);
  const title = `${format(dict.publicBox.title, { owner })} — Saklı Kalsın`;
  const description = format(dict.og.boxDescription, { owner });
  return {
    title,
    description,
    robots,
    openGraph: { title, description, type: "website", url: `/h/${slug}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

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
  // Alan adı taşımasından önce yazılmış hatıranın sahibi burada tanınmayabilir: "Beni tanı" sunulur.
  const showBridge = status.kind === "open" && (await isLegacyBox(ctx, slug));
  return (
    <>
      {showBridge ? <BridgePrompt kind="h" href={bridgeOutUrl(slug, "h")} /> : null}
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
