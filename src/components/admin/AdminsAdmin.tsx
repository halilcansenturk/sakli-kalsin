"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { aBtn, aBtnDanger, aBtnQuiet, aCard, aInput, adminError } from "./ui";

type AdminRow = { id: string; email: string; role: string; disabled: boolean; lastLoginAt: string | null; self: boolean };
type Invite = { id: string; email: string; role: string; expiresAt: string };
const ROLES = [["viewer", "İzleyici (yalnız toplu sayılar)"], ["moderator", "Moderatör"], ["super_admin", "Süper yönetici"]] as const;
const dt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });

export function AdminsAdmin() {
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("moderator");
  const [code, setCode] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ admins: AdminRow[]; invites: Invite[] }>("GET", "/api/admin/admins");
    if (r.ok) {
      setAdmins(r.data.admins);
      setInvites(r.data.invites);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ilk liste
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    const r = await api<{ token?: string }>("POST", "/api/admin/admins", body);
    if (!r.ok) {
      setMsg({ ok: false, text: adminError(r.code, r.fields) });
      return null;
    }
    setMsg({ ok: true, text: "Kaydedildi." });
    await load();
    return r.data;
  };
  const invite = async (e: FormEvent) => {
    e.preventDefault();
    const d = await post({ action: "invite", email, role });
    if (d?.token) {
      setLink(`${window.location.origin}/admin/setup#t=${d.token}`);
      setEmail("");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl text-cream">Yöneticiler</h1>
      <section className={`${aCard} flex flex-col gap-3`}>
        <h2 className="font-display text-lg text-cream">Davet et</h2>
        <form onSubmit={invite} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm text-cream">E-posta
            <input className={aInput} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-cream">Rol
            <select className={aInput} value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <button className={aBtn}>Davet bağlantısı oluştur</button>
        </form>
        {link ? (
          <div className="rounded-xl bg-night/60 p-3 text-sm">
            <p className="text-cream">Bağlantı bir kez gösterilir, 72 saat geçerli. Kişiye güvenli bir kanaldan ilet (site e-posta göndermez):</p>
            <code className="mt-1 block select-all break-all text-accent">{link}</code>
          </div>
        ) : null}
        {invites.length ? (
          <ul className="text-sm text-muted">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2">
                {i.email} · {i.role} · son: {dt.format(new Date(i.expiresAt))}
                <button type="button" className="text-error underline" onClick={() => post({ action: "revokeInvite", id: i.id })}>iptal</button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className={`${aCard} flex flex-col gap-3`}>
        <h2 className="font-display text-lg text-cream">Hesaplar</h2>
        <label className="flex max-w-xs flex-col gap-1 text-sm text-cream">
          Rol değiştirme / kapatma için authenticator kodu
          <input className={aInput} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <ul className="flex flex-col gap-2">
          {admins.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-night/50 p-3 text-sm">
              <strong className="text-cream">{a.email}{a.self ? " (sen)" : ""}</strong>
              <span className={a.disabled ? "text-error" : "text-muted"}>{a.disabled ? "kapalı" : a.role}</span>
              <span className="text-muted">son giriş: {a.lastLoginAt ? dt.format(new Date(a.lastLoginAt)) : "—"}</span>
              <span className="ml-auto flex flex-wrap gap-2">
                <label className="sr-only" htmlFor={`role-${a.id}`}>Rol</label>
                <select id={`role-${a.id}`} className={`${aInput} w-auto`} defaultValue={a.role}
                  onChange={(e) => void post({ action: "role", id: a.id, role: e.target.value, code })}>
                  {ROLES.map(([k]) => <option key={k} value={k}>{k}</option>)}
                </select>
                {!a.self ? (
                  <button type="button" className={a.disabled ? aBtnQuiet : aBtnDanger}
                    onClick={() => void post({ action: a.disabled ? "enable" : "disable", id: a.id, code })}>
                    {a.disabled ? "Aç" : "Kapat"}
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p role="status" className={msg ? `text-sm ${msg.ok ? "text-cream" : "text-error"}` : "sr-only"}>{msg?.text ?? ""}</p>
    </div>
  );
}

type Entry = { id: string; admin: string | null; action: string; target: string | null; reason: string | null; meta: unknown; createdAt: string };

export function AuditLog() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useCallback(async (cur: string | null) => {
    const r = await api<{ entries: Entry[]; nextCursor: string | null }>("GET", `/api/admin/audit${cur ? `?cursor=${cur}` : ""}`);
    if (r.ok) {
      setRows((x) => (cur ? [...x, ...r.data.entries] : r.data.entries));
      setCursor(r.data.nextCursor);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ilk liste
    void load(null);
  }, [load]);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl text-cream">İşlem geçmişi</h1>
      <p className="text-xs text-muted">Kayıtlar içerik, token veya kutu sahibi e-postası içermez.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted"><tr><th className="p-2">Zaman</th><th className="p-2">Yönetici</th><th className="p-2">İşlem</th><th className="p-2">Hedef</th><th className="p-2">Gerekçe</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line align-top text-cream">
                <td className="p-2 whitespace-nowrap">{dt.format(new Date(r.createdAt))}</td>
                <td className="p-2">{r.admin ?? "—"}</td>
                <td className="p-2">{r.action}</td>
                <td className="p-2 break-all">{r.target ?? ""}</td>
                <td className="p-2 break-words">{r.reason ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cursor ? <button type="button" className={aBtnQuiet} onClick={() => load(cursor)}>Daha fazla</button> : null}
    </div>
  );
}
