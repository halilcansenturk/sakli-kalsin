"use client";

import { useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/client";
import { validateCreateBox, type CreateBoxErrorCode } from "@/lib/validation/create-box";
import { useDraft } from "@/lib/use-draft";
import { apiMessage, newIdemKey } from "@/lib/api-client";
import { apiHuman } from "@/lib/human";
import { TextField } from "@/components/ui/Field";
import { CreatedView } from "@/components/box/Views";
import { SafeForm } from "@/components/ui/SafeForm";
import { LegalText } from "@/components/legal/LegalText";

type Errors = Partial<Record<"displayName" | "email", CreateBoxErrorCode>>;

/**
 * Kutu oluşturma formu. İstemci doğrulaması kullanıcıya hızlı geri bildirim içindir;
 * aynı şema sunucuda yeniden uygulanır. Ağ tekrarında çift kutu oluşmasın diye
 * her deneme bir Idempotency-Key taşır.
 */
export function CreateBoxForm() {
  const { dict, locale } = useI18n();
  const [draft, setDraft, clearDraft] = useDraft("sk:create", { displayName: "", email: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ slug: string; ownerToken: string } | null>(null);
  const idemKey = useRef<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setFailure(null);
    const result = validateCreateBox(draft);
    if (!result.ok) {
      setErrors(result.errors);
      (result.errors.displayName ? nameRef : emailRef).current?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    idemKey.current ??= newIdemKey();
    const r = await apiHuman<{ slug: string; ownerToken: string }>(
      "POST",
      "/api/boxes",
      { displayName: draft.displayName, email: draft.email, locale },
      idemKey.current,
    );
    setBusy(false);
    if (r.ok) {
      clearDraft();
      idemKey.current = null;
      setCreated(r.data);
      window.scrollTo({ top: 0 });
      return;
    }
    if (r.code === "invalid_input" && r.fields) setErrors(r.fields as Errors);
    else setFailure(apiMessage(dict.api, r.code));
  };

  if (created) {
    const origin = window.location.origin;
    return (
      <CreatedView
        slug={created.slug}
        publicUrl={`${origin}/h/${created.slug}`}
        secretUrl={`${origin}/access/${created.slug}#${created.ownerToken}`}
      />
    );
  }

  const nameLength = [...draft.displayName.trim()].length;

  return (
    <SafeForm noValidate onSubmit={onSubmit} className="flex flex-col gap-5" aria-busy={busy}>
      <TextField
        ref={nameRef}
        id="displayName"
        name="displayName"
        label={dict.create.nameLabel}
        hint={dict.create.nameHint}
        placeholder={dict.create.namePlaceholder}
        autoComplete="nickname"
        required
        maxLength={60}
        value={draft.displayName}
        counter={{ current: nameLength, max: 40 }}
        error={errors.displayName ? dict.create.errors[errors.displayName] : null}
        onChange={(e) => {
          setDraft((d) => ({ ...d, displayName: e.target.value }));
          if (errors.displayName) setErrors((er) => ({ ...er, displayName: undefined }));
        }}
      />
      <TextField
        ref={emailRef}
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        label={dict.create.emailLabel}
        hint={dict.create.emailHint}
        value={draft.email}
        error={errors.email ? dict.create.errors[errors.email] : null}
        onChange={(e) => {
          setDraft((d) => ({ ...d, email: e.target.value }));
          if (errors.email) setErrors((er) => ({ ...er, email: undefined }));
        }}
      />
      <div className="rounded-2xl border border-line bg-night/50 px-4 py-3">
        <p className="text-sm font-semibold text-cream">{dict.create.unlockLabel}</p>
        <p className="text-sm text-muted">{dict.create.unlockValue}</p>
      </div>
      <LegalText text={dict.create.legal} className="text-xs leading-relaxed text-muted" />
      <button
        type="submit"
        disabled={busy}
        className="min-h-14 rounded-2xl bg-accent px-6 text-lg font-semibold text-night transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-70"
      >
        {busy ? dict.create.submitting : dict.create.submit}
      </button>
      <p role="alert" className={failure ? "rounded-2xl border border-error/60 bg-error/10 px-4 py-3 text-sm text-cream" : "sr-only"}>
        {failure ?? ""}
      </p>
    </SafeForm>
  );
}
