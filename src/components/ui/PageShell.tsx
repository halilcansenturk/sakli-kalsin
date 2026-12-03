import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

export function PageShell({
  homeLabel,
  children,
  width = "narrow",
  banner,
}: {
  homeLabel: string;
  children: ReactNode;
  width?: "narrow" | "wide";
  banner?: ReactNode;
}) {
  return (
    <>
      {banner}
      <SiteHeader homeLabel={homeLabel} />
      <main
        id="main"
        className={`mx-auto w-full flex-1 px-4 pb-16 pt-4 sm:px-6 ${width === "narrow" ? "max-w-xl" : "max-w-5xl"}`}
      >
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6 ${className}`}>{children}</div>
  );
}
