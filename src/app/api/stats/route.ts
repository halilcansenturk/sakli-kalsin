import { NextResponse } from "next/server";

/**
 * Toplulaştırılmış canlı istatistikler (Bölüm 10.1).
 * Veritabanı Faz 2'de bağlanana kadar dürüstçe "kullanılamıyor" döner;
 * hiçbir koşulda tahmini veya örnek sayı üretilmez.
 */
export async function GET() {
  return NextResponse.json(
    { error: "stats_unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
