"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseView } from "@/components/portal/warehouse-views";

export default function WarehouseReportsPage() {
  return (
    <PortalShell title="Laporan Bulanan" allowedRoles={["SUPER_ADMIN", "GUDANG"]}>
      <WarehouseView section="reports" />
    </PortalShell>
  );
}
