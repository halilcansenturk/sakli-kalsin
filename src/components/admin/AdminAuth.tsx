"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { aBtn, aCard, aInput, adminError } from "./ui";

function Field({ id, label, ...rest }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold text-cream">
        {label}
      </label>
      <input id={id} className={aInput} {...rest} />
    </div>
  );
}

/** İki adımlı giriş: şifre → authenticator kodu. */
export function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const step1 = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await api<{ challenge: string }>("POST", "/api/admin/login", { email, password });
    setBusy(false);
    setPassword("");
    if (r.ok) setChallenge(r.data.challenge);
    else setErr(adminError(r.code, r.fields));
  };
  const step2 = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await api("POST", "/api/admin/login/totp", { challenge, code: code.replace(/\s/g, "") });
    setBusy(false);
    setCode("");
    if (r.ok) router.replace("/admin");
    else if (r.code === "unauthorized") {
      setChallenge(null);
      setErr("Oturum adımı geçersiz. Şifreyle yeniden başla.");
    } else setErr(adminError(r.code, r.fields));
  };

  return (
    <div className={`${aCard} mx-auto flex max-w-md flex-col gap-4`}>
      <h1 className="font-display text-2xl text-cream">Yönetim girişi</h1>
      {!challenge ? (
        <form onSubmit={step1} className="flex flex-col gap-4">
          <Field id="adm-email" label="E-posta" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field id="adm-pw" label="Şifre" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className={aBtn} disabled={busy}>
            Devam
          </button>
        </form>
      ) : (
        <form onSubmit={step2} className="flex flex-col gap-4">
          <Field
            id="adm-code"
            label="Authenticator kodu"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className={aBtn} disabled={busy}>
            Giriş yap
          </button>
        </form>
      )}
      <p role="status" className={err ? "text-sm text-error" : "sr-only"}>
        {err ?? ""}
      </p>
    </div>
  );
}

type SetupInfo = { email: string | null; role: string; secret: string; otpauth: string; sig: string };

/** Davet / ilk kurulum: jeton URL parçasında gelir (#t=…), sunucuya yalnız düğmeyle POST edilir. */
export function AdminSetup() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [info, setInfo] = useState<SetupInfo | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    // Efekt iki kez çalışabilir (Strict Mode): jeton yalnız varken alınır, sonra adres çubuğundan silinir.
    if (!t) return;
    history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- URL parçası yalnız tarayıcıda okunabilir
    setToken(t);
  }, []);

  const start = async () => {
    setBusy(true);
    setErr(null);
    const r = await api<SetupInfo>("POST", "/api/admin/setup/start", { token });
    setBusy(false);
    if (r.ok) setInfo(r.data);
    else setErr(adminError(r.code, r.fields));
  };
  const finish = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== password2) return setErr("Şifreler aynı değil.");
    setBusy(true);
    setErr(null);
    const r = await api("POST", "/api/admin/setup/finish", {
      token, email, password, secret: info?.secret, sig: info?.sig, code: code.replace(/\s/g, ""),
    });
    setBusy(false);
    if (r.ok) router.replace("/admin");
    else setErr(adminError(r.code, r.fields));
  };

  return (
    <div className={`${aCard} mx-auto flex max-w-md flex-col gap-4`}>
      <h1 className="font-display text-2xl text-cream">Yönetici hesabını kur</h1>
      {!info ? (
        <>
          <p className="text-sm text-muted">
            {token ? "Davet bağlantın hazır. Devam edince authenticator anahtarın oluşturulur." : "Bu bağlantı eksik görünüyor. Davet bağlantısını eksiksiz aç."}
          </p>
          <button type="button" className={aBtn} disabled={!token || busy} onClick={start}>
            Kuruluma başla
          </button>
        </>
      ) : (
        <form onSubmit={finish} className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            Rol: <strong className="text-cream">{info.role}</strong>
            {info.email ? (
              <>
                {" "}· E-posta: <strong className="text-cream">{info.email}</strong>
              </>
            ) : null}
          </p>
          {!info.email ? (
            <Field id="setup-email" label="E-posta" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          ) : null}
          <Field id="setup-pw" label="Şifre (en az 12 karakter)" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field id="setup-pw2" label="Şifre (tekrar)" type="password" autoComplete="new-password" minLength={12} required value={password2} onChange={(e) => setPassword2(e.target.value)} />
          <div className="flex flex-col gap-2 rounded-xl bg-night/60 p-3 text-sm">
            <p className="text-cream">Authenticator uygulamana (Google Authenticator, 1Password, Authy…) bu anahtarı ekle:</p>
            <code className="select-all break-all rounded-lg bg-night px-2 py-2 font-mono text-accent">{info.secret.match(/.{1,4}/g)?.join(" ")}</code>
            <a href={info.otpauth} className="text-accent underline underline-offset-4">
              Bu cihazdaki authenticator uygulamasında aç
            </a>
            <p className="text-muted">Anahtar bir daha gösterilmez; kaybedersen başka bir süper yönetici yeni davet göndermeli.</p>
          </div>
          <Field id="setup-code" label="Uygulamadaki 6 haneli kod" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={aBtn} disabled={busy}>
            Hesabı oluştur
          </button>
        </form>
      )}
      <p role="status" className={err ? "text-sm text-error" : "sr-only"}>
        {err ?? ""}
      </p>
    </div>
  );
}
