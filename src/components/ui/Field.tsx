import type { ComponentProps, ReactNode } from "react";

type BaseProps = {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  counter?: { current: number; max: number };
};

function Wrapper({ id, label, hint, error, counter, children }: BaseProps & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-semibold text-cream">
          {label}
        </label>
        {counter ? (
          <span
            className={`text-xs tabular-nums ${counter.current > counter.max ? "text-error" : "text-muted"}`}
            aria-hidden="true"
          >
            {counter.current}/{counter.max}
          </span>
        ) : null}
      </div>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
      <p id={`${id}-error`} className="min-h-0 text-sm font-medium text-error" aria-live="polite">
        {error ?? ""}
      </p>
    </div>
  );
}

const inputClass =
  "w-full rounded-2xl border bg-night/70 px-4 py-3 text-base text-cream placeholder:text-muted/60 transition-colors focus:border-accent focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function TextField({
  id,
  label,
  hint,
  error,
  counter,
  ...rest
}: BaseProps & Omit<ComponentProps<"input">, "id">) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} counter={counter}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputClass} min-h-12 ${error ? "border-error" : "border-line"}`}
        {...rest}
      />
    </Wrapper>
  );
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  counter,
  ...rest
}: BaseProps & Omit<ComponentProps<"textarea">, "id">) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} counter={counter}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputClass} min-h-32 resize-y ${error ? "border-error" : "border-line"}`}
        {...rest}
      />
    </Wrapper>
  );
}
