"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { FloorRead } from "@/lib/types";
import { ArrowLeft, Building2, Save, Trash2 } from "lucide-react";

export default function SuperAdminEditFloorPage() {
  const router = useRouter();
  const params = useParams();
  const floorId = params?.id as string;

  const [floor, setFloor] = useState<FloorRead | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (floorId) {
      apiFetch<FloorRead>(`/admin/floors/${floorId}`)
        .then((data) => {
          setFloor(data);
          setName(data.name);
          setSlug(data.slug ?? "");
          setDescription(data.description ?? "");
          setSortOrder(data.sort_order);
          setIsActive(data.is_active);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [floorId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch<FloorRead>(`/admin/floors/${floorId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name,
          slug: slug || undefined,
          description: description || undefined,
          sort_order: sortOrder,
          is_active: isActive,
        }),
      });
      router.push("/super-admin/floors");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update floor");
    }
  };

  const handleDeactivate = async () => {
    try {
      await apiFetch<FloorRead>(`/admin/floors/${floorId}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: false }),
      });
      router.push("/super-admin/floors");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate floor");
    }
  };

  if (loading) {
    return <p className="text-muted-foreground">Loading...</p>;
  }

  if (error) {
    return (
      <div>
        <p className="text-red-500">Error: {error}</p>
        <Link href="/super-admin/floors" className="text-primary hover:text-primary/80">
          Back to floors
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/super-admin/floors" className="text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold">Edit Floor</h2>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Floor Name *</label>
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
          <label className="block text-sm font-medium mb-1">Sort Order</label>
          <input
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(parseInt(e.target.value) || 0)}
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4"
            />
            <span className="text-sm font-medium">Floor is active</span>
          </label>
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
            href="/super-admin/floors"
            className="px-6 py-2 rounded-md border border-border hover:bg-muted"
          >
            Cancel
          </Link>
          {floor?.is_active && (
            <button
              type="button"
              onClick={handleDeactivate}
              className="px-6 py-2 rounded-md bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Deactivate Floor
            </button>
          )}
        </div>
      </form>
    </div>
  );
}