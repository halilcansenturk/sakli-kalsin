"use client";

/**
 * Toplulaştırılmış ölçüm (istemci tarafı). Yalnız olay adı ve kanal gönderilir; hata kullanıcıya
 * hiçbir zaman yansımaz, sayfa kapanırken de gitsin diye `keepalive` kullanılır.
 */
export type ClientEvent = { event: "share_clicked"; channel: "x" | "whatsapp" | "instagram" | "native" | "copy" | "stat" } | { event: "create_from_success" };

export function track(e: ClientEvent) {
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(e),
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch {
    /* ölçüm asla akışı bozmaz */
  }
}
