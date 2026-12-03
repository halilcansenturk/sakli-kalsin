import { NextResponse, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { unsubscribe } from "@/lib/server/email";
import { handle, json } from "@/lib/server/http";

/**
 * Tek tık abonelikten çıkma (RFC 8058). E-posta istemcisi farklı kökenden POST eder;
 * yetki imzalı bağlantıdadır (yalnız hatırlatmayı kapatabilir). GET hiçbir şeyi değiştirmez.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const p = req.nextUrl.searchParams;
    const ctx = await requestContext();
    await unsubscribe(ctx, p.get("b"), p.get("v"), p.get("s"));
    return json({ ok: true });
  });
}

export async function GET(req: NextRequest) {
  const url = new URL("/unsubscribe", req.url);
  url.search = req.nextUrl.search;
  return NextResponse.redirect(url, 303);
}
