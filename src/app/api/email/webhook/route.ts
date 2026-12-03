import type { NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { normalizeEmail, suppressAddress } from "@/lib/server/email";
import { AppError } from "@/lib/server/errors";
import { handle, json } from "@/lib/server/http";
import { verifySvix } from "@/lib/server/webhook";

/**
 * POST /api/email/webhook — e-posta sağlayıcısı olayları (Resend).
 * Kalıcı geri dönme ve şikâyette adres bastırılır, hatırlatmalar kapatılır.
 * RESEND_WEBHOOK_SECRET yoksa uç kapalıdır. Olay gövdesi loglanmaz.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const secret = process.env.RESEND_WEBHOOK_SECRET;
    if (!secret) throw new AppError("not_found");
    const body = await req.text();
    if (body.length > 64 * 1024) throw new AppError("payload_too_large");
    const ok = verifySvix(
      secret,
      { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") },
      body,
      Date.now(),
    );
    if (!ok) throw new AppError("unauthorized");
    let event: { type?: unknown; data?: { to?: unknown; bounce?: { type?: unknown } } };
    try {
      event = JSON.parse(body);
    } catch {
      throw new AppError("invalid_input");
    }
    const reason =
      event.type === "email.complained"
        ? "complaint"
        : event.type === "email.bounced" && String(event.data?.bounce?.type ?? "").toLowerCase() !== "transient"
          ? "bounce"
          : null;
    if (reason) {
      const to = Array.isArray(event.data?.to) ? event.data.to : [event.data?.to];
      const ctx = await requestContext();
      for (const t of to) {
        const email = normalizeEmail(t);
        if (email) await suppressAddress(ctx, email, reason);
      }
    }
    return json({ ok: true });
  });
}
