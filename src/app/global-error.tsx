"use client";

/**
 * Kök düzende (layout) oluşan hatalar için son çare ekranı. Kök düzen ve stiller yüklenemediği için
 * kendi <html>/<body> etiketlerini ve satır içi stilleri kullanır; dil bilinemediği için iki dilde yazar.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#121c24", color: "#fff5e6", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <main>
          <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>Bir şeyler ters gitti.</h1>
          <p style={{ margin: 0, opacity: 0.75 }}>Something went wrong. Lütfen biraz sonra tekrar dene / Please try again shortly.</p>
          <div style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={reset} style={{ minHeight: 48, padding: "0 24px", borderRadius: 16, border: 0, background: "#feda75", color: "#121c24", fontWeight: 600, cursor: "pointer" }}>
              Tekrar dene / Try again
            </button>
            {/* Kök düzen bozuk olduğundan istemci yönlendirmesi yerine tam sayfa yenilemesi bilinçli. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ minHeight: 48, padding: "0 24px", borderRadius: 16, border: "1px solid #3a3f52", color: "#fff5e6", display: "inline-flex", alignItems: "center", textDecoration: "none", fontWeight: 600 }}>
              Ana sayfa / Home
            </a>
          </div>
          {error.digest ? <p style={{ marginTop: 24, fontSize: 12, opacity: 0.6 }}>Kod / Code: {error.digest}</p> : null}
        </main>
      </body>
    </html>
  );
}
