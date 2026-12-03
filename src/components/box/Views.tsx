"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldAlert, Lock, ExternalLink, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n";
import { possessive } from "@/lib/i18n/possessive";
import { intlLocale } from "@/lib/i18n/config";
import { useDraft } from "@/lib/use-draft";
import { api, apiMessage, newIdemKey } from "@/lib/api-client";
import { validateMemory, type MemoryErrorCode } from "@/lib/validation/memory";
import { Card } from "@/components/ui/PageShell";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { CopyField } from "@/components/share/CopyField";
import { ShareButtons } from "@/components/share/ShareButtons";
import { Countdown } from "@/components/landing/Countdown";
import { CassetteIcon, EnvelopeIcon, PolaroidIcon, VinylIcon } from "@/components/icons/MemoryIcons";

export const btnPrimary =
  "inline-flex min-h-14 items-center justify-center rounded-2xl bg-accent px-6 text-lg font-semibold text-night transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-70";
export const btnQuiet =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-raised px-4 font-semibold text-cream hover:bg-line disabled:opacity-60";
export const btnDanger =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-error/60 px-4 font-semibold text-error hover:bg-error/10 disabled:opacity-60";

/* ------------------------------------------------------------------ */
/* Kutu oluşturuldu                                                    */
/* ------------------------------------------------------------------ */
export function CreatedView({ slug, publicUrl, secretUrl }: { slug: string; publicUrl: string; secretUrl: string }) {
  const { dict } = useI18n();
  return (
    <div className="flex flex-col gap-5">
      <h2 className="font-display text-4xl text-cream">{dict.created.title}</h2>
      <Card className="flex flex-col gap-3">
        <h3 className="font-display text-xl text-cream">{dict.created.publicLinkTitle}</h3>
        <p className="text-sm text-muted">{dict.created.publicLinkBody}</p>
        <CopyField id="public-link" label={dict.created.publicLinkTitle} value={publicUrl} />
        <ShareButtons publicUrl={publicUrl} text={dict.share.ownerText} />
      </Card>
      <Card className="flex flex-col gap-3 border-warm/70">
        <h3 className="flex items-center gap-2 font-display text-xl text-cream">
          <KeyRound className="h-5 w-5 text-accent" aria-hidden />
          {dict.created.secretTitle}
        </h3>
        <p className="flex gap-2 rounded-xl bg-warm/15 p-3 text-sm text-cream">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden />
          {dict.created.secretWarning}
        </p>
        <CopyField id="secret-link" label={dict.created.secretTitle} value={secretUrl} tone="secret" />
        <p className="text-xs text-muted">{dict.created.secretNeverShare}</p>
      </Card>
      <Link href={`/box/${slug}`} className={btnPrimary}>
        {dict.created.goToBox}
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hatıra alanları (gönderim ve düzenleme ortak)                       */
/* ------------------------------------------------------------------ */
export type MemoryForm = { senderName: string; message: string; songUrl: string; publicConsent: boolean };
export type FieldErrors = Partial<Record<"senderName" | "message" | "songUrl", MemoryErrorCode>>;

export function MemoryFields({
  form,
  setForm,
  errors,
  clearError,
}: {
  form: MemoryForm;
  setForm: (fn: (f: MemoryForm) => MemoryForm) => void;
  errors: FieldErrors;
  clearError: (k: keyof FieldErrors) => void;
}) {
  const { dict } = useI18n();
  const fe = dict.publicBox.fieldErrors;
  return (
    <>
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
        error={errors.message ? fe[errors.message] : null}
        onChange={(e) => {
          setForm((f) => ({ ...f, message: e.target.value }));
          clearError("message");
        }}
      />
      <TextField
        id="songUrl"
        type="url"
        inputMode="url"
        label={
          <span className="flex items-center gap-2">
            <VinylIcon className="h-6 w-6" /> {dict.publicBox.songLabel}
          </span>
        }
        hint={dict.publicBox.songHint}
        placeholder="https://open.spotify.com/track/…"
        value={form.songUrl}
        error={errors.songUrl ? fe[errors.songUrl] : null}
        onChange={(e) => {
          setForm((f) => ({ ...f, songUrl: e.target.value }));
          clearError("songUrl");
          clearError("message");
        }}
      />
      <div className="grid grid-cols-2 gap-3" aria-hidden="true">
        {[
          { Icon: CassetteIcon, label: dict.publicBox.audioLabel },
          { Icon: PolaroidIcon, label: dict.publicBox.photoLabel },
        ].map(({ Icon, label }) => (
          <div key={label} className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-3 text-center opacity-60">
            <Icon className="h-10 w-10" />
            <span className="text-sm font-semibold text-cream">{label}</span>
          </div>
        ))}
      </div>
      <p className="-mt-3 text-xs text-muted">{dict.publicBox.phase3}</p>
      <TextField
        id="senderName"
        autoComplete="nickname"
        label={dict.publicBox.senderLabel}
        hint={dict.publicBox.senderHint}
        maxLength={60}
        value={form.senderName}
        error={errors.senderName ? fe[errors.senderName] : null}
        onChange={(e) => {
          setForm((f) => ({ ...f, senderName: e.target.value }));
          clearError("senderName");
        }}
      />
      <div className="flex gap-3 rounded-2xl border border-line bg-night/50 p-4">
        <input
          id="consent"
          type="checkbox"
          checked={form.publicConsent}
          onChange={(e) => setForm((f) => ({ ...f, publicConsent: e.target.checked }))}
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
    </>
  );
}

export function focusFirstError(errors: FieldErrors) {
  const order: (keyof FieldErrors)[] = ["message", "songUrl", "senderName"];
  const first = order.find((k) => errors[k]);
  if (first) document.getElementById(first)?.focus();
}

/* ------------------------------------------------------------------ */
/* /h/[slug] — herkese açık hatıra bırakma                              */
/* ------------------------------------------------------------------ */
export type PublicBoxStatus =
  | { kind: "open" }
  | { kind: "already"; canEdit: boolean }
  | { kind: "closed"; reason: "campaign" | "owner" | "suspended" };

export function PublicBoxView({
  slug,
  ownerName,
  unlockAt,
  timeZone,
  status,
}: {
  slug: string;
  ownerName: string;
  unlockAt: string;
  timeZone: string;
  status: PublicBoxStatus;
}) {
  const { dict, locale } = useI18n();
  const [form, setForm, clearDraft] = useDraft<MemoryForm>(`sk:memory:${slug}`, {
    senderName: "",
    message: "",
    songUrl: "",
    publicConsent: false,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ editToken: string; editsRemaining: number } | null>(null);
  const [current, setCurrent] = useState<PublicBoxStatus>(status);
  const idemKey = useRef<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFailure(null);
    const v = validateMemory(form);
    if (!v.ok) {
      setErrors(v.errors);
      focusFirstError(v.errors);
      return;
    }
    setBusy(true);
    idemKey.current ??= newIdemKey();
    const r = await api<{ editToken: string; editsRemaining: number }>(
      "POST",
      `/api/boxes/${slug}/memories`,
      form,
      idemKey.current,
    );
    setBusy(false);
    if (r.ok) {
      clearDraft();
      idemKey.current = null;
      setDone(r.data);
      window.scrollTo({ top: 0 });
      return;
    }
    if (r.code === "invalid_input" && r.fields) {
      setErrors(r.fields as FieldErrors);
      focusFirstError(r.fields as FieldErrors);
    } else if (r.code === "already_submitted") {
      setCurrent({ kind: "already", canEdit: false });
    } else if (r.code === "campaign_closed" || r.code === "box_closed") {
      setCurrent({ kind: "closed", reason: r.code === "campaign_closed" ? "campaign" : "owner" });
    } else {
      setFailure(apiMessage(dict.api, r.code));
    }
  };

  if (done) {
    return (
      <SubmittedView
        slug={slug}
        editUrl={`${window.location.origin}/edit/${slug}#${done.editToken}`}
        remaining={done.editsRemaining}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="text-center">
        <h1 className="font-display text-4xl text-balance text-cream">
          {format(dict.publicBox.title, { owner: possessive(ownerName, locale) })}
        </h1>
        <p className="mt-3 text-pretty text-muted">{dict.publicBox.invite}</p>
      </header>
      <Countdown unlockAt={unlockAt} timeZone={timeZone} size="sm" />

      {current.kind === "closed" ? (
        <Card className="text-center">
          <p className="font-display text-xl text-cream">{dict.errors.closedTitle}</p>
          <p className="mt-2 text-muted">{dict.publicBox.closed[current.reason]}</p>
        </Card>
      ) : null}

      {current.kind === "already" ? (
        <Card className="flex flex-col gap-3 text-center">
          <EnvelopeIcon className="mx-auto h-16 w-16 -rotate-6" />
          <p className="font-display text-xl text-cream">{dict.publicBox.alreadyTitle}</p>
          <p className="text-muted">{dict.publicBox.alreadyBody}</p>
          {current.canEdit ? (
            <Link href={`/edit/${slug}`} className={btnPrimary}>
              {dict.publicBox.editCta}
            </Link>
          ) : (
            <p className="text-sm text-muted">{dict.publicBox.alreadyNoSession}</p>
          )}
        </Card>
      ) : null}

      {current.kind === "open" ? (
        <form noValidate onSubmit={onSubmit} aria-busy={busy}>
          <Card className="flex flex-col gap-5">
            <MemoryFields
              form={form}
              setForm={setForm}
              errors={errors}
              clearError={(k) => errors[k] && setErrors((er) => ({ ...er, [k]: undefined }))}
            />
            <p className="flex gap-2 text-sm text-muted">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              {dict.publicBox.privacyNote}
            </p>
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? dict.publicBox.submitting : dict.publicBox.submit}
            </button>
            <p role="alert" className={failure ? "text-sm text-error" : "sr-only"}>
              {failure ?? ""}
            </p>
          </Card>
        </form>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hatıra gönderildi (reklamsız onay ekranı)                           */
/* ------------------------------------------------------------------ */
export function SubmittedView({ slug, editUrl, remaining }: { slug: string; editUrl: string; remaining: number }) {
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
        <Link href={`/edit/${slug}`} className={btnQuiet}>
          {dict.publicBox.editCta}
        </Link>
      </Card>
      <Link href="/create" className={btnPrimary}>
        {dict.submitted.cta}
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sahip paneli                                                         */
/* ------------------------------------------------------------------ */
export type TypeCounts = { total: number; message: number; song: number; audio: number; photo: number };

const OBJECT_ICONS = [EnvelopeIcon, VinylIcon, CassetteIcon, PolaroidIcon];
const MAX_VISIBLE_OBJECTS = 24;

function OwnerControls({ slug, accepting, allowToggle }: { slug: string; accepting: boolean; allowToggle: boolean }) {
  const { dict } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const toggle = async () => {
    setBusy(true);
    const r = await api("PATCH", "/api/owner/box", { slug, acceptingMemories: !accepting });
    setBusy(false);
    if (r.ok) router.refresh();
    else setMsg(apiMessage(dict.api, r.code));
  };
  const remove = async () => {
    setBusy(true);
    const r = await api("DELETE", "/api/owner/box", { slug, confirm: slug });
    setBusy(false);
    if (r.ok) {
      setMsg(dict.owner.deleteBoxDone);
      router.replace("/");
    } else setMsg(apiMessage(dict.api, r.code));
  };

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-xl text-cream">{dict.owner.manageTitle}</h2>
      {allowToggle ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">{accepting ? dict.owner.acceptingOn : dict.owner.acceptingOff}</p>
          <button type="button" disabled={busy} onClick={toggle} className={btnQuiet}>
            {accepting ? dict.owner.closeSubmissions : dict.owner.openSubmissions}
          </button>
        </div>
      ) : null}
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className={btnDanger}>
          <Trash2 className="h-4 w-4" aria-hidden />
          {dict.owner.deleteBox}
        </button>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-error/50 bg-error/5 p-4" role="group" aria-label={dict.owner.deleteBox}>
          <p className="text-sm text-cream">{dict.owner.deleteBoxWarning}</p>
          <label className="flex items-center gap-3 text-sm text-cream">
            <input
              type="checkbox"
              checked={understood}
              onChange={(e) => setUnderstood(e.target.checked)}
              className="h-5 w-5 accent-[var(--sk-error)]"
            />
            {dict.owner.deleteBoxConfirm}
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!understood || busy} onClick={remove} className={btnDanger}>
              {dict.owner.deleteBox}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={btnQuiet}>
              {dict.edit.cancel}
            </button>
          </div>
        </div>
      )}
      <p role="status" className={msg ? "text-sm text-cream" : "sr-only"}>
        {msg ?? ""}
      </p>
    </Card>
  );
}

export function OwnerPendingView({
  slug,
  counts,
  publicUrl,
  unlockAt,
  timeZone,
  accepting,
  campaignOpen,
}: {
  slug: string;
  counts: TypeCounts;
  publicUrl: string;
  unlockAt: string;
  timeZone: string;
  accepting: boolean;
  campaignOpen: boolean;
}) {
  const { dict } = useI18n();
  const router = useRouter();
  const visible = Math.min(counts.total, MAX_VISIBLE_OBJECTS);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-center font-display text-4xl text-cream">{dict.owner.waitingTitle}</h1>
      {/* Sıfırda sunucu saati yeniden doğrulanır ve sayfa sunucudan yenilenir; kilit sunucuda kalkar. */}
      <Countdown unlockAt={unlockAt} timeZone={timeZone} size="sm" onReachedZero={() => router.refresh()} />
      <Card>
        <p className="text-center font-display text-2xl text-accent">{format(dict.owner.count, { count: counts.total })}</p>
        {/* Anonim nesneler: içerik veya gönderen bilgisi taşımaz */}
        <div
          className="relative mt-4 grid min-h-28 grid-cols-6 place-items-center gap-1 rounded-2xl bg-pine/40 p-3 sm:grid-cols-8"
          aria-hidden="true"
        >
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
            <div key={k} className="flex flex-col-reverse rounded-xl bg-night/50 p-3 text-center">
              <dt className="text-xs text-muted">{dict.types[k].title}</dt>
              <dd className="font-display text-xl text-cream tabular-nums">{counts[k]}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-cream">{dict.owner.shareAgain}</h2>
        <CopyField id="owner-public-link" label={dict.owner.shareAgain} value={publicUrl} />
        <ShareButtons publicUrl={publicUrl} text={dict.share.ownerText} />
      </Card>
      <OwnerControls slug={slug} accepting={accepting} allowToggle={campaignOpen} />
    </div>
  );
}

export type OwnerMemory = {
  id: string;
  senderName: string | null;
  message: string | null;
  songUrl: string | null;
  publicConsent: boolean;
  createdAt: string;
};

export function OwnerOpenedView({
  slug,
  memories: initial,
  nextCursor: initialCursor,
}: {
  slug: string;
  memories: OwnerMemory[];
  nextCursor: string | null;
}) {
  const { dict, locale } = useI18n();
  const [memories, setMemories] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const [msg, setMsg] = useState<string | null>(null);
  const df = new Intl.DateTimeFormat(intlLocale[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  });

  const loadMore = async () => {
    if (!cursor) return;
    const r = await api<{ state: string; memories: OwnerMemory[]; nextCursor: string | null }>(
      "GET",
      `/api/owner/box?slug=${encodeURIComponent(slug)}&cursor=${encodeURIComponent(cursor)}`,
    );
    if (r.ok && r.data.state === "open") {
      setMemories((m) => [...m, ...r.data.memories]);
      setCursor(r.data.nextCursor);
    } else if (!r.ok) setMsg(apiMessage(dict.api, r.code));
  };

  const remove = async (id: string) => {
    if (!window.confirm(dict.owner.deleteMemoryConfirm)) return;
    const r = await api("DELETE", `/api/owner/memories/${id}`, { slug });
    if (r.ok) setMemories((m) => m.filter((x) => x.id !== id));
    else setMsg(apiMessage(dict.api, r.code));
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-center font-display text-4xl text-cream">{dict.owner.openedTitle}</h1>
      {memories.length === 0 ? (
        <Card className="text-center text-muted">{dict.owner.empty}</Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {memories.map((m) => (
            <li key={m.id}>
              <article className="rounded-[var(--radius-card)] border border-line bg-cream p-5 text-night shadow-[0_12px_40px_-18px_rgb(0_0_0/0.6)]">
                <header className="flex items-baseline justify-between gap-3">
                  <h2 className="font-display text-lg">
                    {format(dict.owner.from, { name: m.senderName ?? dict.common.anonymous })}
                  </h2>
                  <time className="shrink-0 text-xs text-night/60" dateTime={m.createdAt}>
                    {df.format(new Date(m.createdAt))}
                  </time>
                </header>
                {/* Düz metin: HTML/Markdown çalıştırılmaz */}
                {m.message ? <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed">{m.message}</p> : null}
                {m.songUrl ? (
                  <a
                    href={m.songUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-night px-4 font-semibold text-cream"
                  >
                    <VinylIcon className="h-6 w-6" />
                    {dict.owner.openSong}
                    <ExternalLink className="h-4 w-4" aria-hidden />
                  </a>
                ) : null}
                <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-night/70">
                  <span>{m.publicConsent ? dict.owner.consentGiven : ""}</span>
                  <button
                    type="button"
                    onClick={() => remove(m.id)}
                    className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 font-semibold text-warm hover:bg-warm/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                    {dict.owner.deleteMemory}
                  </button>
                </footer>
              </article>
            </li>
          ))}
        </ul>
      )}
      {cursor ? (
        <button type="button" onClick={loadMore} className={btnQuiet}>
          {dict.owner.loadMore}
        </button>
      ) : null}
      <p role="status" className={msg ? "text-sm text-error" : "sr-only"}>
        {msg ?? ""}
      </p>
      <OwnerControls slug={slug} accepting={false} allowToggle={false} />
    </div>
  );
}
