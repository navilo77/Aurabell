"use client";

import { useEffect, useState, useCallback } from "react";
import { apiFetch } from "@/lib/api";
import { ProductRead, PaginatedResponse } from "@/lib/types";
import { useStoreContext } from "@/hooks/use-store-context";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Plus } from "lucide-react";

export default function StoreAdminProductsPage() {
  const { store, loading: contextLoading, error: contextError } = useStoreContext();
  const [products, setProducts] = useState<ProductRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });

  const fetchProducts = useCallback(async () => {
    if (!store) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PaginatedResponse<ProductRead>>(
        `/admin/products?store_id=${store.id}&page=${pagination.page}&per_page=20&format=v2`
      );
      setProducts(data.data);
      setPagination({
        page: data.meta.page,
        total: data.meta.total,
        totalPages: data.meta.total_pages,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [store, pagination.page]);

  useEffect(() => {
    fetchProducts();
  }, [store, pagination.page, fetchProducts]);

  if (contextLoading || loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingState label="Loading products..." fullscreen={false} />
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
          <h2 className="text-2xl font-bold">Products</h2>
          <p className="text-muted-foreground">Manage your store&apos;s products.</p>
        </div>
        <Link
          href="/store-admin/products/new"
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="mr-2 h-4 w-4" />
          + Add Product
        </Link>
      </div>

      {error && (
        <ErrorState title="Failed to load products" message={error} onRetry={() => fetchProducts()} />
      )}

      {products.length > 0 ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                storeName={store.name}
              />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button
                onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                disabled={pagination.page === 1}
                className="px-4 py-2 rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                disabled={pagination.page === pagination.totalPages}
                className="px-4 py-2 rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon={<Plus className="h-7 w-7" />}
          title="No products yet"
          description="Create your first product!"
          actionLabel="+ Add Product"
          actionHref="/store-admin/products/new"
        />
      )}
    </div>
  );
}