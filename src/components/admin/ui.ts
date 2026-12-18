/** Yönetici arayüzü sınıfları (sunucu ve istemci bileşenlerinde ortak; düz modül). */
export const aBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 font-semibold text-night disabled:opacity-60";
export const aBtnQuiet =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-raised px-4 font-semibold text-cream hover:bg-line disabled:opacity-60";
export const aBtnDanger =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-error/60 px-4 font-semibold text-error hover:bg-error/10 disabled:opacity-60";
export const aInput =
  "min-h-11 w-full rounded-xl border border-line bg-night px-3 text-cream placeholder:text-muted/70 focus:border-accent";
export const aCard = "rounded-2xl border border-line bg-surface p-4 sm:p-5";

const ERR: Record<string, string> = {
  unauthorized: "Giriş bilgileri hatalı ya da oturumun sona erdi.",
  forbidden: "Bu işlem için rolün yetmiyor.",
  too_many_requests: "Çok fazla deneme. Biraz bekle.",
  reauth_required: "Authenticator kodu hatalı ya da daha önce kullanıldı. Girişte kullandığın kod ikinci kez geçmez; uygulamada yeni kod çıkınca onu yaz.",
  not_found: "Bulunamadı ya da bağlantının süresi doldu.",
  network: "Bağlantı kurulamadı.",
};
const FIELD: Record<string, string> = {
  "password:tooShort": "Şifre en az 12 karakter olmalı.",
  "password:tooLong": "Şifre çok uzun.",
  "code:invalid": "Kod hatalı. Telefonundaki güncel 6 haneli kodu gir.",
  "email:invalid": "Geçerli bir e-posta adresi gir.",
  "email:exists": "Bu e-postayla bir yönetici zaten var.",
  "reason:required": "Kısa bir gerekçe yaz (en az 5 karakter).",
  "role:lastSuperAdmin": "Son süper yöneticinin rolü düşürülemez.",
  "disabled:lastSuperAdmin": "Son süper yönetici kapatılamaz.",
  "disabled:self": "Kendi hesabını kapatamazsın.",
  "decision:notQuarantined": "Bu hatıra karantinada değil.",
  "decision:alreadyDeleted": "Bu hatıra zaten silinmiş.",
  "status:closed": "Bu şikâyet kapanmış.",
  "senderName:required": "En az bir ölçüt gir: ad, gün, hatırladığı bir kelime/şarkı ya da tür.",
  "senderName:noMatch": "Bu ada benzeyen bir hatıra yok. Adını yazmamış olabilir: gün, kelime ya da tür ile dene.",
  "senderName:ambiguous": "Bu ada benzeyen birden çok hatıra var. Gün, kelime ya da tür de ekleyip tekrar dene.",
  "writtenOn:invalid": "Geçerli bir gün seç.",
  "keyword:tooShort": "Kelime en az 3 harf olmalı.",
  "kind:invalid": "Geçerli bir tür seç.",
  "match:none": "Bu ölçütlere uyan hatıra yok. Ölçütü gevşet (ör. yalnız tür ya da daha kısa bir kelime) ve yeni kodla tekrar dene.",
  "match:many": "Bu ölçütlere uyan birden çok hatıra var. Bir ölçüt daha ekleyip yeni kodla tekrar dene.",
};

export function adminError(code: string, fields?: Record<string, string>): string {
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      const m = FIELD[`${k}:${v}`];
      if (m) return m;
    }
  }
  return ERR[code] ?? "Bir sorun oluştu.";
}
