"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseView } from "@/components/portal/warehouse-views";

export default function WarehouseOpnamePage() {
  return (
    <PortalShell title="Stock Opname" allowedRoles={["SUPER_ADMIN", "GUDANG"]}>
      <WarehouseView section="opname" />
    </PortalShell>
  );
}
