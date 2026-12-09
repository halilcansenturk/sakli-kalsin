"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

/** Salt okunur bağlantı + kopyala düğmesi; sonuç ekran okuyucuya duyurulur. */
export function CopyField({
  id,
  label,
  value,
  tone = "default",
  onCopied,
}: {
  id: string;
  label: string;
  value: string;
  tone?: "default" | "secret";
  /** Kopyalandıktan sonra çağrılır. Gizli bağlantıda ölçüm (track) için kullanma. */
  onCopied?: () => void;
}) {
  const { dict } = useI18n();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
      onCopied?.();
      window.setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className={`min-h-12 w-full min-w-0 rounded-2xl border bg-night/70 px-4 font-mono text-sm text-cream ${
            tone === "secret" ? "border-warm" : "border-line"
          }`}
        />
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-raised px-4 font-semibold text-cream hover:bg-line"
        >
          {state === "copied" ? <Check className="h-4 w-4 text-accent" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span className="hidden min-[380px]:inline">{state === "copied" ? dict.common.copied : dict.common.copy}</span>
        </button>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-muted">
        {state === "copied" ? dict.common.copied : state === "failed" ? dict.common.copyFailed : ""}
      </p>
    </div>
  );
}
