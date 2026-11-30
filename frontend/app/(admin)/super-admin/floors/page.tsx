"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { FloorRead } from "@/lib/types";
import { Plus, Edit, Building2, Power } from "lucide-react";

export default function SuperAdminFloorsPage() {
  const [floors, setFloors] = useState<FloorRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<any>("/admin/floors?format=v2")
      .then((result) => {
        const data = result?.data ?? result ?? [];
        setFloors(data);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleToggleActive = async (floor: FloorRead) => {
    setTogglingId(floor.id);
    try {
      const updated = await apiFetch<FloorRead>(`/admin/floors/${floor.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !floor.is_active }),
      });
      setFloors((prev) =>
        prev.map((f) =>
          f.id === floor.id ? { ...f, is_active: updated.is_active } : f
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update floor status");
    } finally {
      setTogglingId(null);
    }
  };

  if (loading) {
    return <p className="text-muted-foreground">Loading...</p>;
  }

  if (error) {
    return <p className="text-red-500">Error: {error}</p>;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold">Floor Management</h2>
        </div>
        <Link
          href="/super-admin/floors/new"
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Create Floor
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Floor</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Slug</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Sort Order</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Stores</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {floors.length > 0 ? (
              floors.map((floor) => (
                <tr key={floor.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <p className="font-medium">{floor.name}</p>
                    {floor.description && <p className="text-sm text-muted-foreground truncate max-w-xs">{floor.description}</p>}
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{floor.slug}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <span>{floor.sort_order}</span>
                      <Link
                        href={`/super-admin/floors/${floor.id}/edit`}
                        className="text-primary hover:text-primary/80"
                        title="Edit sort order"
                      >
                        <Edit className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleToggleActive(floor)}
                      disabled={togglingId === floor.id}
                      title={floor.is_active ? "Deactivate floor" : "Activate floor"}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors disabled:opacity-50 ${
                        floor.is_active
                          ? "bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-300 hover:bg-green-500/20"
                          : "bg-gray-500/10 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300 hover:bg-gray-500/20"
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      {floor.is_active ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{floor.store_count ?? 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/super-admin/floors/${floor.id}/edit`}
                        className="text-primary hover:text-primary/80"
                        title="Edit"
                      >
                        <Edit className="h-4 w-4" />
                      </Link>
                      <button
                        onClick={() => handleToggleActive(floor)}
                        disabled={togglingId === floor.id}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                        title={floor.is_active ? "Deactivate" : "Activate"}
                      >
                        {floor.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No floors yet. Create your first floor!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}