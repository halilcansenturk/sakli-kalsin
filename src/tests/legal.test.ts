import { describe, expect, it } from "vitest";
import { resolveCampaign } from "@/lib/campaign";
import { legalInfo } from "@/lib/legal/config";
import { legalDoc, type LegalSlug } from "@/lib/legal/content";
import { getDictionary } from "@/lib/i18n";

const c = resolveCampaign("new-year-2027", "test");
const SLUGS: LegalSlug[] = ["privacy", "terms", "community-guidelines", "contact"];
const text = (slug: LegalSlug, locale: "tr" | "en", info = legalInfo({})) => JSON.stringify(legalDoc(slug, locale, info, c.unlockAt, c.deleteAt));

describe("yasal metinler", () => {
  it("bilgi yoksa uydurmaz: açıkça 'yayından önce açıklanacak' yazar", () => {
    expect(legalInfo({})).toEqual({ controller: null, email: null, ads: false });
    expect(legalInfo({ SUPPORT_EMAIL: "geçersiz" }).email).toBeNull();
    expect(text("privacy", "tr")).toContain("[yayından önce açıklanacak]");
    expect(text("contact", "en")).toContain("[to be announced before launch]");
  });

  it("ortamdan gelen veri sorumlusu ve destek adresi tüm ilgili sayfalarda kullanılır", () => {
    const info = legalInfo({ LEGAL_CONTROLLER_NAME: "Örnek Sorumlu", SUPPORT_EMAIL: "destek@example.com" });
    for (const s of ["privacy", "contact"] as const) {
      for (const l of ["tr", "en"] as const) {
        const t = text(s, l, info);
        expect(t).toContain("Örnek Sorumlu");
        expect(t).toContain("destek@example.com");
        expect(t).not.toMatch(/yayından önce|before launch/);
      }
    }
  });

  it("tarihler ve kararlar kampanya yapılandırmasıyla aynı: açılış 1 Ocak, silme 31 Mart sonu, 90 gün, 16 yaş", () => {
    const tr = text("privacy", "tr");
    expect(tr).toContain("1 Ocak 2027");
    expect(tr).toContain("31 Mart 2027");
    expect(tr).toContain("90 gün");
    expect(tr).toContain("16 yaşından küçükler");
    const en = text("privacy", "en");
    expect(en).toContain("31 March 2027");
    expect(text("terms", "tr")).toContain("en az 16 yaşında");
    expect(text("terms", "en")).toContain("at least 16");
  });

  it("her sayfanın iki dilde de aynı sayıda bölümü var; çerez listesi koddaki çerezlerle uyumlu", () => {
    for (const s of SLUGS) {
      const a = legalDoc(s, "tr", legalInfo({}), c.unlockAt, c.deleteAt);
      const b = legalDoc(s, "en", legalInfo({}), c.unlockAt, c.deleteAt);
      expect(a.sections.length).toBe(b.sections.length);
    }
    for (const name of ["sk_v", "sk_o_", "sk_e_", "sk_h"]) {
      expect(text("privacy", "tr")).toContain(name);
      expect(text("privacy", "en")).toContain(name);
    }
  });

  it("metinde geçen arayüz etiketleri gerçek düğme adlarıyla aynı", () => {
    for (const l of ["tr", "en"] as const) {
      const d = getDictionary(l);
      const contact = text("contact", l);
      expect(contact).toContain(d.owner.deleteBox);
      expect(contact).toContain(d.exportZip.bookButton);
      expect(contact).toContain(d.exportZip.zipButton);
      expect(contact).toContain(d.owner.report.open);
    }
  });
});
