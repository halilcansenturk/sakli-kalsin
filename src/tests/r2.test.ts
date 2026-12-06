// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkEnv } from "../../scripts/env-rules.mjs";
import { createR2Storage, presignUrl } from "@/lib/server/r2";
import { r2Env } from "@/lib/server/storage";

describe("AWS SigV4 imzalı adres", () => {
  it("AWS'nin belgelenmiş örneğini birebir üretir (GET, 86400 sn)", () => {
    // https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html (örnek anahtarlar, gerçek değil)
    const url = presignUrl({
      method: "GET",
      host: "examplebucket.s3.amazonaws.com",
      path: "/test.txt",
      region: "us-east-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      expiresSeconds: 86400,
      now: new Date("2013-05-24T00:00:00Z"),
    });
    expect(url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });
});

type Call = { url: string; method: string; headers: Record<string, string>; body?: Uint8Array };

function fakeR2(responses: (call: Call) => Response) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(Object.entries((init?.headers as Record<string, string>) ?? {})),
      body: init?.body as Uint8Array | undefined,
    };
    calls.push(call);
    return responses(call);
  }) as typeof fetch;
  const assertPath = (p: string) => {
    if (!/^(staging|media)\/[A-Za-z0-9/_.-]{10,250}$/.test(p) || p.includes("..")) throw new Error("bad_object_path");
  };
  const storage = createR2Storage(
    {
      accountId: "0123456789abcdef0123456789abcdef",
      accessKeyId: "test-access-key",
      secretAccessKey: "test-secret-key",
      bucket: "memory-media",
      fetch: fetchImpl,
      now: () => new Date("2027-01-01T00:00:00Z"),
    },
    assertPath,
  );
  return { storage, calls };
}

const q = (url: string) => new URL(url).searchParams;

describe("R2 deposu", () => {
  it("tarayıcı yükleme adresi tek nesneye, içerik türüne ve boyuna imzalıdır", async () => {
    const { storage } = fakeR2(() => new Response(null));
    const t = await storage.createUploadTarget("staging/kutu-1234/yetki-5678", "audio/webm", "intent", 12345);
    const u = new URL(t.url);
    expect(u.origin).toBe("https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com");
    expect(u.pathname).toBe("/memory-media/staging/kutu-1234/yetki-5678");
    expect(q(t.url).get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(q(t.url).get("X-Amz-Credential")).toBe("test-access-key/20270101/auto/s3/aws4_request");
    expect(t.headers).toEqual({ "content-type": "audio/webm" });
    expect(JSON.stringify(t)).not.toContain("test-secret-key");
    // Boy farklıysa imza farklıdır: aynı adresle başka boyda dosya gönderilemez.
    const other = await storage.createUploadTarget("staging/kutu-1234/yetki-5678", "audio/webm", "intent", 12346);
    expect(q(other.url).get("X-Amz-Signature")).not.toBe(q(t.url).get("X-Amz-Signature"));
    await expect(storage.createUploadTarget("staging/kutu-1234/yetki-5678", "audio/webm", "intent", 0)).rejects.toThrow();
    await expect(storage.createUploadTarget("../dışarı/dosya-123456", "audio/webm", "intent", 10)).rejects.toThrow("bad_object_path");
  });

  it("okuma: 200 → içerik, 404 → null, diğer hata → istisna", async () => {
    const { storage, calls } = fakeR2((c) =>
      c.url.includes("/yok-")
        ? new Response(null, { status: 404 })
        : c.url.includes("/bozuk-")
          ? new Response(null, { status: 500 })
          : new Response("ses verisi"),
    );
    expect((await storage.get("media/kutu-1234/var-dosya.webm"))?.toString()).toBe("ses verisi");
    expect(await storage.get("media/kutu-1234/yok-dosya.webm")).toBeNull();
    await expect(storage.get("media/kutu-1234/bozuk-dosya.webm")).rejects.toThrow("storage_get_failed:500");
    expect(calls.every((c) => c.method === "GET" && q(c.url).get("X-Amz-Expires") === "60")).toBe(true);
  });

  it("yazma ve silme imzalı isteklerle yapılır; olmayan nesneyi silmek hata değildir", async () => {
    const { storage, calls } = fakeR2((c) => new Response(null, { status: c.url.includes("/yok-") ? 404 : c.method === "PUT" ? 200 : 204 }));
    await storage.put("media/kutu-1234/foto-dosya.jpg", Buffer.from("jpeg"), "image/jpeg");
    expect(calls[0].method).toBe("PUT");
    expect(calls[0].headers["content-type"]).toBe("image/jpeg");
    expect(q(calls[0].url).get("X-Amz-SignedHeaders")).toBe("content-type;host");
    expect(Buffer.from(calls[0].body!).toString()).toBe("jpeg");
    await storage.remove(["media/kutu-1234/foto-dosya.jpg", "media/kutu-1234/yok-dosya.jpg"]);
    expect(calls.slice(1).map((c) => c.method)).toEqual(["DELETE", "DELETE"]);
  });

  it("kutu sahibinin okuma adresi istenen süre kadar geçerlidir", async () => {
    const { storage, calls } = fakeR2(() => new Response(null));
    const url = await storage.signedReadUrl!("media/kutu-1234/foto-dosya.jpg", "image/jpeg", 120);
    expect(q(url!).get("X-Amz-Expires")).toBe("120");
    expect(q(url!).get("X-Amz-SignedHeaders")).toBe("host");
    expect(calls).toHaveLength(0);
  });
});

describe("R2 ayarı", () => {
  const R2 = { R2_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s" };

  it("üç değişken birden varsa R2 seçilir; kova adı varsayılan memory-media", () => {
    expect(r2Env(R2)).toEqual({ accountId: R2.R2_ACCOUNT_ID, accessKeyId: "k", secretAccessKey: "s", bucket: "memory-media" });
    expect(r2Env({ ...R2, R2_BUCKET: "baska-kova" })?.bucket).toBe("baska-kova");
    expect(r2Env({ R2_ACCOUNT_ID: R2.R2_ACCOUNT_ID, R2_ACCESS_KEY_ID: "k" })).toBeNull();
    expect(r2Env({})).toBeNull();
  });

  it("ortam denetimi: R2 varsa Supabase Storage istenmez; yarım R2 ayarı hatadır", () => {
    const storageErrors = (env: Record<string, string>) =>
      checkEnv(env)
        .filter((f) => f.level === "error" && /^(R2_|SUPABASE_)/.test(f.name))
        .map((f) => f.name);
    expect(storageErrors(R2)).toEqual([]);
    expect(storageErrors({ R2_ACCOUNT_ID: R2.R2_ACCOUNT_ID })).toEqual(["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]);
    expect(storageErrors({})).toEqual(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
    expect(storageErrors({ ...R2, R2_BUCKET: "Kötü_Ad" })).toEqual(["R2_BUCKET"]);
  });
});
