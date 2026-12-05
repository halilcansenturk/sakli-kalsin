import { describe, expect, it } from "vitest";
import { campaignPhase, countdownParts, isAcceptingSubmissions, isUnlocked, resolveCampaign } from "@/lib/campaign";

describe("kampanya zamanı", () => {
  const c = resolveCampaign("new-year-2027", "production");
  const unlock = Date.parse("2026-12-31T21:00:00.000Z");

  it("açılış 1 Ocak 2027 00.00 TSİ = 31 Aralık 21.00 UTC", () => {
    expect(c.unlockAt).toBe("2026-12-31T21:00:00.000Z");
    expect(c.timeZone).toBe("Europe/Istanbul");
  });

  it("T07: 1 ms önce kilitli, tam anda ve sonrasında açık", () => {
    expect(isUnlocked(c, unlock - 1)).toBe(false);
    expect(isUnlocked(c, unlock)).toBe(true);
    expect(isUnlocked(c, unlock + 1)).toBe(true);
  });

  it("gönderim kapanış anında durur", () => {
    expect(isAcceptingSubmissions(c, unlock - 1)).toBe(true);
    expect(isAcceptingSubmissions(c, unlock)).toBe(false);
  });

  it("dev-test kampanyası production'da reddedilir", () => {
    expect(() => resolveCampaign("dev-test", "production", "2026-12-04T00:00:00Z")).toThrow();
  });

  it("dev-test kampanyası geliştirmede açık tarih ister", () => {
    expect(() => resolveCampaign("dev-test", "development", undefined)).toThrow();
    expect(resolveCampaign("dev-test", "development", "2026-12-04T00:00:00Z").unlockAt).toBe("2026-12-04T00:00:00.000Z");
  });

  it("bilinmeyen anahtar hata verir", () => {
    expect(() => resolveCampaign("yok", "production")).toThrow();
  });

  it("geri sayım parçaları", () => {
    const p = countdownParts(unlock, unlock - (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000);
    expect(p).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5, done: false });
    expect(countdownParts(unlock, unlock + 5000).done).toBe(true);
  });

  it("aşama: kapanışa kadar toplama, sonra açık, saklama sonunda bitti (sınırlar dahil)", () => {
    const c = resolveCampaign("new-year-2027", "test");
    const close = Date.parse(c.submissionsCloseAt);
    const del = Date.parse(c.deleteAt);
    expect(campaignPhase(c, close - 1)).toBe("collecting");
    expect(campaignPhase(c, close)).toBe("opened");
    expect(campaignPhase(c, del - 1)).toBe("opened");
    expect(campaignPhase(c, del)).toBe("ended");
  });
});
