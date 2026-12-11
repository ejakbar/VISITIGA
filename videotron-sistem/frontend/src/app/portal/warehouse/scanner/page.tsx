"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { WarehouseScannerView } from "@/components/portal/warehouse-scanner-view";

export default function WarehouseScannerPage() {
  return (
    <PortalShell
      title="Packing & Scan Project"
      allowedRoles={["SUPER_ADMIN", "GUDANG"]}
    >
      <WarehouseScannerView />
    </PortalShell>
  );
}
