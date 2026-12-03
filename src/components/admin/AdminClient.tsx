"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { aBtnQuiet, aInput, adminError } from "./ui";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-raised hover:text-cream"
      onClick={async () => {
        await api("POST", "/api/admin/logout");
        router.replace("/admin/login");
      }}
    >
      Çıkış
    </button>
  );
}

const SETTING_LABELS: Record<string, string> = {
  creation_paused: "Yeni kutu oluşturmayı durdur",
  submissions_paused: "Yeni hatıra ve düzenlemeyi durdur",
  uploads_paused: "Ses/fotoğraf yüklemeyi durdur",
};

/** İşletme anahtarları (yalnız super_admin): gerekçe zorunlu, audit'e yazılır. */
export function SettingsCard({ initial, canEdit }: { initial: Record<string, boolean>; canEdit: boolean }) {
  const [settings, setSettings] = useState(initial);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const toggle = async (key: string) => {
    setBusy(true);
    const r = await api<{ settings: Record<string, boolean> }>("POST", "/api/admin/settings", { key, value: !settings[key], reason });
    setBusy(false);
    if (r.ok) {
      setSettings(r.data.settings);
      setReason("");
      setMsg({ ok: true, text: "Kaydedildi." });
    } else setMsg({ ok: false, text: adminError(r.code, r.fields) });
  };
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {Object.keys(SETTING_LABELS).map((k) => (
          <li key={k} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night/50 p-3">
            <span className="text-sm text-cream">{SETTING_LABELS[k]}</span>
            <span className={`text-xs font-semibold ${settings[k] ? "text-error" : "text-muted"}`}>{settings[k] ? "DURDURULDU" : "Normal"}</span>
            {canEdit ? (
              <button type="button" className={aBtnQuiet} disabled={busy} onClick={() => toggle(k)}>
                {settings[k] ? "Yeniden aç" : "Durdur"}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <label className="flex flex-col gap-1 text-sm text-cream">
          Gerekçe (değişiklikten önce yaz)
          <input className={aInput} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </label>
      ) : null}
      <p role="status" className={msg ? `text-sm ${msg.ok ? "text-cream" : "text-error"}` : "sr-only"}>
        {msg?.text ?? ""}
      </p>
    </div>
  );
}
