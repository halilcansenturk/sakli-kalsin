"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { aBtnDanger, aBtnQuiet, aCard, aInput, adminError } from "./ui";

type Box = {
  slug: string; displayName: string; status: "active" | "suspended"; visibility: string; accepting: boolean;
  createdAt: string; memories: number; openReports: number; hasEmail: boolean;
};
const dt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });

export function BoxesAdmin({ canDelete }: { canDelete: boolean }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Box[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (term: string, cur: string | null, append: boolean) => {
    const r = await api<{ boxes: Box[]; nextCursor: string | null }>("GET", `/api/admin/boxes?q=${encodeURIComponent(term)}${cur ? `&cursor=${cur}` : ""}`);
    if (!r.ok) return setErr(adminError(r.code));
    setErr(null);
    setRows((x) => (append ? [...x, ...r.data.boxes] : r.data.boxes));
    setCursor(r.data.nextCursor);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ilk liste
    void load("", null, false);
  }, [load]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl text-cream">Kutular</h1>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void load(q, null, false); }} className="flex gap-2">
        <label htmlFor="box-q" className="sr-only">Kısa ad veya görünen isim</label>
        <input id="box-q" className={aInput} placeholder="Kısa ad veya görünen isim" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={aBtnQuiet}>Ara</button>
      </form>
      {err ? <p role="alert" className="text-sm text-error">{err}</p> : null}
      <p className="text-xs text-muted">Hatıra içerikleri burada gösterilmez; yalnız sayılar. İçerik incelemesi şikâyet ekranından, gerekçeyle yapılır.</p>
      <ul className="flex flex-col gap-3">
        {rows.map((b) => (
          <li key={b.slug}><BoxItem box={b} canDelete={canDelete} onChanged={() => load(q, null, false)} /></li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="text-muted">Sonuç yok.</p> : null}
      {cursor ? <button type="button" className={aBtnQuiet} onClick={() => load(q, cursor, true)}>Daha fazla</button> : null}
    </div>
  );
}

function BoxItem({ box, canDelete, onChanged }: { box: Box; canDelete: boolean; onChanged: () => void }) {
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    const r = await api("POST", "/api/admin/boxes", { slug: box.slug, reason, ...body });
    setBusy(false);
    if (r.ok) onChanged();
    else setMsg(adminError(r.code, r.fields));
  };
  return (
    <article className={`${aCard} flex flex-col gap-3`}>
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <strong className="text-cream">{box.displayName}</strong>
        <code className="text-muted">{box.slug}</code>
        <span className={box.status === "suspended" ? "font-semibold text-error" : "text-muted"}>{box.status === "suspended" ? "ASKIDA" : "aktif"}</span>
        <span className="text-muted">{box.visibility === "public" ? "herkese açık" : "gizli"}</span>
        <span className="text-muted">{box.accepting ? "kabul açık" : "kabul kapalı"}</span>
        <span className="text-muted">{box.memories} hatıra</span>
        {box.openReports ? <span className="font-semibold text-error">{box.openReports} açık şikâyet</span> : null}
        <span className="text-muted">{dt.format(new Date(box.createdAt))}</span>
      </header>
      <label className="flex flex-col gap-1 text-sm text-cream">
        Gerekçe (zorunlu)
        <input className={aInput} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={aBtnQuiet} disabled={busy} onClick={() => post({ action: "status", value: box.status === "active" ? "suspended" : "active" })}>
          {box.status === "active" ? "Askıya al" : "Yeniden etkinleştir"}
        </button>
        <button type="button" className={aBtnQuiet} disabled={busy} onClick={() => post({ action: "accepting", value: !box.accepting })}>
          {box.accepting ? "Gönderimi kapat" : "Gönderimi aç"}
        </button>
      </div>
      {canDelete ? (
        <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="flex flex-col gap-1 text-sm text-cream">
            Authenticator kodu
            <input className={`${aInput} w-32`} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button type="button" className={aBtnDanger} disabled={busy} onClick={() => {
            if (window.confirm(`"${box.displayName}" kutusu ve tüm hatıraları kalıcı olarak silinecek. Geri alınamaz.`)) void post({ action: "delete", code });
          }}>
            Kutuyu kalıcı sil
          </button>
        </div>
      ) : null}
      <p role="status" className={msg ? "text-sm text-error" : "sr-only"}>{msg ?? ""}</p>
    </article>
  );
}
