"use client";

import Link from "next/link";
import { SealSnow } from "@/components/brand/SealSnow";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldAlert, Lock, ExternalLink, Trash2, Flag, Download, Globe, EyeOff, BookOpen } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n";
import { possessive } from "@/lib/i18n/possessive";
import { intlLocale } from "@/lib/i18n/config";
import { useDraft } from "@/lib/use-draft";
import { api, apiMessage, newIdemKey } from "@/lib/api-client";
import { apiHuman } from "@/lib/human";
import { validateMemory, type MemoryField } from "@/lib/validation/memory";
import {
  AudioField,
  AudioPlayer,
  NO_MEDIA,
  PhotoField,
  PolaroidPhoto,
  mediaPayload,
  mediaUrl,
  uploadMedia,
  type MediaDraft,
} from "./MediaFields";
import { Card } from "@/components/ui/PageShell";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { CopyField } from "@/components/share/CopyField";
import { ShareButtons } from "@/components/share/ShareButtons";
import { Countdown } from "@/components/landing/Countdown";
import { CassetteIcon, EnvelopeIcon, PolaroidIcon, VinylIcon } from "@/components/icons/MemoryIcons";
import { EnvelopeOpening, VinylOpening, useReveal } from "./Reveal";
import { OpeningCeremony, ReplayOpeningButton, useOpeningCeremony } from "./Opening";
import { xIntentUrl } from "@/components/share/ShareButtons";
import { OwnerEmailCard, type OwnerEmailState } from "@/components/email/EmailViews";
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { LegalText } from "@/components/legal/LegalText";
import { SafeForm } from "@/components/ui/SafeForm";
import { track } from "@/lib/track";

export const btnPrimary =
  "inline-flex min-h-14 items-center justify-center rounded-2xl bg-accent px-6 text-lg font-semibold text-night transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-70";
export const btnQuiet =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-raised px-4 font-semibold text-cream hover:bg-line disabled:opacity-60";
export const btnDanger =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-error/60 px-4 font-semibold text-error hover:bg-error/10 disabled:opacity-60";

/* ------------------------------------------------------------------ */
/* Kutu oluşturuldu                                                    */
/* ------------------------------------------------------------------ */
export function CreatedView({
  slug,
  publicUrl,
  secretUrl,
}: {
  slug: string;
  publicUrl: string;
  secretUrl: string;
}) {
  const { dict } = useI18n();
  const t = dict.created;
  const [saved, setSaved] = useState(false);
  const [nudge, setNudge] = useState(false);
  const secretRef = useRef<HTMLElement>(null);
  const checkRef = useRef<HTMLInputElement>(null);
  const toSecret = () =>
    secretRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  return (
    <div className="flex flex-col gap-5">
      <SealSnow size={132} className="mx-auto mt-6 mb-1" />
      <h2 className="font-display text-4xl text-cream">{t.title}</h2>

      {/* İki bağlantı olduğu, telefonda kaydırmadan görülsün. */}
      <div className="flex flex-col gap-2.5 rounded-2xl border-2 border-error/70 bg-error/10 p-4">
        <p className="flex items-center gap-2 font-display text-lg text-cream">
          <ShieldAlert className="h-5 w-5 shrink-0 text-error" aria-hidden />
          {t.twoLinksTitle}
        </p>
        <p className="flex gap-2.5 text-sm text-cream">
          <LinkNumber n={1} />
          {t.twoLinksPublic}
        </p>
        <p className="flex gap-2.5 text-sm font-semibold text-cream">
          <LinkNumber n={2} secret />
          {t.twoLinksSecret}
        </p>
        <button
          type="button"
          onClick={toSecret}
          className="self-start text-sm font-semibold text-accent underline underline-offset-4"
        >
          {t.jumpToSecret} ↓
        </button>
      </div>

      <Card className="flex flex-col gap-3">
        <h3 className="flex items-center gap-2.5 font-display text-xl text-cream">
          <LinkNumber n={1} />
          {t.publicLinkTitle}
        </h3>
        <p className="text-sm text-muted">{t.publicLinkBody}</p>
        <CopyField
          id="public-link"
          label={t.publicLinkTitle}
          value={publicUrl}
          onCopied={() => track({ event: "share_clicked", channel: "copy" })}
        />
        <ShareButtons
          slug={slug}
          publicUrl={publicUrl}
          text={dict.share.ownerText}
        />
        <p className="text-xs text-muted">{t.publicLinkRecover}</p>
      </Card>

      <section
        ref={secretRef}
        aria-labelledby="secret-title"
        className="flex flex-col gap-3 rounded-3xl border-2 border-error bg-error/10 p-5 shadow-[0_0_0_4px_rgb(0_0_0/0.15)] sm:p-6"
      >
        <h3
          id="secret-title"
          className="flex items-center gap-2.5 font-display text-xl text-cream"
        >
          <LinkNumber n={2} secret />
          <KeyRound className="h-5 w-5 text-accent" aria-hidden />
          {t.secretTitle}
        </h3>
        <p className="flex gap-2 rounded-xl bg-error/15 p-3 text-sm text-cream">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-error"
            aria-hidden
          />
          {t.secretWarning}
        </p>
        {/* onCopied burada yalnız onay kutusunu işaretler; gizli bağlantı için ölçüm yapılmaz. */}
        <CopyField
          id="secret-link"
          label={t.secretTitle}
          value={secretUrl}
          tone="secret"
          onCopied={() => setSaved(true)}
        />
        <p className="text-sm text-cream">{t.secretSaveHint}</p>
        <p className="text-xs text-muted">{t.secretNeverShare}</p>
        <label className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-night/40 p-3 text-sm font-semibold text-cream">
          <input
            ref={checkRef}
            type="checkbox"
            checked={saved}
            onChange={(e) => {
              setSaved(e.target.checked);
              if (e.target.checked) setNudge(false);
            }}
            className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
          />
          {t.savedCheck}
        </label>
      </section>

      {nudge && !saved ? (
        <p
          role="alert"
          className="rounded-xl bg-error/15 p-3 text-center text-sm font-semibold text-cream"
        >
          {t.savedNeeded}
        </p>
      ) : null}
      <Link
        href={`/box/${slug}`}
        className={`${btnPrimary} ${saved ? "" : "opacity-60"}`}
        aria-disabled={!saved}
        onClick={(e) => {
          if (saved) return;
          e.preventDefault();
          setNudge(true);
          toSecret();
          checkRef.current?.focus({ preventScroll: true });
        }}
      >
        {t.goToBox}
      </Link>
    </div>
  );
}

