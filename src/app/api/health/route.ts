import { NextResponse } from "next/server";
import { io } from "next/cache";
import { getDb } from "@/lib/server/db";
import { getMailer, getSiteUrl } from "@/lib/server/mail";
import { checkHealth } from "@/lib/server/monitoring";

/**
 * GET /api/health — çalışma süresi izleyicileri için (Faz 7).
 * Veritabanına ulaşılamazsa 503; zamanlayıcı gecikmesi veya e-posta kapalıysa 200 + "degraded".
 * Sır, sayı, hata mesajı veya kişisel veri döndürmez; önbelleğe alınmaz.
 */
export async function GET() {
  await io();
  const mail = getMailer().kind;
  const health = await checkHealth(getDb, new Date(), {
    mailConfigured: (mail === "resend" || mail === "sink") && !!getSiteUrl(),
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
  });
  return NextResponse.json(health, {
    status: health.status === "down" ? 503 : 200,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
