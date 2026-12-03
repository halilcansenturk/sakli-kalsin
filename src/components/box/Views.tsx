"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { KeyRound, ShieldAlert, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { useDraft } from "@/lib/use-draft";
import { format } from "@/lib/i18n";
import { possessive } from "@/lib/i18n/possessive";
import { Card } from "@/components/ui/PageShell";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { CopyField } from "@/components/share/CopyField";
import { ShareButtons } from "@/components/share/ShareButtons";
import { Countdown } from "@/components/landing/Countdown";
import { CassetteIcon, EnvelopeIcon, PolaroidIcon, VinylIcon } from "@/components/icons/MemoryIcons";

/* ------------------------------------------------------------------ */
/* /created — kutu oluşturuldu                                          */
/* ------------------------------------------------------------------ */
export function CreatedView({ publicUrl, secretUrl }: { publicUrl: string; secretUrl: string }) {
  const { dict } = useI18n();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-4xl text-cream">{dict.created.title}</h1>
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-cream">{dict.created.publicLinkTitle}</h2>
        <p className="text-sm text-muted">{dict.created.publicLinkBody}</p>
        <CopyField id="public-link" label={dict.created.publicLinkTitle} value={publicUrl} />
        <ShareButtons publicUrl={publicUrl} text={dict.share.ownerText} />
      </Card>
      <Card className="flex flex-col gap-3 border-warm/70">
        <h2 className="flex items-center gap-2 font-display text-xl text-cream">
          <KeyRound className="h-5 w-5 text-accent" aria-hidden />
          {dict.created.secretTitle}
        </h2>
        <p className="flex gap-2 rounded-xl bg-warm/15 p-3 text-sm text-cream">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden />
          {dict.created.secretWarning}
        </p>
        <CopyField id="secret-link" label={dict.created.secretTitle} value={secretUrl} tone="secret" />
        <p className="text-xs text-muted">{dict.created.secretNeverShare}</p>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* /h/[slug] — herkese açık hatıra bırakma                              */
/* ------------------------------------------------------------------ */
export function PublicBoxView({ ownerName, unlockAt, timeZone }: { ownerName: string; unlockAt: string; timeZone: string }) {
  const { dict, locale } = useI18n();
  const [form, setForm] = useDraft(`sk:memory:${ownerName}`, { sender: "", message: "", song: "", consent: false as boolean });
  const [notice, setNotice] = useState<string | null>(null);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.message.trim() && !form.song.trim()) {
      setNotice(dict.publicBox.atLeastOne);
      return;
    }
    setNotice(dict.create.devNotice);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="text-center">
        <h1 className="font-display text-4xl text-balance text-cream">
          {format(dict.publicBox.title, { owner: possessive(ownerName, locale) })}
        </h1>
        <p className="mt-3 text-pretty text-muted">{dict.publicBox.invite}</p>
      </header>
      <Countdown unlockAt={unlockAt} timeZone={timeZone} size="sm" />
      <form noValidate onSubmit={onSubmit}>
        <Card className="flex flex-col gap-5">
          <TextAreaField
            id="message"
            label={
              <span className="flex items-center gap-2">
                <EnvelopeIcon className="h-6 w-6" /> {dict.publicBox.messageLabel}
              </span>
            }
            maxLength={1600}
            counter={{ current: [...form.message].length, max: 1500 }}
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          />
          <TextField
            id="song"
            type="url"
            inputMode="url"
            label={
              <span className="flex items-center gap-2">
                <VinylIcon className="h-6 w-6" /> {dict.publicBox.songLabel}
              </span>
            }
            hint={dict.publicBox.songHint}
            placeholder="https://open.spotify.com/track/…"
            value={form.song}
            onChange={(e) => setForm((f) => ({ ...f, song: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            {[
              { Icon: CassetteIcon, label: dict.publicBox.audioLabel },
              { Icon: PolaroidIcon, label: dict.publicBox.photoLabel },
            ].map(({ Icon, label }) => (
              <div key={label} className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-3 text-center opacity-70">
                <Icon className="h-10 w-10" />
                <span className="text-sm font-semibold text-cream">{label}</span>
              </div>
            ))}
            <p className="col-span-2 text-xs text-muted">{dict.publicBox.phase3}</p>
          </div>
          <TextField
            id="sender"
            autoComplete="nickname"
            label={dict.publicBox.senderLabel}
            hint={dict.publicBox.senderHint}
            maxLength={60}
            value={form.sender}
            onChange={(e) => setForm((f) => ({ ...f, sender: e.target.value }))}
          />
          <div className="flex gap-3 rounded-2xl border border-line bg-night/50 p-4">
            <input
              id="consent"
              type="checkbox"
              checked={form.consent}
              onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))}
              aria-describedby="consent-hint"
              className="mt-1 h-5 w-5 shrink-0 accent-[var(--sk-accent)]"
            />
            <div>
              <label htmlFor="consent" className="text-sm font-semibold text-cream">
                {dict.publicBox.consentLabel}
              </label>
              <p id="consent-hint" className="text-xs text-muted">
                {dict.publicBox.consentHint}
              </p>
            </div>
          </div>
          <p className="flex gap-2 text-sm text-muted">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            {dict.publicBox.privacyNote}
          </p>
          <button type="submit" className="min-h-14 rounded-2xl bg-accent px-6 text-lg font-semibold text-night">
            {dict.publicBox.submit}
          </button>
          <p role="status" aria-live="polite" className={notice ? "text-sm text-cream" : "sr-only"}>
            {notice ?? ""}
          </p>
        </Card>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* /submitted — hatıra gönderildi (reklamsız onay ekranı)              */
/* ------------------------------------------------------------------ */
export function SubmittedView({ editUrl, remaining }: { editUrl: string; remaining: number }) {
  const { dict } = useI18n();
  return (
    <div className="flex flex-col gap-5 text-center">
      <EnvelopeIcon className="mx-auto h-24 w-24 -rotate-6" />
      <h1 className="font-display text-3xl text-balance text-cream">{dict.submitted.title}</h1>
      <p className="text-muted">{dict.submitted.body}</p>
      <Card className="flex flex-col gap-3 text-left">
        <h2 className="flex items-center gap-2 font-display text-xl text-cream">
          <KeyRound className="h-5 w-5 text-accent" aria-hidden />
          {dict.submitted.editTitle}
        </h2>
        <p className="text-sm text-muted">{dict.submitted.editBody}</p>
        <CopyField id="edit-link" label={dict.submitted.editTitle} value={editUrl} tone="secret" />
        <p className="text-sm font-semibold text-accent">{format(dict.submitted.remaining, { count: remaining })}</p>
      </Card>
      <Link href="/create" className="inline-flex min-h-14 items-center justify-center rounded-2xl bg-accent px-6 text-lg font-semibold text-night">
        {dict.submitted.cta}
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* /box/[slug] — sahip paneli, açılıştan önce                           */
/* ------------------------------------------------------------------ */
export type TypeCounts = { total: number; message: number; song: number; audio: number; photo: number };

const OBJECT_ICONS = [EnvelopeIcon, VinylIcon, CassetteIcon, PolaroidIcon];
const MAX_VISIBLE_OBJECTS = 24;

export function OwnerPendingView({
  counts,
  publicUrl,
  unlockAt,
  timeZone,
}: {
  counts: TypeCounts;
  publicUrl: string;
  unlockAt: string;
  timeZone: string;
}) {
  const { dict } = useI18n();
  const visible = Math.min(counts.total, MAX_VISIBLE_OBJECTS);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-center font-display text-4xl text-cream">{dict.owner.waitingTitle}</h1>
      <Countdown unlockAt={unlockAt} timeZone={timeZone} size="sm" />
      <Card>
        <p className="text-center font-display text-2xl text-accent">{format(dict.owner.count, { count: counts.total })}</p>
        {/* Anonim nesneler: içerik veya gönderen bilgisi taşımaz */}
        <div className="relative mt-4 grid min-h-28 grid-cols-6 place-items-center gap-1 rounded-2xl bg-pine/40 p-3 sm:grid-cols-8" aria-hidden="true">
          {Array.from({ length: visible }, (_, i) => {
            const Icon = OBJECT_ICONS[i % OBJECT_ICONS.length];
            return <Icon key={i} className={`h-10 w-10 ${i % 2 ? "rotate-6" : "-rotate-6"}`} />;
          })}
          {counts.total > MAX_VISIBLE_OBJECTS ? (
            <span className="absolute right-2 bottom-2 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-night">
              +{counts.total - MAX_VISIBLE_OBJECTS}
            </span>
          ) : null}
        </div>
        <h2 className="mt-5 text-sm font-semibold text-cream">{dict.owner.byType}</h2>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["message", "song", "audio", "photo"] as const).map((k) => (
            <div key={k} className="rounded-xl bg-night/50 p-3 text-center">
              <dd className="font-display text-xl text-cream tabular-nums">{counts[k]}</dd>
              <dt className="text-xs text-muted">{dict.types[k].title}</dt>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-cream">{dict.owner.shareAgain}</h2>
        <CopyField id="owner-public-link" label={dict.owner.shareAgain} value={publicUrl} />
        <ShareButtons publicUrl={publicUrl} text={dict.share.ownerText} />
      </Card>
    </div>
  );
}
