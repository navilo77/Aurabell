import { Header } from "@/components/header";
import { RoleGuard } from "@/components/role-guard";
import { SUPER_ADMIN_ROLES } from "@/lib/roles";
import { SuperAdminNav } from "@/components/super-admin-nav";

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard allowed={SUPER_ADMIN_ROLES}>
      <div className="min-h-screen bg-background">
        <Header title="Super Admin" />
        <div className="flex">
          <aside className="hidden lg:flex lg:w-64 flex-col border-r bg-background min-h-[calc(100vh-4rem)]">
            <div className="flex items-center px-4 py-4 border-b">
              <span className="font-bold text-primary">Super Admin</span>
            </div>
            <SuperAdminNav />
          </aside>
          <main className="flex-1 p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </RoleGuard>
  );
}