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
        <PublicBoxContent params={params} />
      </Suspense>
    </PageShell>
  );
}

async function PublicBoxContent({ params }: { params: Promise<{ slug: string }> }) {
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
  return (
    <PublicBoxView
      slug={slug}
      ownerName={box.displayName}
      unlockAt={box.unlockAt}
      timeZone={ctx.campaign.timeZone}
      status={status}
    />
  );
}
