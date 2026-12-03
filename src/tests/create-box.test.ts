import { describe, expect, it } from "vitest";
import { validateCreateBox } from "@/lib/validation/create-box";

describe("kutu oluşturma doğrulaması", () => {
  it("T01: isim var, e-posta boş → geçerli, e-posta null", () => {
    const r = validateCreateBox({ displayName: "  Deniz  ", email: "" });
    expect(r).toEqual({ ok: true, data: { displayName: "Deniz", email: null } });
  });

  it("T02: isim boş → nameRequired; boş e-posta hata değildir", () => {
    const r = validateCreateBox({ displayName: "   ", email: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.displayName).toBe("nameRequired");
      expect(r.errors.email).toBeUndefined();
    }
  });

  it("T02: geçersiz e-posta dolu → emailInvalid", () => {
    const r = validateCreateBox({ displayName: "Deniz", email: "deniz@" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.email).toBe("emailInvalid");
  });

  it("40 karakter sınırı (Türkçe karakterler tek sayılır)", () => {
    expect(validateCreateBox({ displayName: "ş".repeat(40), email: "" }).ok).toBe(true);
    const r = validateCreateBox({ displayName: "ş".repeat(41), email: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.displayName).toBe("nameTooLong");
  });

  it("e-posta küçük harfe çevrilir ve kırpılır", () => {
    const r = validateCreateBox({ displayName: "Deniz", email: "  Deniz@Example.COM " });
    expect(r.ok && r.data.email).toBe("deniz@example.com");
  });
});
