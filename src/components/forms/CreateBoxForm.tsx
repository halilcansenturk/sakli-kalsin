"use client";

import { useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/client";
import { validateCreateBox, type CreateBoxErrorCode } from "@/lib/validation/create-box";
import { useDraft } from "@/lib/use-draft";
import { TextField } from "@/components/ui/Field";

type Errors = Partial<Record<"displayName" | "email", CreateBoxErrorCode>>;

/**
 * Kutu oluşturma formu. Faz 1: istemci doğrulaması (sunucuda da aynı şema
 * kullanılacak). Kayıt API'si Faz 2'de bağlanana kadar gönderim açıkça
 * işaretlenmiş geliştirme bildirimi gösterir ve hiçbir veri göndermez.
 */
export function CreateBoxForm() {
  const { dict } = useI18n();
  const [draft, setDraft] = useDraft("sk:create", { displayName: "", email: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNotice(null);
    const result = validateCreateBox(draft);
    if (!result.ok) {
      setErrors(result.errors);
      (result.errors.displayName ? nameRef : emailRef).current?.focus();
      return;
    }
    setErrors({});
    setNotice(dict.create.devNotice);
  };

  const nameLength = [...draft.displayName.trim()].length;

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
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
      <p className="text-xs leading-relaxed text-muted">{dict.create.legal}</p>
      <button
        type="submit"
        className="min-h-14 rounded-2xl bg-accent px-6 text-lg font-semibold text-night transition-transform hover:-translate-y-0.5 active:translate-y-0"
      >
        {dict.create.submit}
      </button>
      <p role="status" aria-live="polite" className={notice ? "rounded-2xl border border-accent/50 bg-accent/10 px-4 py-3 text-sm text-cream" : "sr-only"}>
        {notice ?? ""}
      </p>
    </form>
  );
}
