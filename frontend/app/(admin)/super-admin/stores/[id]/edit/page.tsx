"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { StoreRead } from "@/lib/types";
import { fetchFloorsForAssignment, AssignableFloor } from "@/lib/stores";
import { ArrowLeft, Building2, Save, Trash2, Plus } from "lucide-react";

export default function SuperAdminEditStorePage() {
  const router = useRouter();
  const params = useParams();
  const storeId = params?.id as string;

  const [store, setStore] = useState<StoreRead | null>(null);
  const [floors, setFloors] = useState<AssignableFloor[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("");
  const [status, setStatus] = useState("active");
  const [floorId, setFloorId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [floorsLoading, setFloorsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!storeId) return;
    apiFetch<StoreRead>(`/stores/id/${storeId}`)
      .then((data) => {
        setStore(data);
        setName(data.name);
        setSlug(data.slug ?? "");
        setDescription(data.description ?? "");
        setLogoUrl(data.logo_url ?? "");
        setPrimaryColor(data.primary_color ?? "");
        setStatus(data.status);
        setFloorId(data.floor_id ?? null);
        // Fetch floors AFTER we know the current floor_id (preserve inactive assignment)
        return fetchFloorsForAssignment(data.floor_id ?? null);
      })
      .then((fl) => {
        setFloors(fl);
      })
      .catch((err) => setError(err.message))
      .finally(() => {
        setLoading(false);
        setFloorsLoading(false);
      });
  }, [storeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch<StoreRead>(`/stores/${storeId}`, {
        method: "PUT",
        body: JSON.stringify({
          name,
          slug: slug || undefined,
          description: description || undefined,
          logo_url: logoUrl || undefined,
          primary_color: primaryColor || undefined,
          status,
          floor_id: floorId,
        }),
      });
      router.push("/super-admin/stores");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update store");
    }
  };

  const handleDeactivate = async () => {
    try {
      await apiFetch<StoreRead>(`/stores/${storeId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "inactive" }),
      });
      router.push("/super-admin/stores");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate store");
    }
  };

  const handleActivate = async () => {
    try {
      await apiFetch<StoreRead>(`/stores/${storeId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "active" }),
      });
      router.push("/super-admin/stores");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate store");
    }
  };

  if (loading) {
    return <p className="text-muted-foreground">Loading...</p>;
  }

  if (error) {
    return (
      <div>
        <p className="text-red-500">Error: {error}</p>
        <Link href="/super-admin/stores" className="text-primary hover:text-primary/80">
          Back to stores
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/super-admin/stores" className="text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold">Edit Store</h2>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Store Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Logo URL</label>
          <input
            type="text"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Primary Color</label>
          <input
            type="color"
            value={primaryColor || "#3b82f6"}
            onChange={(e) => setPrimaryColor(e.target.value)}
            className="w-full h-10 rounded-md border border-border focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Floor Assignment *</label>
          <select
            required
            value={floorId ?? ""}
            onChange={(e) => setFloorId(e.target.value || null)}
            disabled={floorsLoading}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
          >
            {floors.map((floor) => (
              <option key={floor.id} value={floor.id}>
                {floor.name} ({floor.slug}){!floor.is_active ? " — inactive" : ""}
              </option>
            ))}
            {floors.length === 0 && <option value="" disabled>No floors available</option>}
          </select>
          <p className="text-xs text-muted-foreground mt-1">
            Floor is required. Inactive floor assignments remain visible.
          </p>
        </div>

        {error && (
          <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="px-6 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2"
          >
            <Save className="h-4 w-4" />
            Save Changes
          </button>
          <Link
            href="/super-admin/stores"
            className="px-6 py-2 rounded-md border border-border hover:bg-muted"
          >
            Cancel
          </Link>
          {status === "active" ? (
            <button
              type="button"
              onClick={handleDeactivate}
              className="px-6 py-2 rounded-md bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Deactivate Store
            </button>
          ) : (
            <button
              type="button"
              onClick={handleActivate}
              className="px-6 py-2 rounded-md bg-green-50 text-green-600 border border-green-200 hover:bg-green-100 flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Activate Store
            </button>
          )}
        </div>
      </form>
    </div>
  );
}