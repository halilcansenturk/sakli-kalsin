/**
 * Mühür ve ortasına süzülüp konan kar tanesi. Dekoratiftir (aria-hidden).
 *
 * Görsel iki katmandır: kar tanesi silinmiş mühür (seal-blank) ve tek başına kar tanesi (seal-flake).
 * Kar tanesi yukarıdan sallanarak düşer, mühürün ortasına oturur ve hafifçe parlar.
 *
 * - `settle`: büyük mühür; kutu oluşturma, kilitli kutu, sahibin bekleme ve "hatıran mühürlendi" ekranları.
 * - `static`: başlıktaki küçük mühür; hareketsiz.
 *
 * Hareket azaltma tercihinde kar tanesi baştan yerinde durur (globals.css).
 */
type Props = { size: number; variant?: "settle" | "static"; className?: string };

export function SealSnow({ size, variant = "settle", className = "" }: Props) {
  return (
    <span
      aria-hidden="true"
      className={`sk-seal relative inline-block shrink-0 ${variant === "static" ? "sk-seal-static" : "sk-seal-settle"} ${className}`}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- küçük, sabit boyutlu dekoratif görsel */}
      <img src="/brand/seal-blank.webp" alt="" width={size} height={size} className="sk-seal-base block h-full w-full select-none" draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element -- mühürle aynı kare, üstüne biner */}
      <img src="/brand/seal-flake.webp" alt="" width={size} height={size} className="sk-seal-flake absolute inset-0 h-full w-full select-none" draggable={false} />
    </span>
  );
}
