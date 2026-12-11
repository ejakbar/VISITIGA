"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseUnitsView } from "@/components/portal/warehouse-units-view";

export default function WarehouseUnitsPage() {
  return (
    <PortalShell
      title="Barcode & Unit Fisik"
      allowedRoles={["SUPER_ADMIN", "GUDANG"]}
    >
      <WarehouseUnitsView />
    </PortalShell>
  );
}