function LinkNumber({ n, secret = false }: { n: number; secret?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-sans text-xs font-bold ${secret ? "bg-error text-cream" : "bg-accent text-night"}`}
    >
      {n}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Hatıra alanları (gönderim ve düzenleme ortak)                       */
/* ------------------------------------------------------------------ */
export type MemoryForm = {
  senderName: string;
  message: string;
  songUrl: string;
  songTitle: string;
  artistName: string;
  songNote: string;
  publicConsent: boolean;
};
export const EMPTY_FORM: MemoryForm = {
  senderName: "",
  message: "",
  songUrl: "",
  songTitle: "",
  artistName: "",
  songNote: "",
  publicConsent: false as boolean,
};
export type FieldErrors = Partial<Record<MemoryField, string>>;
export type MediaState = { audio: MediaDraft; photo: MediaDraft };

export function MemoryFields({
  slug,
  form,
  setForm,
  media,
  setMedia,
  errors,
  clearError,
}: {
  slug: string;
  form: MemoryForm;
  setForm: (fn: (f: MemoryForm) => MemoryForm) => void;
  media: MediaState;
  setMedia: (fn: (m: MediaState) => MediaState) => void;
  errors: FieldErrors;
  clearError: (k: keyof FieldErrors) => void;
}) {
  const { dict } = useI18n();
  const fe = dict.publicBox.fieldErrors as Record<string, string>;
  const err = (k: keyof FieldErrors) => (errors[k] ? (fe[errors[k]!] ?? dict.api.invalid_input) : null);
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
        error={err("message")}
        onChange={(e) => {
          setForm((f) => ({ ...f, message: e.target.value }));
          clearError("message");
        }}
      />

      <fieldset className="flex flex-col gap-4 rounded-2xl border border-line p-4">
        <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-cream">
          <VinylIcon className="h-6 w-6" /> {dict.types.song.title}
        </legend>
        <TextField
          id="songUrl"
          type="url"
          inputMode="url"
          label={dict.song.linkLabel}
          hint={dict.publicBox.songHint}
          placeholder="https://open.spotify.com/track/…"
          value={form.songUrl}
          error={err("songUrl")}
          onChange={(e) => {
            setForm((f) => ({ ...f, songUrl: e.target.value }));
            clearError("songUrl");
            clearError("message");
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="songTitle"
            label={<>{dict.song.titleLabel} <span className="font-normal text-muted">{dict.song.optional}</span></>}
            maxLength={140}
            value={form.songTitle}
            error={err("songTitle")}
            onChange={(e) => {
              setForm((f) => ({ ...f, songTitle: e.target.value }));
              clearError("songTitle");
            }}
          />
          <TextField
            id="artistName"
            label={<>{dict.song.artistLabel} <span className="font-normal text-muted">{dict.song.optional}</span></>}
            maxLength={140}
            value={form.artistName}
            error={err("artistName")}
            onChange={(e) => {
              setForm((f) => ({ ...f, artistName: e.target.value }));
              clearError("artistName");
            }}
          />
        </div>
        <TextAreaField
          id="songNote"
          label={<>{dict.song.noteLabel} <span className="font-normal text-muted">{dict.song.optional}</span></>}
          maxLength={560}
          rows={3}
          counter={{ current: [...form.songNote].length, max: 500 }}
          value={form.songNote}
          error={err("songNote")}
          onChange={(e) => {
            setForm((f) => ({ ...f, songNote: e.target.value }));
            clearError("songNote");
          }}
        />
        <p className="text-xs text-muted">{dict.song.linkOnly}</p>
      </fieldset>

      <AudioField
        slug={slug}
        value={media.audio}
        error={err("audio")}
        onChange={(d) => {
          setMedia((m) => ({ ...m, audio: d }));
          clearError("audio");
          clearError("message");
        }}
      />
      <PhotoField
        slug={slug}
        value={media.photo}
        error={err("photo")}
        onChange={(d) => {
          setMedia((m) => ({ ...m, photo: d }));
          clearError("photo");
          clearError("message");
        }}
      />

      <TextField
        id="senderName"
        autoComplete="nickname"
        label={dict.publicBox.senderLabel}
        hint={dict.publicBox.senderHint}
        maxLength={60}
        value={form.senderName}
        error={err("senderName")}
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

const FOCUS_ORDER: (keyof FieldErrors)[] = ["message", "songUrl", "songTitle", "artistName", "songNote", "audio", "photo", "senderName"];

export function focusFirstError(errors: FieldErrors) {
  const first = FOCUS_ORDER.find((k) => errors[k]);
  if (!first) return;
  const el = document.getElementById(first) ?? document.querySelector<HTMLElement>(`[data-field="${first}"] button, [data-field="${first}"] input`);
  el?.focus();
}

/**
 * Gönderim öncesi istemci kontrolü (sunucu yine son sözü söyler): metin alanları +
 * dört türden en az biri. Medya mevcut/yeni ise içerik sayılır.
 */
export function checkMemory(form: MemoryForm, media: MediaState): FieldErrors | null {
  const v = validateMemory(form);
  if (!v.ok) return v.errors;
  const any = v.data.message || v.data.songUrl || media.audio.state !== "none" || media.photo.state !== "none";
  return any ? null : { message: "atLeastOne" };
}

/**
 * Yeni medyayı yükler (bir kez; ağ tekrarında aynı referans kullanılır) ve gönderim
 * gövdesine eklenecek medya değerlerini döner.
 */
export async function uploadPendingMedia(
  slug: string,
  media: MediaState,
  setMedia: (fn: (m: MediaState) => MediaState) => void,
): Promise<{ ok: true; audio: ReturnType<typeof mediaPayload>; photo: ReturnType<typeof mediaPayload> } | { ok: false; code: string; fields?: FieldErrors }> {
  const next = { ...media };
  for (const kind of ["audio", "photo"] as const) {
    const d = next[kind];
    if (d.state === "new" && !d.ref) {
      const r = await uploadMedia(slug, kind, d.blob);
      if (!r.ok) return { ok: false, code: r.code, fields: r.fields as FieldErrors | undefined };
      next[kind] = { ...d, ref: r.data };
      setMedia((m) => ({ ...m, [kind]: next[kind] }));
    }
  }
  return { ok: true, audio: mediaPayload(next.audio), photo: mediaPayload(next.photo) };
}

/** Sunucu bir medyayı reddederse o dosyanın yükleme referansını unut (yeniden yüklenmeli). */
export function dropRejectedRefs(fields: FieldErrors | undefined, setMedia: (fn: (m: MediaState) => MediaState) => void) {
  if (!fields) return;
  setMedia((m) => {
    const out = { ...m };
    for (const kind of ["audio", "photo"] as const) {
      const d = out[kind];
      if (fields[kind] && d.state === "new") out[kind] = { state: "new", blob: d.blob, url: d.url };
    }
    return out;
  });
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
  const [form, setForm, clearDraft] = useDraft<MemoryForm>(`sk:memory:${slug}`, EMPTY_FORM);
  const [media, setMedia] = useState<MediaState>({ audio: NO_MEDIA, photo: NO_MEDIA });
  const [phase, setPhase] = useState<"idle" | "uploading" | "sending">("idle");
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
    const invalid = checkMemory(form, media);
    if (invalid) {
      setErrors(invalid);
      focusFirstError(invalid);
      return;
    }
    setBusy(true);
    setPhase("uploading");
    const up = await uploadPendingMedia(slug, media, setMedia);
    if (!up.ok) {
      setBusy(false);
      setPhase("idle");
      if (up.fields) {
        setErrors(up.fields);
        focusFirstError(up.fields);
      } else setFailure(apiMessage(dict.api, up.code));
      return;
    }
    setPhase("sending");
    idemKey.current ??= newIdemKey();
    const r = await apiHuman<{ editToken: string; editsRemaining: number }>(
      "POST",
      `/api/boxes/${slug}/memories`,
      { ...form, audio: up.audio, photo: up.photo },
      idemKey.current,
    );
    setBusy(false);
    setPhase("idle");
    if (r.ok) {
      clearDraft();
      idemKey.current = null;
      setDone(r.data);
      window.scrollTo({ top: 0 });
      return;
    }
    if (r.code === "invalid_input" && r.fields) {
      // İçerik değişecek; aynı idempotency anahtarı yeniden kullanılamaz.
      idemKey.current = null;
      dropRejectedRefs(r.fields as FieldErrors, setMedia);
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
        <SealSnow size={104} className="mx-auto mt-6 mb-5" />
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
        <SafeForm noValidate onSubmit={onSubmit} aria-busy={busy}>
          <Card className="flex flex-col gap-5">
            <MemoryFields
              slug={slug}
              form={form}
              setForm={setForm}
              media={media}
              setMedia={setMedia}
              errors={errors}
              clearError={(k) => errors[k] && setErrors((er) => ({ ...er, [k]: undefined }))}
            />
            <p className="flex gap-2 text-sm text-muted">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              {dict.publicBox.privacyNote}
            </p>
            <LegalText text={dict.publicBox.legal} className="text-xs leading-relaxed text-muted" />
            <button type="submit" disabled={busy} className={btnPrimary}>
              {phase === "uploading" ? dict.publicBox.uploading : busy ? dict.publicBox.submitting : dict.publicBox.submit}
            </button>
            <p role="alert" className={failure ? "text-sm text-error" : "sr-only"}>
              {failure ?? ""}
            </p>
          </Card>
        </SafeForm>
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
      <SealSnow size={120} className="mx-auto mt-6 mb-1" />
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
      <Link href="/create" onClick={() => track({ event: "create_from_success" })} className={btnPrimary}>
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

const POLL_MS = 45_000;
const POLL_MAX_MS = 5 * 60_000;

/**
 * Bekleme ekranında yalnız sunucunun onayladığı adetleri düşük maliyetle yoklar
 * (sekme görünürken 45 sn; hata olursa 5 dk'ya kadar geri çekilir). Adet artınca
 * yeni nesneler kutuya düşer. İçerik veya gönderen bilgisi istenmez.
 */
function useLiveCounts(slug: string, initial: TypeCounts, onOpened: () => void) {
  const [counts, setCounts] = useState(initial);
  const [fresh, setFresh] = useState({ from: 0, to: 0 });
  const total = useRef(initial.total);
  const opened = useRef(onOpened);
  useEffect(() => {
    opened.current = onOpened;
  });

  useEffect(() => {
    let delay = POLL_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") timer = setTimeout(tick, delay);
    };
    const tick = async () => {
      const r = await api<{ state: string; counts: TypeCounts }>("GET", `/api/owner/box?slug=${encodeURIComponent(slug)}`);
      if (stopped) return;
      if (!r.ok) {
        delay = Math.min(delay * 2, POLL_MAX_MS);
        return schedule();
      }
      delay = POLL_MS;
      if (r.data.state === "open") {
        stopped = true;
        return opened.current();
      }
      const next = r.data.counts;
      if (next.total > total.current) setFresh({ from: Math.min(total.current, MAX_VISIBLE_OBJECTS), to: Math.min(next.total, MAX_VISIBLE_OBJECTS) });
      total.current = next.total;
      setCounts(next);
      schedule();
    };
    const onVisibility = () => schedule();
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [slug]);

  return { counts, fresh };
}

export function OwnerPendingView({
  slug,
  counts: initialCounts,
  publicUrl,
  unlockAt,
  timeZone,
  accepting,
  campaignOpen,
  email,
}: {
  slug: string;
  counts: TypeCounts;
  publicUrl: string;
  unlockAt: string;
  timeZone: string;
  accepting: boolean;
  campaignOpen: boolean;
  email?: OwnerEmailState;
}) {
  const { dict } = useI18n();
  const router = useRouter();
  const { counts, fresh } = useLiveCounts(slug, initialCounts, () => router.refresh());
  const visible = Math.min(counts.total, MAX_VISIBLE_OBJECTS);
  return (
    <div className="flex flex-col gap-5">
      <SealSnow size={104} className="mx-auto mt-6" />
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
            const isNew = i >= fresh.from && i < fresh.to;
            return (
              <Icon
                key={i}
                className={`h-10 w-10 ${i % 2 ? "rotate-6" : "-rotate-6"} ${isNew ? "sk-drop" : ""}`}
                style={isNew ? { animationDelay: `${(i - fresh.from) * 120}ms` } : undefined}
              />
            );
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
        <CopyField
          id="owner-public-link"
          label={dict.owner.shareAgain}
          value={publicUrl}
          onCopied={() => track({ event: "share_clicked", channel: "copy" })}
        />
        <ShareButtons slug={slug} publicUrl={publicUrl} text={dict.share.ownerText} />
      </Card>
      {email !== undefined ? <OwnerEmailCard slug={slug} initial={email} /> : null}
      <OwnerControls slug={slug} accepting={accepting} allowToggle={campaignOpen} />
    </div>
  );
}

export type OwnerMemory = {
  id: string;
  senderName: string | null;
  message: string | null;
  songUrl: string | null;
  songTitle: string | null;
  artistName: string | null;
  songNote: string | null;
  audio: { id: string; durationMs: number } | null;
  photo: { id: string; width: number; height: number } | null;
  publicConsent: boolean;
  createdAt: string;
};

type MemoryKind = "message" | "song" | "audio" | "photo";
const KINDS: MemoryKind[] = ["message", "song", "audio", "photo"];
const hasKind = (m: CardMemory, k: MemoryKind) =>
  k === "message" ? !!m.message : k === "song" ? !!m.songUrl : k === "audio" ? !!m.audio : !!m.photo;

export type Sharing = { visibility: "private" | "public"; consentCount: number };

export function OwnerOpenedView({
  slug,
  memories: initial,
  nextCursor: initialCursor,
  total,
  email,
  sharing,
  publicUrl,
  siteUrl,
  deleteAt,
}: {
  slug: string;
  memories: OwnerMemory[];
  nextCursor: string | null;
  total: number;
  email?: OwnerEmailState;
  sharing: Sharing;
  publicUrl: string;
  siteUrl: string;
  /** Saklama sonu: kutunun kalıcı olarak silineceği an (UTC ISO). */
  deleteAt: string;
}) {
  const { dict, locale } = useI18n();
  const [memories, setMemories] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const [msg, setMsg] = useState<string | null>(null);
  const [kind, setKind] = useState<MemoryKind | null>(null);
  const ceremony = useOpeningCeremony(slug);
  const shown = kind ? memories.filter((m) => hasKind(m, kind)) : memories;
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
    <>
      {ceremony.playing ? <OpeningCeremony onDone={ceremony.finish} /> : null}
      {/* Sahne kararı verilene ve sahne bitene kadar hatıralar çizilmez; sonra yumuşakça belirir. */}
      <div
        className={`flex flex-col gap-5 ${ceremony.phase === "done" ? "sk-reveal" : "invisible"}`}
        aria-hidden={ceremony.phase === "done" ? undefined : true}
      >
      <h1 className="text-center font-display text-4xl text-cream">{dict.owner.openedTitle}</h1>
      {memories.length > 0 ? <ReplayOpeningButton onClick={ceremony.replay} /> : null}
      {memories.length > 0 ? (
        <div role="group" aria-label={dict.openedExtras.filterLabel} className="flex flex-wrap justify-center gap-2">
          {[null, ...KINDS].map((k) => (
            <button
              key={k ?? "all"}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${
                kind === k ? "border-accent bg-accent text-night" : "border-line bg-surface text-cream hover:border-accent"
              }`}
            >
              {k ? dict.types[k].title : dict.openedExtras.filterAll}
            </button>
          ))}
        </div>
      ) : null}
      {kind && cursor ? <p className="text-center text-xs text-muted">{dict.openedExtras.filterPartial}</p> : null}
      {memories.length === 0 ? (
        <Card className="text-center text-muted">{dict.owner.empty}</Card>
      ) : shown.length === 0 ? (
        <Card className="text-center text-muted">{dict.openedExtras.filterEmpty}</Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map((m) => (
            <li key={m.id}>
              <OpenedMemoryCard slug={slug} m={m} when={df.format(new Date(m.createdAt))} onDelete={() => remove(m.id)} />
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
      {total > 0 ? <StatShareCard count={total} siteUrl={siteUrl} /> : null}
      <PublicShareCard slug={slug} initial={sharing} publicUrl={`${publicUrl}/memories`} />
      {total > 0 ? <ExportCard slug={slug} deleteAt={deleteAt} /> : null}
      {email !== undefined ? <OwnerEmailCard slug={slug} initial={email} /> : null}
      <OwnerControls slug={slug} accepting={false} allowToggle={false} />
      </div>
    </>
  );
}

/** Açılmış hatıra kartı. `onDelete` yoksa salt okunur (herkese açık sayfa): silme/şikâyet/izin bilgisi yok. */
type CardMemory = Omit<OwnerMemory, "id" | "publicConsent"> & { id?: string; publicConsent?: boolean; ref?: string };

function OpenedMemoryCard({ slug, m, when, onDelete }: { slug: string; m: CardMemory; when: string; onDelete?: () => void }) {
  const { dict } = useI18n();
  const { ref, phase } = useReveal<HTMLElement>();
  const [reporting, setReporting] = useState(false);
  return (
    <article
      ref={ref}
      data-reveal={phase}
      className="sk-card rounded-[var(--radius-card)] border border-line bg-surface p-5 text-cream/90 shadow-[0_12px_40px_-18px_rgb(0_0_0/0.6)]"
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg text-cream">{format(dict.owner.from, { name: m.senderName ?? dict.common.anonymous })}</h2>
        <time className="shrink-0 text-xs text-muted" dateTime={m.createdAt}>
          {when}
        </time>
      </header>
      {/* Düz metin: HTML/Markdown çalıştırılmaz */}
      {m.message ? (
        <div className="mt-3 flex flex-col gap-2">
          <EnvelopeOpening className="h-14 w-14" />
          <p className="sk-rise whitespace-pre-wrap break-words leading-relaxed">{m.message}</p>
        </div>
      ) : null}
      {m.songUrl ? (
        <div className="mt-4 flex flex-col gap-2 rounded-xl bg-night/50 p-3">
          <div className="flex items-center gap-3">
            <VinylOpening className="h-14 w-16 shrink-0" />
            {m.songTitle || m.artistName ? (
              <p className="min-w-0 font-semibold break-words">
                {m.songTitle}
                {m.songTitle && m.artistName ? " — " : ""}
                <span className="font-normal text-muted">{m.artistName}</span>
              </p>
            ) : null}
          </div>
          <a
            href={m.songUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl bg-accent px-4 font-semibold text-night"
          >
            {dict.owner.openSong}
            <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
          {m.songNote ? (
            <p className="whitespace-pre-wrap break-words text-sm">
              <span className="font-semibold">{dict.owner.songNote}: </span>
              {m.songNote}
            </p>
          ) : null}
        </div>
      ) : null}
      {m.audio ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-night/50 p-3 text-cream">
          <CassetteIcon className="sk-settle h-10 w-10 shrink-0" />
          <AudioPlayer src={mediaUrl(slug, m.audio.id)} durationMs={m.audio.durationMs} />
        </div>
      ) : null}
      {m.photo ? (
        <div className="sk-develop mt-4 flex">
          <PolaroidPhoto src={mediaUrl(slug, m.photo.id)} width={m.photo.width} height={m.photo.height} />
        </div>
      ) : null}
      {onDelete && m.id ? (
      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{m.publicConsent ? dict.owner.consentGiven : ""}</span>
        <div className="flex flex-wrap items-center gap-1">
          {!reporting ? (
            <button
              type="button"
              onClick={() => setReporting(true)}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 font-semibold text-muted hover:bg-night/50 hover:text-cream"
            >
              <Flag className="h-4 w-4" aria-hidden />
              {dict.owner.report.open}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 font-semibold text-error hover:bg-error/10"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            {dict.owner.deleteMemory}
          </button>
        </div>
      </footer>
      ) : null}
      {!onDelete && m.ref && !reporting ? (
        <footer className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setReporting(true)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-muted hover:bg-night/50 hover:text-cream"
          >
            <Flag className="h-4 w-4" aria-hidden />
            {dict.owner.report.open}
          </button>
        </footer>
      ) : null}
      {reporting && (m.id || m.ref) ? (
        <ReportForm slug={slug} target={m.id ? { memoryId: m.id } : { ref: m.ref! }} onClose={() => setReporting(false)} />
      ) : null}
    </article>
  );
}

type ReportTarget = { memoryId: string } | { ref: string };

function ReportForm({ slug, target, onClose }: { slug: string; target: ReportTarget; onClose: () => void }) {
  const { dict } = useI18n();
  const t = dict.owner.report;
  const isPublic = "ref" in target;
  const memoryId = "ref" in target ? target.ref : target.memoryId;
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const id = `report-${memoryId}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    const payload = { slug, ...target, reason, details: details.trim() || null };
    const r = isPublic
      ? await apiHuman<{ created: boolean }>("POST", "/api/reports", payload)
      : await api<{ created: boolean }>("POST", "/api/reports", payload);
    setBusy(false);
    if (r.ok) setResult({ ok: true, text: isPublic ? dict.publicMemories.reportDone : r.data.created ? t.done : t.already });
    else setResult({ ok: false, text: apiMessage(dict.api, r.code) });
  };

  if (result?.ok) {
    return (
      <p role="status" className="mt-3 rounded-xl bg-night/50 p-3 text-sm text-cream">
        {result.text}
      </p>
    );
  }

  return (
    <SafeForm onSubmit={submit} aria-labelledby={`${id}-title`} className="mt-3 flex flex-col gap-3 rounded-xl border border-line bg-night/50 p-4">
      <h3 id={`${id}-title`} className="font-semibold text-cream">
        {t.title}
      </h3>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold text-cream">{t.reasonLabel}</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r} className="flex min-h-10 items-center gap-3 text-sm text-cream">
            <input
              type="radio"
              name={`${id}-reason`}
              value={r}
              checked={reason === r}
              onChange={() => setReason(r)}
              className="h-4 w-4 accent-[var(--sk-accent)]"
            />
            {t.reasons[r]}
          </label>
        ))}
      </fieldset>
      <TextAreaField
        id={`${id}-details`}
        label={t.detailsLabel}
        value={details}
        maxLength={REPORT_DETAILS_MAX}
        counter={{ current: details.length, max: REPORT_DETAILS_MAX }}
        onChange={(e) => setDetails(e.target.value)}
        hint={t.privacy}
        rows={3}
      />
      {result && !result.ok ? (
        <p role="alert" className="text-sm text-error">
          {result.text}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!reason || busy} className={btnDanger}>
          {busy ? t.sending : t.submit}
        </button>
        <button type="button" onClick={onClose} className={btnQuiet}>
          {t.cancel}
        </button>
      </div>
    </SafeForm>
  );
}

function StatShareCard({ count, siteUrl }: { count: number; siteUrl: string }) {
  const { dict } = useI18n();
  const t = dict.openedExtras;
  // Yalnız sayı ve ana sayfa bağlantısı paylaşılır; kutu bağlantısı veya içerik asla.
  const href = xIntentUrl(format(t.statText, { count: String(count) }), siteUrl);
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-xl text-cream">{t.statTitle}</h2>
      <p className="text-sm text-muted">{t.statNote}</p>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => track({ event: "share_clicked", channel: "stat" })} className={btnQuiet}>
        {dict.created.shareX}
      </a>
    </Card>
  );
}

function PublicShareCard({ slug, initial, publicUrl }: { slug: string; initial: Sharing; publicUrl: string }) {
  const { dict } = useI18n();
  const t = dict.publicShare;
  const [sharing, setSharing] = useState(initial);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const change = async (visibility: "public" | "private") => {
    setBusy(true);
    const r = await api<{ sharing: Sharing }>("PATCH", "/api/owner/box", { slug, visibility, confirm: visibility === "public" ? agree : undefined });
    setBusy(false);
    if (r.ok) {
      setSharing(r.data.sharing);
      setAgree(false);
      setMsg({ ok: true, text: visibility === "public" ? t.opened : t.hidden });
    } else setMsg({ ok: false, text: apiMessage(dict.api, r.code) });
  };

  const isPublic = sharing.visibility === "public";
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 font-display text-xl text-cream">
        <Globe className="h-5 w-5 text-accent" aria-hidden />
        {t.title}
      </h2>
      <p className="text-sm text-muted">{isPublic ? t.isPublic : t.body}</p>
      {isPublic ? (
        <>
          <CopyField id="public-memories-url" label={t.view} value={publicUrl} />
          <a href={publicUrl} target="_blank" rel="noopener noreferrer" className={btnQuiet}>
            {t.view}
          </a>
          <button type="button" disabled={busy} onClick={() => change("private")} className={btnQuiet}>
            <EyeOff className="h-4 w-4" aria-hidden />
            {t.hide}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-cream">
            {sharing.consentCount > 0 ? format(t.consentCount, { count: String(sharing.consentCount) }) : t.none}
          </p>
          <label className="flex items-start gap-3 text-sm text-cream">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--sk-accent)]"
            />
            {t.confirm}
          </label>
          <button type="button" disabled={busy || !agree} onClick={() => change("public")} className={btnPrimary}>
            {t.open}
          </button>
          <p className="text-xs text-muted">{t.isPrivate}</p>
        </>
      )}
      <p role="status" className={msg ? `text-sm ${msg.ok ? "text-cream" : "text-error"}` : "sr-only"}>
        {msg?.text ?? ""}
      </p>
    </Card>
  );
}

function ExportCard({ slug, deleteAt }: { slug: string; deleteAt: string }) {
  const { dict, locale } = useI18n();
  const t = dict.exportZip;
  const deleteDate = new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(
    new Date(Date.parse(deleteAt) - 1),
  );
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-xl text-cream">{t.title}</h2>
      <p className="text-sm text-muted">{t.body}</p>
      <p className="rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-cream">
        {format(t.retention, { date: deleteDate })}
      </p>
      {/* Düz bağlantılar: tarayıcı dosyayı kendisi indirir; çerez yalnız aynı site isteklerinde gider.
          Çoğu kişi telefondan girdiği için önce telefonda açılan PDF gelir; ZIP bilgisayar içindir. */}
      <div className="flex flex-col gap-1.5">
        <a href={`/api/owner/memory-book?slug=${encodeURIComponent(slug)}`} download className={`${btnPrimary} gap-2`}>
          <BookOpen className="h-5 w-5" aria-hidden />
          {t.bookButton}
        </a>
        <p className="px-1 text-sm text-muted">{t.bookHint}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <a href={`/api/owner/export?slug=${encodeURIComponent(slug)}`} download className={btnQuiet}>
          <Download className="h-4 w-4" aria-hidden />
          {t.zipButton}
        </a>
        <p className="px-1 text-sm text-muted">{t.zipHint}</p>
      </div>
      <p className="text-xs text-muted">{t.note}</p>
    </Card>
  );
}

export type PublicMemoryItem = Omit<CardMemory, "id" | "publicConsent"> & { ref: string };

/** Herkese açık hatıralar: salt okunur kartlar; kimlik, silme, şikâyet yok. */
export function PublicMemoriesView({
  slug,
  displayName,
  memories: initial,
  nextCursor: initialCursor,
}: {
  slug: string;
  displayName: string;
  memories: PublicMemoryItem[];
  nextCursor: string | null;
}) {
  const { dict, locale } = useI18n();
  const t = dict.publicMemories;
  const [memories, setMemories] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const df = new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeZone: "Europe/Istanbul" });

  const loadMore = async () => {
    if (!cursor) return;
    const r = await api<{ state: string; memories: PublicMemoryItem[]; nextCursor: string | null }>(
      "GET",
      `/api/public/memories?slug=${encodeURIComponent(slug)}&cursor=${encodeURIComponent(cursor)}`,
    );
    if (r.ok && r.data.state === "public") {
      setMemories((m) => [...m, ...r.data.memories]);
      setCursor(r.data.nextCursor);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="text-center">
        <h1 className="font-display text-3xl text-cream break-words">{format(t.title, { name: displayName })}</h1>
        <p className="mt-2 text-sm text-muted">{t.subtitle}</p>
      </header>
      {memories.length === 0 ? (
        <Card className="text-center text-muted">{t.empty}</Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {memories.map((m) => (
            <li key={m.ref}>
              <OpenedMemoryCard slug={slug} m={m} when={df.format(new Date(m.createdAt))} />
            </li>
          ))}
        </ul>
      )}
      {cursor ? (
        <button type="button" onClick={loadMore} className={btnQuiet}>
          {dict.owner.loadMore}
        </button>
      ) : null}
      <Link href="/" className={btnPrimary}>
        {t.cta}
      </Link>
    </div>
  );
}
