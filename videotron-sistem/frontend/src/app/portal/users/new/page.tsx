"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { UserFormView } from "@/components/portal/user-form-view";

export default function NewUserPage() {
  return (
    <PortalShell title="Tambah Akun Staf" allowedRoles={["SUPER_ADMIN"]}>
      <UserFormView />
    </PortalShell>
  );
}
