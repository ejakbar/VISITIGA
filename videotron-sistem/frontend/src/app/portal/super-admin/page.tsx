"use client";

import { AdminOverviewDashboard } from "@/components/portal/admin-overview-dashboard";
import { PortalShell } from "@/components/portal/portal-shell";

export default function SuperAdminPortalPage() {
  return (
    <PortalShell title="Dashboard Super Admin" allowedRoles={["SUPER_ADMIN"]}>
      <AdminOverviewDashboard />
    </PortalShell>
  );
}
