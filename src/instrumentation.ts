import type { Instrumentation } from "next";

/**
 * Beklenmeyen sunucu hatalarını izler (Faz 7). Yalnız Node çalışma zamanında DB'ye sayar;
 * istek yolu/başlık/gövde kullanılmaz (bkz. lib/server/monitoring.ts). İzleme kendisi hata verirse yutulur.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { toReport, recordError } = await import("@/lib/server/monitoring");
    const { getDb } = await import("@/lib/server/db");
    const report = toReport(err, context);
    console.error(JSON.stringify({ level: "error", at: new Date().toISOString(), ...report }));
    await recordError(await getDb(), report, new Date());
  } catch {
    // İzleme asla isteği ya da sunucuyu düşürmemeli.
  }
};
