"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { ProductRead, PaginatedResponse } from "@/lib/types";
import { useStoreContext } from "@/hooks/use-store-context";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";

export default function StoreAdminProductsPage() {
  const { store, loading: contextLoading, error: contextError } = useStoreContext();
  const [products, setProducts] = useState<ProductRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });

  useEffect(() => {
    if (!store) return;

    const fetchProducts = async () => {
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
    };

    fetchProducts();
  }, [store, pagination.page]);

  if (contextLoading || loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (contextError) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">{contextError}</p>
      </div>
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
          + Add Product
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500 bg-red-500/10 p-4 text-red-500">
          {error}
        </div>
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
        <div className="rounded-lg border border-border bg-card p-12 text-center">
          <p className="text-muted-foreground">No products yet. Create your first product!</p>
          <Link
            href="/store-admin/products/new"
            className="mt-4 inline-flex items-center justify-center px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
          >
            + Add Product
          </Link>
        </div>
      )}
    </div>
  );
}