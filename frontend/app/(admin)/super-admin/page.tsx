"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { AdminDashboardStats, FloorRead } from "@/lib/types";
import { ProductCard } from "@/components/product-card";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Package, Users, Store, Building2, ShoppingBag } from "lucide-react";

const DASHBOARD_CARDS: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  trend?: string;
}[] = [];

export default function SuperAdminPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [products, setProducts] = useState<Array<{ id: string; name: string; slug: string; store_id: string; status: string; price?: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadDashboard = async () => {
      try {
        const [statsData, productsData] = await Promise.all([
          apiFetch<AdminDashboardStats>("/admin/dashboard"),
          apiFetch<any>("/admin/products?per_page=6"),
        ]);
        if (cancelled) return;
        setStats(statsData);
        const productsArray = productsData?.data ?? productsData ?? [];
        setProducts(productsArray);
      } catch {
        if (cancelled) return;
        setError("Failed to load dashboard data");
      } finally {
        if (cancelled) return;
        setLoading(false);
      }
    };
    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingState label="Loading dashboard..." fullscreen={false} />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Failed to load dashboard"
        message={error}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (!stats) {
    return (
      <div className="flex items-center justify-center py-12">
        <EmptyState
          icon={<Package className="h-7 w-7" />}
          title="No dashboard data"
          description="Unable to load platform statistics."
        />
      </div>
    );
  }

  const activeStores = stats.active_stores ?? 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground mb-2">Platform overview across all stores.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Users</p>
              <p className="mt-1 text-3xl font-bold text-foreground">{stats.total_users}</p>
            </div>
            <div className="p-3 rounded-xl bg-blue-50/50 text-blue-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Stores</p>
              <p className="mt-1 text-3xl font-bold text-foreground">{stats.total_stores}</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50/50 text-indigo-600">
              <Store className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Active Stores</p>
              <p className="mt-1 text-3xl font-bold text-foreground">{activeStores}</p>
            </div>
            <div className="p-3 rounded-xl bg-green-50/50 text-green-600">
              <Building2 className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Products</p>
              <p className="mt-1 text-3xl font-bold text-foreground">{stats.total_products}</p>
            </div>
            <div className="p-3 rounded-xl bg-purple-50/50 text-purple-600">
              <Package className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Pending Orders</p>
              <p className="mt-1 text-3xl font-bold text-foreground">{stats.pending_orders}</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50/50 text-amber-600">
              <ShoppingBag className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Revenue</p>
              <p className="mt-1 text-3xl font-bold text-foreground">{stats.total_revenue}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/50 text-emerald-600">
              <Store className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      <h2 className="text-xl font-semibold text-foreground">Recent Products</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.length > 0 ? (
          products.map((product) => (
            <ProductCard key={product.id} product={product as never} storeName="Store" />
          ))
        ) : (
          <EmptyState
            icon={<Package className="h-7 w-7" />}
            title="No products in catalog"
            description="Products will appear here once stores add them."
          />
        )}
      </div>
    </div>
  );
}