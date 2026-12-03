import type { Metadata } from "next";
import type { ReactNode } from "react";

// Yönetim sayfaları: indekslenmez, üçüncü taraf betik/analytics/reklam yok.
export const metadata: Metadata = { title: "Yönetim — Saklı Kalsın", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-6 sm:px-6">{children}</main>;
}
