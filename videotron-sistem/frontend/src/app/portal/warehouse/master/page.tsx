"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseView } from "@/components/portal/warehouse-views";

export default function WarehouseMasterPage() {
  return (
    <PortalShell title="Master Barang (SKU)" allowedRoles={["SUPER_ADMIN", "GUDANG"]}>
      <WarehouseView section="master" />
    </PortalShell>
  );
}
