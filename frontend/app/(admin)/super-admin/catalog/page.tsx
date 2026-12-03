"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { ProductRead, StoreRead } from "@/lib/types";
import { ProductGrid } from "@/components/product-grid";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Package } from "lucide-react";

export default function SuperAdminCatalogPage() {
  const [products, setProducts] = useState<ProductRead[]>([]);
  const [stores, setStores] = useState<StoreRead[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<ProductRead[]>("/admin/products"),
      apiFetch<StoreRead[]>("/stores"),
    ])
      .then(([productsData, storesData]) => {
        setProducts(productsData);
        setStores(storesData);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load catalog");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingState label="Loading catalog..." fullscreen={false} />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Failed to load catalog"
        message={error}
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Global Catalog</h1>
        <p className="text-muted-foreground">View and manage all products across all stores</p>
      </div>
      {products.length > 0 ? (
        <ProductGrid
          products={products}
          stores={stores}
          selectedStoreId={selectedStoreId}
          onStoreSelect={setSelectedStoreId}
        />
      ) : (
        <EmptyState
          icon={<Package className="h-7 w-7" />}
          title="No products in catalog"
          description="Products will appear here once stores add them."
        />
      )}
    </div>
  );
}