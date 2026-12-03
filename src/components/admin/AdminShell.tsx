import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requestContext, type Ctx } from "@/lib/server/context";
import { adminFromSession, hasRole, type Admin, type Role } from "@/lib/server/admin/auth";
import { adminCookie, readCookie } from "@/lib/server/http";
import { LogoutButton } from "./AdminClient";

const NAV: { href: string; label: string; role: Role }[] = [
  { href: "/admin", label: "Özet", role: "viewer" },
  { href: "/admin/reports", label: "Şikâyetler", role: "moderator" },
  { href: "/admin/boxes", label: "Kutular", role: "moderator" },
  { href: "/admin/admins", label: "Yöneticiler", role: "super_admin" },
  { href: "/admin/audit", label: "İşlem geçmişi", role: "super_admin" },
];

/** Oturum + rol kontrolü (sunucuda). Oturum yoksa girişe, rol yetmezse özete yönlendirir. */
export async function withAdmin(min: Role, render: (ctx: Ctx, admin: Admin) => Promise<ReactNode> | ReactNode) {
  const ctx = await requestContext();
  const admin = await adminFromSession(ctx, await readCookie(adminCookie()));
  if (!admin) redirect("/admin/login");
  if (!hasRole(admin, min)) redirect("/admin");
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Yönetim" className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
        {NAV.filter((n) => hasRole(admin, n.role)).map((n) => (
          <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm font-semibold text-cream hover:bg-raised">
            {n.label}
          </Link>
        ))}
        <span className="ml-auto text-xs text-muted">
          {admin.email} · {admin.role}
        </span>
        <LogoutButton />
      </nav>
      {await render(ctx, admin)}
    </div>
  );
}
