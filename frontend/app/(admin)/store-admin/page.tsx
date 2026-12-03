"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useStoreContext } from "@/hooks/use-store-context";
import { AdminDashboardStats } from "@/lib/types";
import { LayoutDashboard, Package, ShoppingBag, TrendingUp, Users, DollarSign } from "lucide-react";
import Link from "next/link";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: string;
  href?: string;
}

function StatCard({ label, value, icon, trend, href }: StatCardProps) {
  return (
    <Link
      href={href || "#"}
      className="rounded-lg border border-border bg-card p-6 hover:bg-accent/50 transition-colors"
    >
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
          <p className="text-3xl font-bold text-primary mt-2">{value}</p>
          {trend && <p className="text-sm text-green-600 mt-1">{trend}</p>}
        </div>
        <div className="text-muted-foreground/50">{icon}</div>
      </div>
    </Link>
  );
}

export default function StoreAdminPage() {
  const { store, loading: contextLoading, error: contextError } = useStoreContext();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!store) return;

    const fetchStats = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<AdminDashboardStats>(`/admin/dashboard?store_id=${store.id}`);
        setStats(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard stats");
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [store]);

  if (contextLoading || loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingState label="Loading dashboard..." fullscreen={false} />
      </div>
    );
  }

  if (contextError) {
    return (
      <ErrorState title="Failed to load store context" message={contextError} onRetry={() => window.location.reload()} />
    );
  }

  if (!store) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">No store assigned to your account.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Dashboard</h2>
        <p className="text-muted-foreground">Welcome back! Here&apos;s an overview of {store.name}.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <StatCard
          label="Total Products"
          value={stats?.total_products || 0}
          icon={<Package className="h-8 w-8" />}
          href="/store-admin/products"
        />
        <StatCard
          label="Active Products"
          value={stats?.active_products || 0}
          icon={<Package className="h-8 w-8" />}
          href="/store-admin/products"
        />
        <StatCard
          label="Total Orders"
          value={stats?.total_orders || 0}
          icon={<ShoppingBag className="h-8 w-8" />}
          href="/store-admin/orders"
        />
        <StatCard
          label="Pending Orders"
          value={stats?.pending_orders || 0}
          icon={<TrendingUp className="h-8 w-8" />}
          href="/store-admin/orders"
        />
        <StatCard
          label="Total Revenue"
          value={`BDT ${stats?.total_revenue?.toLocaleString() || "0"}`}
          icon={<DollarSign className="h-8 w-8" />}
        />
        <StatCard
          label="Total Customers"
          value={stats?.total_users || 0}
          icon={<Users className="h-8 w-8" />}
        />
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
        <div className="flex flex-wrap gap-4">
          <Link
            href="/store-admin/products/new"
            className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
          >
            + Add Product
          </Link>
          <Link
            href="/store-admin/orders"
            className="px-4 py-2 rounded-md border border-input bg-background hover:bg-accent"
          >
            View Orders
          </Link>
          <Link
            href="/store-admin/settings"
            className="px-4 py-2 rounded-md border border-input bg-background hover:bg-accent"
          >
            Store Settings
          </Link>
        </div>
      </div>
    </div>
  );
}