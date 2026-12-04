"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseView } from "@/components/portal/warehouse-views";

export default function WarehouseMovementsPage() {
  return (
    <PortalShell title="Mutasi Stok" allowedRoles={["SUPER_ADMIN", "GUDANG"]}>
      <WarehouseView section="movements" />
    </PortalShell>
  );
}
