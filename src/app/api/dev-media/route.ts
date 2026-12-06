import type { NextRequest } from "next/server";
import { AppError } from "@/lib/server/errors";
import { handle } from "@/lib/server/http";
import { mediaResponse } from "@/lib/server/media-response";
import { getStorage, type LocalStorage } from "@/lib/server/storage";

/**
 * GET /api/dev-media?p&m&e&s — YALNIZ GELİŞTİRME: yerel deponun, Supabase imzalı okuma adresinin
 * taklidi. Production'da depo Supabase'dir ve bu uç her zaman 404 döner.
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const storage = await getStorage();
    if (storage.kind !== "local") throw new AppError("not_found");
    const q = req.nextUrl.searchParams;
    const p = q.get("p") ?? "";
    const m = q.get("m") ?? "";
    const data = await (storage as LocalStorage).readSigned(p, m, Number(q.get("e")), q.get("s") ?? "", Date.now()).catch(() => null);
    if (!data) throw new AppError("not_found");
    return mediaResponse(req, data, m);
  });
}
