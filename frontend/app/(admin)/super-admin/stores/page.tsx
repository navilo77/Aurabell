"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { StoreRead } from "@/lib/types";
import Link from "next/link";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Plus } from "lucide-react";

export default function SuperAdminStoresPage() {
  const [stores, setStores] = useState<StoreRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<StoreRead[]>("/stores")
      .then((data) => setStores(data))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load stores"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">Manage Stores</h2>
        <Link
          href="/super-admin/stores/new"
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
        >
          + Create Store
        </Link>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <LoadingState label="Loading stores..." fullscreen={false} />
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load stores"
            message={error}
            onRetry={() => window.location.reload()}
          />
        ) : stores.length > 0 ? (
          <div>
            {stores.map((store) => (
              <div key={store.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">{store.name}</h3>
                    <p className="text-sm text-muted-foreground">{store.slug}</p>
                    {store.floor_id ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 mt-1">
                        Floor: {store.floor_id}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-500/10 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300 mt-1">
                        Unassigned
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/super-admin/stores/${store.id}/edit`}
                      className="text-sm text-primary hover:text-primary/80"
                    >
                      Edit
                    </Link>
                    <Link
                      href={`/super-admin/stores/${store.id}`}
                      className="text-sm text-muted-foreground hover:text-primary"
                    >
                      View
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Plus className="h-7 w-7" />}
            title="No stores yet"
            description="Create your first store!"
            actionLabel="+ Create Store"
            actionHref="/super-admin/stores/new"
          />
        )}
      </div>
    </div>
  );
}