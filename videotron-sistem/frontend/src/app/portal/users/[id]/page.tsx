"use client";

import { useParams } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { UserFormView } from "@/components/portal/user-form-view";

export default function EditUserPage() {
  const params = useParams<{ id: string }>();
  const userId = typeof params?.id === "string" ? params.id : undefined;

  return (
    <PortalShell title="Edit Akun Staf" allowedRoles={["SUPER_ADMIN"]}>
      <UserFormView userId={userId} />
    </PortalShell>
  );
}
