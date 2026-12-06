"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { StoreRead } from "@/lib/types";
import { fetchFloorsForAssignment, AssignableFloor } from "@/lib/stores";
import { ArrowLeft, Plus, Building2, Save } from "lucide-react";

export default function SuperAdminCreateStorePage() {
  const router = useRouter();
  const [floors, setFloors] = useState<AssignableFloor[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("");
  const [status, setStatus] = useState("active");
  const [floorId, setFloorId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [floorsLoading, setFloorsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchFloorsForAssignment()
      .then((fs) => {
        setFloors(fs);
        if (fs.length > 0 && !floorId) {
          setFloorId(fs[0].id);
        }
      })
      .catch(() => setFloors([]))
      .finally(() => setFloorsLoading(false));
  }, [floorId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await apiFetch<StoreRead>("/stores", {
        method: "POST",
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
      setError(err instanceof Error ? err.message : "Failed to create store");
    } finally {
      setLoading(false);
    }
  };

  if (floorsLoading) {
    return <p className="text-muted-foreground">Loading floors...</p>;
  }

  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/super-admin/stores"
          className="text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold">Create Store</h2>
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
            placeholder="e.g., TechZone"
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="e.g., techzone"
            className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <p className="text-sm text-muted-foreground mt-1">
            Auto-generated from name if left blank
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe this store..."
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
            placeholder="https://example.com/logo.png"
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
              className="w-full px-4 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {floors.map((floor) => (
                <option key={floor.id} value={floor.id}>
                  {floor.name} ({floor.slug})
                </option>
              ))}
              {floors.length === 0 && <option value="" disabled>No floors available</option>}
            </select>
            <p className="text-xs text-muted-foreground mt-1">
              Floor is required — every store must belong to a floor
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
            disabled={loading}
            className="px-6 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            {loading ? "Creating..." : "Create Store"}
          </button>
          <Link
            href="/super-admin/stores"
            className="px-6 py-2 rounded-md border border-border hover:bg-muted"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}