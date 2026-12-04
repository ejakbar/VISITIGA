"use client";

import { PicCommandDashboard } from "@/components/portal/pic-command-dashboard";
import { PortalShell } from "@/components/portal/portal-shell";

export default function PicPortalPage() {
  return (
    <PortalShell title="Dashboard PIC NOC" allowedRoles={["PIC"]}>
      <PicCommandDashboard />
    </PortalShell>
  );
}
