"use client";

export type ApiFailure = { ok: false; code: string; fields?: Record<string, string> };
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

export function newIdemKey(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Aynı origin'e JSON istek. Ağ hatası `network` kodu olarak döner; istisna fırlatmaz. */
export async function api<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
  idemKey?: string,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(idemKey ? { "Idempotency-Key": idemKey } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        code: typeof data.error === "string" ? data.error : "internal",
        fields: (data.fields as Record<string, string>) ?? undefined,
      };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, code: "network" };
  }
}

/** Sözlükteki API hata metnini döner; bilinmeyen kodda genel mesaj. */
export function apiMessage(dictApi: Record<string, string>, code: string): string {
  return dictApi[code] ?? dictApi.internal;
}
