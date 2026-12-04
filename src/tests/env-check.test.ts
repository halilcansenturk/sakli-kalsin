import { describe, expect, it } from "vitest";
import { checkEnv } from "../../scripts/env-rules.mjs";

const s = (c: string) => c.repeat(40);

/** Uydurma ama biçimce geçerli tam production ortamı (gerçek anahtar değildir). */
const FULL: Record<string, string> = {
  NEXT_PUBLIC_SITE_URL: "https://ornek-alan.test",
  CAMPAIGN_KEY: "new-year-2027",
  DATABASE_URL: "postgresql://u:p@db.ornek.supabase.co:6543/postgres",
  OWNER_TOKEN_PEPPER: s("a"),
  SENDER_TOKEN_PEPPER: s("b"),
  SESSION_SECRET: s("c"),
  CRON_SECRET: s("d"),
  SUPABASE_URL: "https://ornek.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
  RESEND_API_KEY: "re_test",
  MAIL_FROM: "Saklı Kalsın <bildirim@ornek-alan.test>",
  RESEND_WEBHOOK_SECRET: "whsec_dGVzdA==",
  BOT_CHALLENGE_SECRET: "test-bot-secret",
  NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY: "test-site-key",
  LEGAL_CONTROLLER_NAME: "Örnek Sorumlu",
  SUPPORT_EMAIL: "destek@ornek-alan.test",
  YOUTUBE_API_KEY: "test-yt",
};

const names = (env: Record<string, string | undefined>, level: "error" | "warn", target?: "production" | "preview") =>
  checkEnv(env, { target })
    .filter((f) => f.level === level)
    .map((f) => f.name);

describe("production ortam denetimi", () => {
  it("eksiksiz ortamda hata ve uyarı yok", () => {
    expect(checkEnv(FULL)).toEqual([]);
  });

  it("boş ortamda zorunlu değişkenlerin hepsi hata", () => {
    const errs = names({}, "error");
    for (const n of [
      "NEXT_PUBLIC_SITE_URL", "DATABASE_URL", "OWNER_TOKEN_PEPPER", "SENDER_TOKEN_PEPPER", "SESSION_SECRET", "CRON_SECRET",
      "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY", "MAIL_FROM", "BOT_CHALLENGE_SECRET",
      "NEXT_PUBLIC_BOT_CHALLENGE_SITE_KEY", "LEGAL_CONTROLLER_NAME", "SUPPORT_EMAIL",
    ]) expect(errs).toContain(n);
  });

  it("çıktı hiçbir zaman değer içermez", () => {
    const env = { ...FULL, SESSION_SECRET: "kisa-gizli-deger", CRON_SECRET: FULL.OWNER_TOKEN_PEPPER };
    const text = JSON.stringify(checkEnv(env));
    expect(text).not.toContain("kisa-gizli-deger");
    expect(text).not.toContain(FULL.OWNER_TOKEN_PEPPER);
  });

  it("kısa ve tekrar kullanılan sırlar hata", () => {
    expect(names({ ...FULL, SESSION_SECRET: "x".repeat(31) }, "error")).toEqual(["SESSION_SECRET"]);
    expect(names({ ...FULL, CRON_SECRET: FULL.SESSION_SECRET }, "error")).toEqual(["CRON_SECRET"]);
  });

  it("site adresi https, kök ve yerel olmayan olmalı", () => {
    expect(names({ ...FULL, NEXT_PUBLIC_SITE_URL: "http://ornek-alan.test" }, "error")).toEqual(["NEXT_PUBLIC_SITE_URL"]);
    expect(names({ ...FULL, NEXT_PUBLIC_SITE_URL: "https://localhost" }, "error")).toContain("NEXT_PUBLIC_SITE_URL");
    expect(names({ ...FULL, NEXT_PUBLIC_SITE_URL: "https://ornek-alan.test/tr" }, "error")).toEqual(["NEXT_PUBLIC_SITE_URL"]);
    expect(names({ ...FULL, NEXT_PUBLIC_SITE_URL: "https://proje.vercel.app" }, "warn")).toContain("NEXT_PUBLIC_SITE_URL");
    expect(names({ ...FULL, NEXT_PUBLIC_SITE_URL: "https://proje.vercel.app" }, "warn", "preview")).not.toContain("NEXT_PUBLIC_SITE_URL");
  });

  it("dev-test kampanyası ve yerel veritabanı reddedilir", () => {
    expect(names({ ...FULL, CAMPAIGN_KEY: "dev-test" }, "error")).toEqual(["CAMPAIGN_KEY"]);
    expect(names({ ...FULL, DATABASE_URL: "postgres://u:p@localhost:5432/x" }, "error")).toEqual(["DATABASE_URL"]);
    expect(names({ ...FULL, DEV_CAMPAIGN_UNLOCK_AT: "2026-12-04T18:00:00Z" }, "warn")).toEqual(["DEV_CAMPAIGN_UNLOCK_AT"]);
  });

  it("gönderen alan adı site alan adıyla uyuşmazsa uyarı", () => {
    expect(names({ ...FULL, MAIL_FROM: "x@baska.test" }, "warn")).toEqual(["MAIL_FROM"]);
    expect(names({ ...FULL, MAIL_FROM: "bildirim@mail.ornek-alan.test" }, "warn")).toEqual([]);
  });

  it("reklam açıksa geçerli yayıncı ve slot kimliği gerekir", () => {
    expect(names({ ...FULL, ADS_ENABLED: "true" }, "error")).toEqual(["NEXT_PUBLIC_ADSENSE_CLIENT_ID", "NEXT_PUBLIC_ADSENSE_HOME_SLOT"]);
    const ok = { ...FULL, ADS_ENABLED: "true", NEXT_PUBLIC_ADSENSE_CLIENT_ID: "ca-pub-1234567890123456", NEXT_PUBLIC_ADSENSE_HOME_SLOT: "1234567890" };
    expect(names(ok, "error")).toEqual([]);
    expect(names(ok, "warn", "preview")).toEqual(["ADS_ENABLED"]);
  });

  it("NEXT_PUBLIC_ önekli sır adı hata; kurulum jetonu uyarı", () => {
    expect(names({ ...FULL, NEXT_PUBLIC_SESSION_SECRET: "x" }, "error")).toEqual(["NEXT_PUBLIC_SESSION_SECRET"]);
    expect(names({ ...FULL, ADMIN_BOOTSTRAP_TOKEN: s("e") }, "warn")).toEqual(["ADMIN_BOOTSTRAP_TOKEN"]);
  });
});
