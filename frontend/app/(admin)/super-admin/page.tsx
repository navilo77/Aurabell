"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { ProductRead, StoreRead } from "@/lib/types";
import { ProductCard } from "@/components/product-card";

export default function SuperAdminPage() {
  const [products, setProducts] = useState<ProductRead[]>([]);
  const [stores, setStores] = useState<StoreRead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<ProductRead[]>("/admin/products"),
      apiFetch<StoreRead[]>("/stores"),
    ])
      .then(([productsData, storesData]) => {
        setProducts(productsData);
        setStores(storesData);
      })
      .catch(() => {
        setProducts([]);
        setStores([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const activeStores = stores.filter((s) => s.status === "active").length;

  return (
    <div>
      <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
      <p className="text-muted-foreground mb-6">Platform overview across all stores.</p>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-medium text-muted-foreground">Total Products</h3>
          <p className="mt-2 text-3xl font-bold text-primary">{products.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-medium text-muted-foreground">Total Stores</h3>
          <p className="mt-2 text-3xl font-bold text-primary">{stores.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-medium text-muted-foreground">Active Stores</h3>
          <p className="mt-2 text-3xl font-bold text-primary">{activeStores}</p>
        </div>
      </div>

      <h2 className="mt-8 text-xl font-semibold text-foreground">Recent Products</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : products.length > 0 ? (
          products.slice(0, 6).map((product) => (
            <ProductCard key={product.id} product={product} storeName="Store" />
          ))
        ) : (
          <p className="text-muted-foreground">No products in the catalog yet.</p>
        )}
      </div>
    </div>
  );
}