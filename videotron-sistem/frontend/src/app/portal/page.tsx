"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { getRoleDashboardPath } from "@/lib/auth";

function PortalRoleRedirector() {
  const router = useRouter();
  const { user } = usePortalContext();

  useEffect(() => {
    router.replace(getRoleDashboardPath(user.role));
  }, [router, user.role]);

  return (
    <div className="py-16 text-center text-xs text-[#555d68]">
      Mengalihkan ke portal {user.role}...
    </div>
  );
}

export default function AuthenticatedPortalOverviewPage() {
  return (
    <PortalShell title="Dashboard">
      <PortalRoleRedirector />
    </PortalShell>
  );
}
