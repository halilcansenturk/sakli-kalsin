import { Suspense } from "react";
import { withAdmin } from "@/components/admin/AdminShell";
import { AuditLog } from "@/components/admin/AdminsAdmin";

export default function Page() {
  return (
    <Suspense fallback={<p role="status" className="text-muted">Yükleniyor…</p>}>
      {withAdmin("super_admin", () => <AuditLog />)}
    </Suspense>
  );
}
