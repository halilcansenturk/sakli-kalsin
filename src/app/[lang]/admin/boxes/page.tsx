import { Suspense } from "react";
import { withAdmin } from "@/components/admin/AdminShell";
import { BoxesAdmin } from "@/components/admin/BoxesAdmin";
import { hasRole } from "@/lib/server/admin/auth";

export default function Page() {
  return (
    <Suspense fallback={<p role="status" className="text-muted">Yükleniyor…</p>}>
      {withAdmin("moderator", (_ctx, admin) => <BoxesAdmin canDelete={hasRole(admin, "super_admin")} />)}
    </Suspense>
  );
}
