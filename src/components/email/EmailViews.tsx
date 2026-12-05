"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, MailWarning } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { api, apiMessage } from "@/lib/api-client";
import { apiHuman } from "@/lib/human";
import { Card } from "@/components/ui/PageShell";
import { TextField } from "@/components/ui/Field";
import { btnDanger, btnPrimary, btnQuiet } from "@/components/box/Views";
import { takeFragmentToken } from "@/components/box/SecretLinkViews";
import { SafeForm } from "@/components/ui/SafeForm";

/**
 * E-posta ile ilgili sayfalar. Bağlantılardaki token URL fragment'ındadır (#) ve
 * HER ZAMAN kullanıcının açık düğme basışıyla POST edilir: e-posta tarayıcılarının ve
 * bağlantı önizleyicilerinin bağlantıyı kendiliğinden tüketmesini önler.
 */

function useFragmentToken() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    setToken(takeFragmentToken());
  }, []);
  return token; // undefined: okunuyor, null: yok, "": biçimsiz
}

type Msg = { ok: boolean; text: string } | null;

function Status({ msg }: { msg: Msg }) {
  if (!msg) return <p role="status" className="sr-only" />;
  return (
    <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-cream" : "text-error"}`}>
      {msg.text}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* /verify-email#token                                                  */
/* ------------------------------------------------------------------ */
export function VerifyEmailView() {
  const { dict } = useI18n();
  const t = dict.verifyEmail;
  const token = useFragmentToken();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Msg>(null);

  const confirm = async () => {
    if (!token) return;
    setBusy(true);
    const r = await api<{ status: "verified" | "already" }>("POST", "/api/email/verify", { token });
    setBusy(false);
    if (r.ok) setDone({ ok: true, text: r.data.status === "already" ? t.already : t.done });
    else setDone({ ok: false, text: r.code === "unauthorized" ? t.invalid : apiMessage(dict.api, r.code) });
  };

  return (
    <Card className="flex flex-col gap-4 text-center">
      <h1 className="font-display text-3xl text-cream">{t.title}</h1>
      {token === null || token === "" ? (
        <p role="alert" className="text-cream">
          {t.missing}
        </p>
      ) : done?.ok ? (
        <p role="status" className="flex items-center justify-center gap-2 text-cream">
          <CheckCircle2 className="h-5 w-5 text-accent" aria-hidden />
          {done.text}
        </p>
      ) : (
        <>
          <p className="text-muted">{t.body}</p>
          <button type="button" onClick={confirm} disabled={!token || busy} className={btnPrimary}>
            {busy ? t.working : t.button}
          </button>
          <Status msg={done} />
        </>
      )}
      <Link href="/" className="text-sm text-muted underline underline-offset-4">
        {dict.common.home}
      </Link>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* /recover                                                             */
/* ------------------------------------------------------------------ */
export function RecoverRequestView() {
  const { dict } = useI18n();
  const t = dict.recover;
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError(dict.emailSettings.emailInvalid);
      return;
    }
    setError(null);
    setBusy(true);
    const r = await apiHuman("POST", "/api/owner/recovery", { email: email.trim() });
    setBusy(false);
    if (r.ok) setMsg({ ok: true, text: t.sent });
    else if (r.fields?.email) setError(dict.emailSettings.emailInvalid);
    else setMsg({ ok: false, text: apiMessage(dict.api, r.code) });
  };

  return (
    <Card className="flex flex-col gap-4">
      <h1 className="font-display text-3xl text-cream">{t.title}</h1>
      <p className="text-muted">{t.body}</p>
      {msg?.ok ? (
        <p role="status" className="rounded-xl bg-night/50 p-4 text-cream">
          {msg.text}
        </p>
      ) : (
        <SafeForm onSubmit={submit} noValidate className="flex flex-col gap-3">
          <TextField
            id="recover-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            label={t.label}
            value={email}
            error={error}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? t.sending : t.submit}
          </button>
          <Status msg={msg} />
        </SafeForm>
      )}
      <p className="text-sm text-muted">{t.noEmailNote}</p>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* /recover/confirm#token                                               */
/* ------------------------------------------------------------------ */
export function RecoverConfirmView() {
  const { dict } = useI18n();
  const t = dict.recover;
  const token = useFragmentToken();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const confirm = async () => {
    if (!token) return;
    setBusy(true);
    const r = await api<{ slug: string }>("POST", "/api/owner/recovery/confirm", { token });
    if (r.ok) {
      window.location.replace(`/box/${r.data.slug}`);
      return;
    }
    setBusy(false);
    setMsg({ ok: false, text: r.code === "unauthorized" ? t.invalid : apiMessage(dict.api, r.code) });
  };

  return (
    <Card className="flex flex-col gap-4 text-center">
      <h1 className="font-display text-3xl text-cream">{t.confirmTitle}</h1>
      {token === null || token === "" ? (
        <p role="alert" className="text-cream">
          {t.invalid}
        </p>
      ) : (
        <>
          <p className="text-muted">{t.confirmBody}</p>
          <button type="button" onClick={confirm} disabled={!token || busy} className={btnPrimary}>
            {busy ? t.confirming : t.confirmButton}
          </button>
          <Status msg={msg} />
        </>
      )}
      {msg || token === null || token === "" ? (
        <Link href="/recover" className={btnQuiet}>
          {t.byEmail}
        </Link>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* /unsubscribe?b&v&s                                                   */
/* ------------------------------------------------------------------ */
export function UnsubscribeView({ query }: { query: string }) {
  const { dict } = useI18n();
  const t = dict.unsubscribe;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const confirm = async () => {
    setBusy(true);
    const r = await api("POST", `/api/email/unsubscribe?${query}`);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: t.done } : { ok: false, text: r.code === "unauthorized" ? t.invalid : apiMessage(dict.api, r.code) });
  };

  return (
    <Card className="flex flex-col gap-4 text-center">
      <h1 className="font-display text-3xl text-cream">{t.title}</h1>
      {msg?.ok ? (
        <p role="status" className="text-cream">
          {msg.text}
        </p>
      ) : (
        <>
          <p className="text-muted">{t.body}</p>
          <button type="button" onClick={confirm} disabled={busy} className={btnPrimary}>
            {t.button}
          </button>
          <Status msg={msg} />
        </>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Sahip panelinde e-posta ayarları                                     */
/* ------------------------------------------------------------------ */
export type OwnerEmailState = { email: string; verified: boolean; reminderOptIn: boolean } | null;

export function OwnerEmailCard({ slug, initial }: { slug: string; initial: OwnerEmailState }) {
  const { dict } = useI18n();
  const t = dict.emailSettings;
  const [state, setState] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const patch = async (body: Record<string, unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    const r = await api<{ email: OwnerEmailState }>("PATCH", "/api/owner/email", { slug, ...body });
    setBusy(false);
    if (r.ok) {
      setState(r.data.email);
      setMsg({ ok: true, text: okText });
      return true;
    }
    if (r.fields?.email === "emailInvalid") setFieldError(t.emailInvalid);
    else setMsg({ ok: false, text: apiMessage(dict.api, r.code) });
    return false;
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(draft.trim())) {
      setFieldError(t.emailInvalid);
      return;
    }
    setFieldError(null);
    if (await patch({ email: draft.trim() }, t.saved)) setEditing(false);
  };

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-xl text-cream">{t.title}</h2>
      {state && !editing ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="break-all font-semibold text-cream">{state.email}</span>
            {state.verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-pine/60 px-2 py-0.5 text-xs font-semibold text-cream">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                {t.verified}
              </span>
            ) : null}
          </div>
          {!state.verified ? (
            <p className="flex items-start gap-2 text-sm text-muted">
              <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              {t.unverified}
            </p>
          ) : null}
          <label className="flex min-h-11 items-center gap-3 text-sm text-cream">
            <input
              type="checkbox"
              checked={state.reminderOptIn}
              disabled={busy}
              onChange={(e) => patch({ reminderOptIn: e.target.checked }, t.updated)}
              className="h-5 w-5 accent-[var(--sk-accent)]"
            />
            {t.reminder}
          </label>
          {!state.verified && state.reminderOptIn ? <p className="text-xs text-muted">{t.reminderNeedsVerify}</p> : null}
          <div className="flex flex-wrap gap-2">
            {!state.verified ? (
              <button type="button" disabled={busy} onClick={() => patch({ resend: true }, t.resent)} className={btnQuiet}>
                {t.resend}
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setDraft(state.email);
                setEditing(true);
                setMsg(null);
              }}
              className={btnQuiet}
            >
              {t.change}
            </button>
            <button type="button" disabled={busy} onClick={() => patch({ email: null }, t.removed)} className={btnDanger}>
              {t.remove}
            </button>
          </div>
        </>
      ) : editing || !state ? (
        <>
          {!state && !editing ? <p className="text-sm text-muted">{t.none}</p> : null}
          {editing ? (
            <SafeForm onSubmit={save} noValidate className="flex flex-col gap-3">
              <TextField
                id={`owner-email-${slug}`}
                type="email"
                autoComplete="email"
                inputMode="email"
                label={t.label}
                hint={t.privacy}
                value={draft}
                error={fieldError}
                onChange={(e) => setDraft(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={busy} className={btnQuiet}>
                  {t.save}
                </button>
                <button type="button" onClick={() => setEditing(false)} className={btnQuiet}>
                  {t.cancel}
                </button>
              </div>
            </SafeForm>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft("");
                setEditing(true);
                setMsg(null);
              }}
              className={`${btnQuiet} self-start`}
            >
              {t.add}
            </button>
          )}
        </>
      ) : null}
      <Status msg={msg} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Sahip oturumu yokken: kurtarma yolları                               */
/* ------------------------------------------------------------------ */
export function LostAccessActions({ slug }: { slug: string }) {
  const { dict } = useI18n();
  const t = dict.recover;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const send = async () => {
    setBusy(true);
    const r = await apiHuman("POST", "/api/owner/recovery", { slug });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: t.sentShort } : { ok: false, text: apiMessage(dict.api, r.code) });
  };
  return (
    <div className="mt-5 flex flex-col items-center gap-3 border-t border-line pt-5">
      <p className="font-semibold text-cream">{t.lost}</p>
      {msg?.ok ? (
        <p role="status" className="text-sm text-cream">
          {msg.text}
        </p>
      ) : (
        <button type="button" disabled={busy} onClick={send} className={btnQuiet}>
          {t.sendToMyEmail}
        </button>
      )}
      <Link href="/recover" className="text-sm text-muted underline underline-offset-4">
        {t.byEmail}
      </Link>
      {msg && !msg.ok ? <Status msg={msg} /> : null}
    </div>
  );
}
