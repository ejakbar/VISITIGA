"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseOverviewDashboard } from "@/components/portal/warehouse-overview-dashboard";

export default function GudangPortalPage() {
  return (
    <PortalShell title="Dashboard Gudang" allowedRoles={["GUDANG"]}>
      <WarehouseOverviewDashboard />
    </PortalShell>
  );
}
