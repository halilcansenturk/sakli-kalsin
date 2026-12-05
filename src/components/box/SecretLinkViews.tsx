"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n";
import { api, apiMessage, newIdemKey } from "@/lib/api-client";
import { Card } from "@/components/ui/PageShell";
import {
  EMPTY_FORM,
  MemoryFields,
  checkMemory,
  dropRejectedRefs,
  focusFirstError,
  uploadPendingMedia,
  btnPrimary,
  btnQuiet,
  btnDanger,
  type FieldErrors,
  type MediaState,
  type MemoryForm,
} from "./Views";
import { SafeForm } from "@/components/ui/SafeForm";
import { NO_MEDIA } from "./MediaFields";

/**
 * URL fragment'ındaki (#) gizli tokenı okur, adres çubuğundan HEMEN siler ve döner.
 * Fragment HTTP isteğiyle sunucuya veya Referer'a gitmez; bu sayfada üçüncü taraf script yoktur.
 */
export function takeFragmentToken(): string | null {
  const raw = window.location.hash.slice(1);
  if (!raw) return null;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return /^[A-Za-z0-9_-]{20,128}$/.test(raw) ? raw : "";
}

/* ------------------------------------------------------------------ */
/* /access/[slug] — sahip gizli bağlantısı                              */
/* ------------------------------------------------------------------ */
export function AccessView({ slug }: { slug: string }) {
  const { dict } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = takeFragmentToken();
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tek seferlik URL okuması
      setError(token === null ? dict.access.missing : dict.access.invalid);
      return;
    }
    api("POST", "/api/owner/session", { slug, token }).then((r) => {
      if (r.ok) window.location.replace(`/box/${slug}`);
      else setError(r.code === "unauthorized" ? dict.access.invalid : apiMessage(dict.api, r.code));
    });
  }, [slug, dict]);

  return (
    <Card className="text-center">
      {error ? (
        <>
          <p role="alert" className="text-cream">
            {error}
          </p>
          <Link href="/" className={`${btnQuiet} mt-4`}>
            {dict.common.home}
          </Link>
        </>
      ) : (
        <p role="status" className="text-muted">
          {dict.access.title}
        </p>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* /edit/[slug] — göndericinin kendi hatırasını düzenlemesi            */
/* ------------------------------------------------------------------ */
type SenderView =
  | {
      state: "editable";
      senderName: string | null;
      message: string | null;
      songUrl: string | null;
      songTitle: string | null;
      artistName: string | null;
      songNote: string | null;
      audio: { id: string; durationMs: number } | null;
      photo: { id: string; width: number; height: number } | null;
      publicConsent: boolean;
      editsRemaining: number;
      version: number;
    }
  | { state: "closed"; editsRemaining: number; publicConsent: boolean }
  | { state: "deleted" };

export function EditMemoryView({ slug }: { slug: string }) {
  const { dict } = useI18n();
  const [view, setView] = useState<SenderView | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [form, setForm] = useState<MemoryForm>(EMPTY_FORM);
  const [media, setMedia] = useState<MediaState>({ audio: NO_MEDIA, photo: NO_MEDIA });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idemKey = useRef<string | null>(null);
  const started = useRef(false);

  const load = async () => {
    const r = await api<SenderView>("GET", `/api/sender/memory?slug=${encodeURIComponent(slug)}`);
    if (!r.ok) {
      setFatal(r.code === "unauthorized" ? dict.edit.missing : apiMessage(dict.api, r.code));
      return;
    }
    setView(r.data);
    if (r.data.state === "editable") {
      setForm({
        senderName: r.data.senderName ?? "",
        message: r.data.message ?? "",
        songUrl: r.data.songUrl ?? "",
        songTitle: r.data.songTitle ?? "",
        artistName: r.data.artistName ?? "",
        songNote: r.data.songNote ?? "",
        publicConsent: r.data.publicConsent,
      });
      setMedia({
        audio: r.data.audio ? { state: "existing", id: r.data.audio.id } : NO_MEDIA,
        photo: r.data.photo ? { state: "existing", id: r.data.photo.id } : NO_MEDIA,
      });
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = takeFragmentToken();
    (async () => {
      if (token) {
        const r = await api("POST", "/api/sender/session", { slug, token });
        if (!r.ok) {
          setFatal(r.code === "unauthorized" ? dict.edit.invalid : apiMessage(dict.api, r.code));
          return;
        }
      } else if (token === "") {
        setFatal(dict.edit.invalid);
        return;
      }
      await load();
    })();
    // load yalnızca ilk açılışta çalışır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || view?.state !== "editable") return;
    setMsg(null);
    const invalid = checkMemory(form, media);
    if (invalid) {
      setErrors(invalid);
      focusFirstError(invalid);
      return;
    }
    setBusy(true);
    const up = await uploadPendingMedia(slug, media, setMedia);
    if (!up.ok) {
      setBusy(false);
      if (up.fields) {
        setErrors(up.fields);
        focusFirstError(up.fields);
      } else setMsg(apiMessage(dict.api, up.code));
      return;
    }
    idemKey.current ??= newIdemKey();
    const r = await api<{ changed: boolean; editsRemaining: number; version: number }>(
      "PATCH",
      "/api/sender/memory",
      { slug, expectedVersion: view.version, memory: { ...form, audio: up.audio, photo: up.photo } },
      idemKey.current,
    );
    setBusy(false);
    idemKey.current = null;
    if (r.ok) {
      setMsg(r.data.changed ? format(dict.edit.saved, { count: r.data.editsRemaining }) : dict.edit.unchanged);
      // Sunucudaki güncel hâli (yeni medya kimlikleri dahil) yeniden oku.
      await load();
      return;
    }
    if (r.code === "invalid_input" && r.fields) {
      dropRejectedRefs(r.fields as FieldErrors, setMedia);
      setErrors(r.fields as FieldErrors);
      focusFirstError(r.fields as FieldErrors);
    } else {
      setMsg(apiMessage(dict.api, r.code));
      if (r.code === "campaign_closed" || r.code === "box_closed") await load();
    }
  };

  const removeMine = async () => {
    if (!window.confirm(dict.edit.deleteMineConfirm)) return;
    setBusy(true);
    const r = await api("DELETE", "/api/sender/memory", { slug });
    setBusy(false);
    if (r.ok) setView({ state: "deleted" });
    else setMsg(apiMessage(dict.api, r.code));
  };

  const withdraw = async () => {
    setBusy(true);
    const r = await api("PATCH", "/api/sender/memory", { slug, action: "withdraw_consent" });
    setBusy(false);
    if (r.ok) {
      setMsg(dict.edit.withdrawn);
      setForm((f) => ({ ...f, publicConsent: false }));
      if (view && view.state !== "deleted") setView({ ...view, publicConsent: false });
    } else setMsg(apiMessage(dict.api, r.code));
  };

  if (fatal) {
    return (
      <Card className="text-center">
        <p role="alert" className="text-cream">
          {fatal}
        </p>
      </Card>
    );
  }
  if (!view) {
    return (
      <Card className="text-center">
        <p role="status" className="text-muted">
          {dict.common.loading}
        </p>
      </Card>
    );
  }
  if (view.state === "deleted") {
    return (
      <Card className="flex flex-col gap-3 text-center">
        <p className="font-display text-xl text-cream">{dict.edit.deletedTitle}</p>
        <Link href="/create" className={btnPrimary}>
          {dict.submitted.cta}
        </Link>
      </Card>
    );
  }

  const status = (
    <p role="status" aria-live="polite" className={msg ? "rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-cream" : "sr-only"}>
      {msg ?? ""}
    </p>
  );

  const privacyActions = (
    <div className="flex flex-col gap-2 sm:flex-row">
      {view.publicConsent ? (
        <button type="button" disabled={busy} onClick={withdraw} className={btnQuiet}>
          {dict.edit.withdraw}
        </button>
      ) : null}
      <button type="button" disabled={busy} onClick={removeMine} className={btnDanger}>
        {dict.edit.deleteMine}
      </button>
    </div>
  );

  if (view.state === "closed") {
    return (
      <Card className="flex flex-col gap-4">
        <p className="font-display text-xl text-cream">{dict.edit.closedTitle}</p>
        <p className="text-muted">{dict.edit.closedBody}</p>
        {privacyActions}
        {status}
      </Card>
    );
  }

  const noneLeft = view.editsRemaining <= 0;
  return (
    <SafeForm noValidate onSubmit={save} aria-busy={busy}>
      <Card className="flex flex-col gap-5">
        <p className="font-semibold text-accent">{format(dict.edit.remaining, { count: view.editsRemaining })}</p>
        {noneLeft ? <p className="text-muted">{dict.edit.noEditsLeft}</p> : null}
        <fieldset disabled={noneLeft} className="flex flex-col gap-5 disabled:opacity-70">
          <MemoryFields
            slug={slug}
            form={form}
            setForm={setForm}
            media={media}
            setMedia={setMedia}
            errors={errors}
            clearError={(k) => errors[k] && setErrors((er) => ({ ...er, [k]: undefined }))}
          />
        </fieldset>
        {!noneLeft ? (
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? dict.edit.saving : dict.edit.save}
          </button>
        ) : null}
        {status}
        {privacyActions}
      </Card>
    </SafeForm>
  );
}
