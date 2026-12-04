"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseView } from "@/components/portal/warehouse-views";

export default function WarehouseOverviewPage() {
  return (
    <PortalShell title="Ringkasan Gudang" allowedRoles={["SUPER_ADMIN", "GUDANG"]}>
      <WarehouseView section="overview" />
    </PortalShell>
  );
}
