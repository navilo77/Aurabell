"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { LogOut, LayoutDashboard, Package, ShoppingBag, Settings } from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

interface AdminShellProps {
  title: string;
  description?: string;
  navItems: NavItem[];
  children: React.ReactNode;
  action?: React.ReactNode;
}

export function AdminShell({
  title,
  description,
  navItems,
  children,
  action,
}: AdminShellProps) {
  const pathname = usePathname();
  const { user, logout, isLoading } = useAuth();

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  const storeName = user?.store_ids?.[0] ? "Your Store" : "No Store Assigned";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-background sticky top-0 z-10">
        <div className="flex items-center justify-between px-4 py-4 lg:px-8">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-primary">{title}</h1>
            {description && (
              <span className="text-sm text-muted-foreground">{description}</span>
            )}
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground hidden sm:block">
              {storeName}
            </span>
            {action}
            <button
              onClick={handleLogout}
              disabled={isLoading}
              className="px-3 py-2 text-sm font-medium rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
            >
              <LogOut className="h-4 w-4 mr-1" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="hidden lg:flex lg:w-64 flex-col border-r bg-background min-h-[calc(100vh-72px)]">
          <div className="flex items-center justify-between px-4 py-4 border-b">
            <span className="font-bold text-primary">Aura Bell</span>
          </div>
          <nav className="flex-1 px-4 py-6 space-y-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-primary"
                  }`}
                >
                  <span className="h-5 w-5 shrink-0">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export const STORE_ADMIN_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/store-admin",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Products",
    href: "/store-admin/products",
    icon: <Package className="h-4 w-4" />,
  },
  {
    label: "Orders",
    href: "/store-admin/orders",
    icon: <ShoppingBag className="h-4 w-4" />,
  },
  {
    label: "Settings",
    href: "/store-admin/settings",
    icon: <Settings className="h-4 w-4" />,
  },
];