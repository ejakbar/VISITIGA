"use client";

import { AdminCmsServiceDashboard } from "@/components/portal/admin-cms-service-dashboard";
import { PortalShell } from "@/components/portal/portal-shell";

export default function AdminPortalPage() {
  return (
    <PortalShell title="Dashboard Admin" allowedRoles={["ADMIN"]}>
      <AdminCmsServiceDashboard />
    </PortalShell>
  );
}
