"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { StoreRead, StoreUpdate } from "@/lib/types";
import { useStoreContext } from "@/hooks/use-store-context";
import { Loader2, Save, AlertCircle, CheckCircle } from "lucide-react";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";

export default function StoreAdminSettingsPage() {
  const { store, loading: contextLoading, error: contextError } = useStoreContext();
  const [formData, setFormData] = useState<StoreUpdate>({
    name: "",
    slug: "",
    description: "",
    logo_url: "",
    primary_color: "",
    status: "active",
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (store) {
      setFormData({
        name: store.name,
        slug: store.slug,
        description: store.description || "",
        logo_url: store.logo_url || "",
        primary_color: store.primary_color || "",
        status: store.status,
      });
    }
  }, [store]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;

    setLoading(true);
    setMessage(null);

    try {
      await apiFetch(`/stores/${store.id}`, {
        method: "PUT",
        body: JSON.stringify(formData),
      });
      setMessage({ type: "success", text: "Store settings updated successfully" });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to update store settings" });
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!store) return;

    setLoading(true);
    setMessage(null);

    try {
      await apiFetch(`/stores/${store.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      setFormData((prev) => ({ ...prev, status: newStatus }));
      setMessage({ type: "success", text: `Store status updated to ${newStatus}` });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to update store status" });
    } finally {
      setLoading(false);
    }
  };

  if (contextLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingState label="Loading store settings..." fullscreen={false} />
      </div>
    );
  }

  if (contextError || !store) {
    return (
      <ErrorState
        title="Failed to load store"
        message={contextError || "No store assigned to your account."}
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold">Store Settings</h2>
        <p className="text-muted-foreground">Manage your store&apos;s profile and settings.</p>
      </div>

      {message && message.type === "success" && (
        <div className="flex items-center gap-2 p-4 rounded-lg bg-green-500/10 border border-green-500 text-green-500">
          <CheckCircle className="h-5 w-5" />
          <span>{message.text}</span>
        </div>
      )}

      {message && message.type === "error" && (
        <ErrorState title="Error" message={message.text} onRetry={() => setMessage(null)} retryLabel="Dismiss" />
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-lg border border-border bg-card p-6 space-y-6">
          <h3 className="text-lg font-semibold">Store Profile</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-muted-foreground mb-1">
                Store Name
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-md border border-input bg-background"
                required
              />
            </div>

            <div>
              <label htmlFor="slug" className="block text-sm font-medium text-muted-foreground mb-1">
                Slug (URL)
              </label>
              <input
                type="text"
                id="slug"
                name="slug"
                value={formData.slug}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-md border border-input bg-background"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-medium text-muted-foreground mb-1">
              Description
            </label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={4}
              className="w-full px-3 py-2 rounded-md border border-input bg-background"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="logo_url" className="block text-sm font-medium text-muted-foreground mb-1">
                Logo URL
              </label>
              <input
                type="url"
                id="logo_url"
                name="logo_url"
                value={formData.logo_url}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-md border border-input bg-background"
              />
            </div>

            <div>
              <label htmlFor="primary_color" className="block text-sm font-medium text-muted-foreground mb-1">
                Primary Color (Hex)
              </label>
              <input
                type="color"
                id="primary_color"
                name="primary_color"
                value={formData.primary_color || "#000000"}
                onChange={handleChange}
                className="w-full h-10 px-3 rounded-md border border-input bg-background cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-6 space-y-6">
          <h3 className="text-lg font-semibold">Store Status</h3>
          <p className="text-sm text-muted-foreground">
            Current status: <strong className="text-foreground capitalize">{store.status}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleStatusChange("active")}
              disabled={loading || store.status === "active"}
              className={`px-4 py-2 rounded-md border ${
                store.status === "active"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background hover:bg-accent border-input"
              }`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => handleStatusChange("inactive")}
              disabled={loading || store.status === "inactive"}
              className={`px-4 py-2 rounded-md border ${
                store.status === "inactive"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background hover:bg-accent border-input"
              }`}
            >
              Inactive
            </button>
            <button
              type="button"
              onClick={() => handleStatusChange("suspended")}
              disabled={loading || store.status === "suspended"}
              className={`px-4 py-2 rounded-md border ${
                store.status === "suspended"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background hover:bg-accent border-input"
              }`}
            >
              Suspended
            </button>
          </div>
        </div>

        <div className="flex gap-4">
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}