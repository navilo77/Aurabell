"use client";

import { RoleGuard } from "@/components/role-guard";
import { AdminShell, STORE_ADMIN_NAV_ITEMS } from "@/components/admin-shell";
import { STORE_ADMIN_ACCESS_ROLES } from "@/lib/roles";
import { ReactNode } from "react";

export default function StoreAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RoleGuard allowed={STORE_ADMIN_ACCESS_ROLES}>
      <AdminShell
        title="Store Admin"
        description="Manage your store"
        navItems={STORE_ADMIN_NAV_ITEMS}
      >
        {children}
      </AdminShell>
    </RoleGuard>
  );
}