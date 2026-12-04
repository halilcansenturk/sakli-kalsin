import { adsConfig, adsTxt } from "@/lib/ads/config";

/** /ads.txt — yalnız reklam açık ve yayıncı kimliği tanımlıysa; aksi halde 404. */
export function GET() {
  const body = adsTxt(adsConfig());
  if (!body) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
