"use client";

import { MonthlyReportsView } from "@/components/portal/monthly-reports-view";
import { PortalShell } from "@/components/portal/portal-shell";

export default function ExecutiveMonthlyReportsPage() {
  return (
    <PortalShell
      title="Laporan Bulanan"
      allowedRoles={["SUPER_ADMIN", "ADMIN"]}
    >
      <MonthlyReportsView />
    </PortalShell>
  );
}
