"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { OrderRead, PaginatedResponse } from "@/lib/types";
import { useStoreContext } from "@/hooks/use-store-context";
import { ShoppingBag, TrendingUp, Clock, CheckCircle, XCircle, Truck, Package } from "lucide-react";
import Link from "next/link";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";

const STATUS_BADGES: Record<string, { label: string; icon: React.ReactNode; className: string }> = {
  pending: { label: "Pending", icon: <Clock className="h-3 w-3" />, className: "bg-yellow-100 text-yellow-800" },
  confirmed: { label: "Confirmed", icon: <CheckCircle className="h-3 w-3" />, className: "bg-blue-100 text-blue-800" },
  processing: { label: "Processing", icon: <Package className="h-3 w-3" />, className: "bg-purple-100 text-purple-800" },
  shipped: { label: "Shipped", icon: <Truck className="h-3 w-3" />, className: "bg-indigo-100 text-indigo-800" },
  delivered: { label: "Delivered", icon: <CheckCircle className="h-3 w-3" />, className: "bg-green-100 text-green-800" },
  cancelled: { label: "Cancelled", icon: <XCircle className="h-3 w-3" />, className: "bg-red-100 text-red-800" },
};

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped"],
  shipped: ["delivered"],
};

function StatusBadge({ status }: { status: string }) {
  const badge = STATUS_BADGES[status] || { label: status, icon: null, className: "bg-gray-100 text-gray-800" };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${badge.className}`}>
      {badge.icon}
      {badge.label}
    </span>
  );
}

function StatusSelect({ orderId, currentStatus, onUpdate, disabled }: { orderId: string; currentStatus: string; onUpdate: (orderId: string, newStatus: string) => void; disabled?: boolean }) {
  const validNext = VALID_TRANSITIONS[currentStatus] || [];
  
  if (validNext.length === 0) {
    return <StatusBadge status={currentStatus} />;
  }

  return (
    <select
      defaultValue={currentStatus}
      onChange={(e) => onUpdate(orderId, e.target.value)}
      disabled={disabled}
      className="px-2 py-1 text-sm border border-input rounded-md bg-background"
    >
      <option value={currentStatus} disabled>
        {STATUS_BADGES[currentStatus]?.label || currentStatus}
      </option>
      {validNext.map((nextStatus) => (
        <option key={nextStatus} value={nextStatus}>
          {STATUS_BADGES[nextStatus]?.label || nextStatus}
        </option>
      ))}
    </select>
  );
}

export default function StoreAdminOrdersPage() {
  const { store, loading: contextLoading, error: contextError } = useStoreContext();
  const [orders, setOrders] = useState<OrderRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [updating, setUpdating] = useState<string | null>(null);

  useEffect(() => {
    if (!store) return;

    const fetchOrders = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          store_id: store.id,
          page: pagination.page.toString(),
          per_page: "20",
          format: "v2",
        });
        if (statusFilter !== "all") {
          params.append("status", statusFilter);
        }
        const data = await apiFetch<PaginatedResponse<OrderRead>>(`/admin/orders?${params.toString()}`);
        setOrders(data.data);
        setPagination({
          page: data.meta.page,
          total: data.meta.total,
          totalPages: data.meta.total_pages,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load orders");
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [store, pagination.page, statusFilter]);

  const handleStatusUpdate = async (orderId: string, newStatus: string) => {
    setUpdating(orderId);
    try {
      await apiFetch(`/admin/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      // Refresh orders
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId ? { ...order, order_status: newStatus } : order
        )
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update order status");
    } finally {
      setUpdating(null);
    }
  };

  if (contextLoading || loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingState label="Loading orders..." fullscreen={false} />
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Orders</h2>
          <p className="text-muted-foreground">Manage orders for {store.name}.</p>
        </div>
      </div>

      {error && (
        <ErrorState title="Failed to load orders" message={error} onRetry={() => window.location.reload()} />
      )}

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Order #</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Customer</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Date</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Total</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orders.length > 0 ? (
                orders.map((order) => (
                  <tr key={order.id} className="hover:bg-accent/50">
                    <td className="px-4 py-3 text-sm font-medium">
                      <Link href={`/store-admin/orders/${order.id}`} className="text-primary hover:underline">
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {order.delivery_address?.recipient_name || "Guest"}
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {new Date(order.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium">
                      BDT {order.grand_total.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={order.order_status} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusSelect
                        orderId={order.id}
                        currentStatus={order.order_status}
                        onUpdate={handleStatusUpdate}
                        disabled={updating === order.id}
                      />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    <EmptyState
                      icon={<ShoppingBag className="h-7 w-7" />}
                      title="No orders found"
                      description="Orders will appear here when customers make purchases."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-4 border-t border-border">
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
                className="px-3 py-1 text-sm border border-input rounded-md bg-background"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="processing">Processing</option>
                <option value="shipped">Shipped</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <span className="text-sm text-muted-foreground">
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                disabled={pagination.page === 1}
                className="px-4 py-1 text-sm rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
              >
                Previous
              </button>
              <button
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                disabled={pagination.page === pagination.totalPages}
                className="px-4 py-1 text-sm rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}