"use client";

import { RoleGuard } from "@/components/role-guard";
import { AdminShell, STORE_ADMIN_NAV_ITEMS } from "@/components/admin-shell";
import { ReactNode } from "react";

export default function StoreAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RoleGuard allowed={["store_manager", "owner"]}>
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