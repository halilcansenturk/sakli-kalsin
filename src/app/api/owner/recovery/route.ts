import { after, type NextRequest } from "next/server";
import { requestContext } from "@/lib/server/context";
import { processOutbox, requestRecovery } from "@/lib/server/email";
import { assertSameOrigin, handle, json, readJson } from "@/lib/server/http";

/**
 * POST /api/owner/recovery — { email } veya { slug }. Yanıt her durumda aynıdır;
 * adres/kutu varlığı sızdırılmaz. Gönderim sınırlıdır (kutu başına saatte 3).
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const body = await readJson(req, 1024);
    const ctx = await requestContext();
    await requestRecovery(ctx, { email: body.email, slug: body.slug });
    after(() => processOutbox(ctx, 10).catch(() => {}));
    return json({ ok: true }, 202);
  });
}
