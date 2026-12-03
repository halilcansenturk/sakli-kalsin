"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { aBtn, aBtnDanger, aBtnQuiet, aCard, aInput, adminError } from "./ui";

type Row = {
  id: string; status: string; reporterKind: string; reason: string; details: string | null; priority: number;
  createdAt: string; assignedTo: string | null; decision: string | null; boxSlug: string; memoryStatus: string;
};
type Content = {
  senderName: string | null; message: string | null; songUrl: string | null; songTitle: string | null; artistName: string | null;
  songNote: string | null; audioId: string | null; photoId: string | null; memoryStatus: string; otherReports: number;
};

const STATUS = [
  ["open", "Yeni"],
  ["reviewing", "İncelemede"],
  ["resolved", "Çözüldü"],
  ["dismissed", "Reddedildi"],
] as const;
const KIND: Record<string, string> = { owner: "Kutu sahibi", public: "Ziyaretçi", system: "Otomatik" };
const REASON: Record<string, string> = {
  harassment: "Taciz", threat: "Tehdit", hate: "Nefret", sexual: "Cinsel içerik", private_media: "İzinsiz medya",
  doxxing: "Kişisel bilgi ifşası", spam: "Spam", copyright: "Telif", other: "Diğer",
};
const dt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });

export function ReportsQueue() {
  const [status, setStatus] = useState<string>("open");
  const [rows, setRows] = useState<Row[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (st: string, cur: string | null, append: boolean) => {
    const r = await api<{ reports: Row[]; nextCursor: string | null }>("GET", `/api/admin/reports?status=${st}${cur ? `&cursor=${cur}` : ""}`);
    if (!r.ok) return setErr(adminError(r.code));
    setErr(null);
    setRows((x) => (append ? [...x, ...r.data.reports] : r.data.reports));
    setCursor(r.data.nextCursor);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filtre değişince listeyi sunucudan çek
    void load(status, null, false);
  }, [status, load]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl text-cream">Şikâyetler</h1>
      <div role="group" aria-label="Durum" className="flex flex-wrap gap-2">
        {STATUS.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${status === k ? "border-accent bg-accent text-night" : "border-line text-cream"}`}>
            {l}
          </button>
        ))}
      </div>
      {err ? <p role="alert" className="text-sm text-error">{err}</p> : null}
      {rows.length === 0 ? <p className="text-muted">Bu durumda şikâyet yok.</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.id}>
            <ReportItem row={r} onChanged={() => load(status, null, false)} />
          </li>
        ))}
      </ul>
      {cursor ? <button type="button" className={aBtnQuiet} onClick={() => load(status, cursor, true)}>Daha fazla</button> : null}
    </div>
  );
}

function ReportItem({ row, onChanged }: { row: Row; onChanged: () => void }) {
  const [reason, setReason] = useState("");
  const [content, setContent] = useState<Content | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const open = row.status === "open" || row.status === "reviewing";

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    const r = await api<Content | { ok: true }>("POST", `/api/admin/reports/${row.id}`, body);
    setBusy(false);
    if (!r.ok) {
      setMsg(adminError(r.code, r.fields));
      return null;
    }
    return r.data;
  };

  return (
    <article className={`${aCard} flex flex-col gap-3`}>
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${row.priority === 1 ? "bg-error text-night" : "bg-raised text-cream"}`}>P{row.priority}</span>
        <strong className="text-cream">{REASON[row.reason] ?? row.reason}</strong>
        <span className="text-muted">{KIND[row.reporterKind] ?? row.reporterKind}</span>
        <span className="text-muted">{dt.format(new Date(row.createdAt))}</span>
        <span className="text-muted">kutu <code className="text-cream">{row.boxSlug}</code></span>
        <span className="text-muted">hatıra: {row.memoryStatus}</span>
        {row.assignedTo ? <span className="text-muted">atanan: {row.assignedTo}</span> : null}
        {row.decision ? <span className="text-muted">karar: {row.decision}</span> : null}
      </header>
      {row.details ? <p className="whitespace-pre-wrap break-words text-sm text-cream/90">Açıklama: {row.details}</p> : null}

      {content ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-night/60 p-3 text-sm text-cream">
          <p className="text-xs text-muted">Bu görüntüleme işlem geçmişine kaydedildi. Başka şikâyet: {content.otherReports}</p>
          <p><span className="text-muted">Gönderen: </span>{content.senderName ?? "Anonim"}</p>
          {content.message ? <p className="whitespace-pre-wrap break-words">{content.message}</p> : null}
          {content.songUrl ? (
            <p className="break-words">
              <span className="text-muted">Şarkı: </span>{[content.songTitle, content.artistName].filter(Boolean).join(" — ")}{" "}
              <a href={content.songUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline">bağlantı</a>
              {content.songNote ? <><br /><span className="text-muted">Not: </span>{content.songNote}</> : null}
            </p>
          ) : null}
          {content.audioId ? <audio controls preload="none" src={`/api/admin/media/${content.audioId}?report=${row.id}`} className="w-full" /> : null}
          {content.photoId ? (
            // eslint-disable-next-line @next/next/no-img-element -- özel, yetkili medya; optimize edilmez
            <img alt="Şikâyet edilen fotoğraf" src={`/api/admin/media/${content.photoId}?report=${row.id}`} className="max-h-80 w-auto self-start rounded-lg" />
          ) : null}
        </div>
      ) : null}

      <label className="flex flex-col gap-1 text-sm text-cream">
        Gerekçe (içerik görüntüleme ve her karar için zorunlu)
        <input className={aInput} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      </label>
      <div className="flex flex-wrap gap-2">
        {row.status === "open" ? (
          <button type="button" className={aBtnQuiet} disabled={busy} onClick={async () => (await post({ action: "claim" })) && onChanged()}>
            Üstlen
          </button>
        ) : null}
        {!content && row.memoryStatus !== "deleted" ? (
          <button type="button" className={aBtnQuiet} disabled={busy} onClick={async () => {
            const c = await post({ action: "view", reason });
            if (c && "memoryStatus" in c) setContent(c);
          }}>
            İçeriği gerekçeyle görüntüle
          </button>
        ) : null}
        {open ? (
          <>
            <button type="button" className={aBtnQuiet} disabled={busy} onClick={async () => (await post({ action: "decide", decision: "dismissed", reason })) && onChanged()}>
              Uygun (reddet)
            </button>
            <button type="button" className={aBtn} disabled={busy} onClick={async () => (await post({ action: "decide", decision: "quarantined", reason })) && onChanged()}>
              Karantinaya al
            </button>
          </>
        ) : null}
        {row.memoryStatus === "quarantined" ? (
          <button type="button" className={aBtnQuiet} disabled={busy} onClick={async () => (await post({ action: "decide", decision: "restored", reason })) && onChanged()}>
            Karantinadan çıkar
          </button>
        ) : null}
        {row.memoryStatus !== "deleted" ? (
          <button type="button" className={aBtnDanger} disabled={busy} onClick={async () => {
            if (!window.confirm("İçerik ve dosyalar kalıcı olarak silinecek. Emin misin?")) return;
            if (await post({ action: "decide", decision: "removed", reason })) onChanged();
          }}>
            Kalıcı sil
          </button>
        ) : null}
      </div>
      <p role="status" className={msg ? "text-sm text-error" : "sr-only"}>{msg ?? ""}</p>
    </article>
  );
}
