"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, Globe, Building2, UserCog } from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

export const SUPER_ADMIN_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/super-admin",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Manage Stores",
    href: "/super-admin/stores",
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "Users",
    href: "/super-admin/users",
    icon: <UserCog className="h-4 w-4" />,
  },
  {
    label: "Global Catalog",
    href: "/super-admin/catalog",
    icon: <Globe className="h-4 w-4" />,
  },
  {
    label: "Floors",
    href: "/super-admin/floors",
    icon: <Building2 className="h-4 w-4" />,
  },
];

export function SuperAdminNav({ navItems = SUPER_ADMIN_NAV_ITEMS }: { navItems?: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex-1 px-4 py-6 space-y-2">
      {navItems.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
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
  );
}