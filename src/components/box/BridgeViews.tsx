"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { api } from "@/lib/api-client";
import { Card } from "@/components/ui/PageShell";
import { btnQuiet } from "./Views";

/**
 * "Beni tanı" kutusu: alan adı taşımasından önce oluşturulmuş kutularda, tanınmayan ziyaretçiye gösterilir.
 * Düğme eski adrese gider; oradaki çerez bulunursa kişi tanınmış olarak geri gelir (bkz. lib/server/bridge.ts).
 */
export function BridgePrompt({ kind, href }: { kind: "h" | "box"; href: string }) {
  const { dict } = useI18n();
  const t = dict.bridge;
  const [none, setNone] = useState(false);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("bridge") !== "none") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tek seferlik URL okuması
    setNone(true);
    sp.delete("bridge");
    const q = sp.toString();
    window.history.replaceState(null, "", window.location.pathname + (q ? `?${q}` : ""));
  }, []);
  return (
    <section
      aria-labelledby="bridge-title"
      className={kind === "h" ? "mb-4 flex flex-col gap-2 rounded-2xl border border-accent/60 bg-surface p-4 text-left" : "mt-5 flex flex-col items-center gap-2 border-t border-line pt-5"}
    >
      <h2 id="bridge-title" className="font-semibold text-cream">
        {kind === "h" ? t.senderTitle : t.ownerTitle}
      </h2>
      <p className="text-sm text-muted">{kind === "h" ? t.senderBody : t.ownerBody}</p>
      {none ? (
        <p role="alert" className="text-sm text-cream">
          {t.none}
        </p>
      ) : null}
      <a href={href} rel="nofollow" className={`${btnQuiet} self-start ${kind === "box" ? "self-center" : ""}`}>
        {t.cta}
      </a>
    </section>
  );
}

/** /bridge/[slug] — eski adresten dönen paketi bu adreste oturuma çevirir. */
export function BridgeView({ slug }: { slug: string }) {
  const { dict } = useI18n();
  const t = dict.bridge;
  const [error, setError] = useState<string | null>(null);
  const [backTo, setBackTo] = useState(`/h/${slug}`);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const blob = window.location.hash.slice(1);
    const to = new URLSearchParams(window.location.search).get("to") === "box" ? "box" : "h";
    window.history.replaceState(null, "", window.location.pathname);
    setBackTo(`/${to}/${slug}`);
    if (!/^[A-Za-z0-9_.-]{20,2048}$/.test(blob)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tek seferlik URL okuması
      setError(t.failed);
      return;
    }
    api<{ sender: boolean; owner: boolean }>("POST", "/api/bridge/in", { slug, blob }).then((r) => {
      if (!r.ok) return setError(t.failed);
      const dest = to === "box" ? (r.data.owner ? `/box/${slug}` : `/edit/${slug}`) : r.data.sender ? `/edit/${slug}` : `/box/${slug}`;
      window.location.replace(dest);
    });
  }, [slug, t]);

  return (
    <Card className="text-center">
      {error ? (
        <>
          <p role="alert" className="text-cream">
            {error}
          </p>
          <Link href={backTo} className={`${btnQuiet} mt-4`}>
            {t.back}
          </Link>
        </>
      ) : (
        <p role="status" className="text-muted">
          {t.working}
        </p>
      )}
    </Card>
  );
}
