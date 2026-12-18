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
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const toggle = (slug: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(slug)) n.delete(slug); else n.add(slug);
    return n;
  });

  const load = useCallback(async (term: string, cur: string | null, append: boolean) => {
    const r = await api<{ boxes: Box[]; nextCursor: string | null }>("GET", `/api/admin/boxes?q=${encodeURIComponent(term)}${cur ? `&cursor=${cur}` : ""}`);
    if (!r.ok) return setErr(adminError(r.code));
    setErr(null);
    setRows((x) => (append ? [...x, ...r.data.boxes] : r.data.boxes));
    if (!append) setSelected(new Set());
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
      {canDelete && selected.size > 0 ? (
        <BulkDelete
          slugs={[...selected]}
          names={rows.filter((b) => selected.has(b.slug)).map((b) => b.displayName)}
          onClear={() => setSelected(new Set())}
          onDone={() => load(q, null, false)}
        />
      ) : null}
      <ul className="flex flex-col gap-3">
        {rows.map((b) => (
          <li key={b.slug} className={canDelete ? "flex items-start gap-3" : undefined}>
            {canDelete ? (
              <input
                type="checkbox"
                className="mt-5 size-5 shrink-0 accent-[var(--color-error)]"
                aria-label={`${b.displayName} kutusunu toplu silme için seç`}
                checked={selected.has(b.slug)}
                onChange={() => toggle(b.slug)}
              />
            ) : null}
            <div className="min-w-0 flex-1"><BoxItem box={b} canDelete={canDelete} onChanged={() => load(q, null, false)} /></div>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="text-muted">Sonuç yok.</p> : null}
      {cursor ? <button type="button" className={aBtnQuiet} onClick={() => load(q, cursor, true)}>Daha fazla</button> : null}
    </div>
  );
}

const BULK_MAX = 50;

function BulkDelete({ slugs, names, onClear, onDone }: { slugs: string[]; names: string[]; onClear: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const tooMany = slugs.length > BULK_MAX;
  const run = async () => {
    const list = names.slice(0, 10).join(", ") + (names.length > 10 ? ` ve ${names.length - 10} kutu daha` : "");
    if (!window.confirm(`${slugs.length} kutu ve tüm hatıraları kalıcı olarak silinecek: ${list}. Geri alınamaz.`)) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ deleted: number }>("POST", "/api/admin/boxes", { action: "deleteMany", slugs, reason, code });
    setBusy(false);
    if (r.ok) { setCode(""); setReason(""); onDone(); }
    else setMsg(adminError(r.code, r.fields));
  };
  return (
    <section aria-label="Toplu silme" className="sticky top-2 z-10 flex flex-col gap-3 rounded-2xl border border-error bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-cream">{slugs.length} kutu seçildi</strong>
        <button type="button" className={aBtnQuiet} onClick={onClear}>Seçimi temizle</button>
      </div>
      {tooMany ? <p role="alert" className="text-sm text-error">Tek seferde en fazla {BULK_MAX} kutu silinebilir.</p> : null}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm text-cream">
          Gerekçe (zorunlu)
          <input className={aInput} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Örn. aynı kişinin mükerrer kutuları" />
        </label>
        <label className="flex flex-col gap-1 text-sm text-cream">
          Authenticator kodu
          <input className={`${aInput} w-32`} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <button type="button" className={aBtnDanger} disabled={busy || tooMany} onClick={() => void run()}>
          {busy ? "Siliniyor…" : "Seçilenleri kalıcı sil"}
        </button>
      </div>
      <p role="status" className={msg ? "text-sm text-error" : "sr-only"}>{msg ?? ""}</p>
    </section>
  );
}

function BoxItem({ box, canDelete, onChanged }: { box: Box; canDelete: boolean; onChanged: () => void }) {
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [newLink, setNewLink] = useState<{ kind: "owner" | "edit"; url: string } | null>(null);
  const [senderName, setSenderName] = useState("");
  const [copied, setCopied] = useState(false);
  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    const r = await api("POST", "/api/admin/boxes", { slug: box.slug, reason, ...body });
    setBusy(false);
    if (r.ok) onChanged();
    else setMsg(adminError(r.code, r.fields));
  };
  const reissue = async () => {
    if (!window.confirm(`"${box.displayName}" için yeni gizli bağlantı oluşturulacak. Eski gizli bağlantı hemen geçersiz olur. Bunu yalnız kutunun sahibi olduğundan emin olduğun kişiye ver.`)) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ ownerToken: string }>("POST", "/api/admin/boxes", { action: "reissueOwnerLink", slug: box.slug, reason, code });
    setBusy(false);
    if (!r.ok) return setMsg(adminError(r.code, r.fields));
    setCode("");
    setCopied(false);
    setNewLink({ kind: "owner", url: `${window.location.origin}/access/${box.slug}#${r.data.ownerToken}` });
  };
  const reissueEdit = async () => {
    if (!window.confirm(`"${box.displayName}" kutusunda "${senderName.trim()}" adıyla bırakılan hatıra için yeni düzenleme bağlantısı oluşturulacak. O hatıranın eski düzenleme bağlantısı hemen geçersiz olur. Bunu yalnız hatırayı yazan kişiye ver.`)) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ editToken: string }>("POST", "/api/admin/boxes", { action: "reissueEditLink", slug: box.slug, senderName, reason, code });
    setBusy(false);
    if (!r.ok) return setMsg(adminError(r.code, r.fields));
    setCode("");
    setCopied(false);
    setNewLink({ kind: "edit", url: `${window.location.origin}/edit/${box.slug}#${r.data.editToken}` });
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
        <span className="text-muted">{box.hasEmail ? "e-posta var" : "e-posta yok"}</span>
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
          <button type="button" className={aBtnQuiet} disabled={busy} onClick={() => void reissue()}>
            Sahibe yeni gizli bağlantı oluştur
          </button>
        </div>
      ) : null}
      {canDelete ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm text-cream">
            Hatıra düzenleme bağlantısı: gönderenin hatırada yazdığı ad
            <input className={aInput} value={senderName} onChange={(e) => setSenderName(e.target.value)} maxLength={40} placeholder="Örn. Ayşe" />
          </label>
          <button type="button" className={aBtnQuiet} disabled={busy || !senderName.trim()} onClick={() => void reissueEdit()}>
            Düzenleme bağlantısı oluştur
          </button>
        </div>
      ) : null}
      {newLink ? (
        <div className="flex flex-col gap-2 rounded-xl border border-error p-3 text-sm">
          <strong className="text-cream">{newLink.kind === "owner" ? "Yeni gizli bağlantı" : "Yeni düzenleme bağlantısı"} (yalnız şimdi gösteriliyor)</strong>
          <p className="text-muted">
            {newLink.kind === "owner" ? "Bunu yalnız kutunun sahibine" : "Bunu yalnız hatırayı yazan kişiye"}, özel mesajla gönder. Sayfadan çıkınca bir daha gösterilmez; kaybolursa yenisini oluşturman gerekir.
          </p>
          <div className="flex flex-wrap gap-2">
            <input readOnly className={`${aInput} min-w-0 flex-1 font-mono text-xs`} value={newLink.url} onFocus={(e) => e.currentTarget.select()} aria-label="Yeni bağlantı" />
            <button type="button" className={aBtnQuiet} onClick={() => { void navigator.clipboard.writeText(newLink.url).then(() => setCopied(true)); }}>
              {copied ? "Kopyalandı" : "Kopyala"}
            </button>
            <button type="button" className={aBtnQuiet} onClick={() => setNewLink(null)}>Gizle</button>
          </div>
        </div>
      ) : null}
      <p role="status" className={msg ? "text-sm text-error" : "sr-only"}>{msg ?? ""}</p>
    </article>
  );
}
