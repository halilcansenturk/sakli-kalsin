import { Suspense } from "react";
import { withAdmin } from "@/components/admin/AdminShell";
import { ReportsQueue } from "@/components/admin/ReportsQueue";

export default function Page() {
  return (
    <Suspense fallback={<p role="status" className="text-muted">Yükleniyor…</p>}>
      {withAdmin("moderator", () => <ReportsQueue />)}
    </Suspense>
  );
}
