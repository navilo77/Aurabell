"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useStoreContext } from "@/hooks/use-store-context";
import { ProductRead, ProductUpdate, VariantCreate, ImageCreate } from "@/lib/types";
import { useRouter, useParams } from "next/navigation";
import { Loader2, Save, X, Plus, Trash2, Image, Tag, Trash } from "lucide-react";
import Link from "next/link";

const PRODUCT_TYPES = ["physical", "digital", "service"];
const PRODUCT_STATUSES = ["draft", "active", "archived"];

function VariantForm({
  variant,
  index,
  onChange,
  onRemove,
  isFirst,
}: {
  variant: VariantCreate;
  index: number;
  onChange: (index: number, field: string, value: string | Record<string, string>) => void;
  onRemove: (index: number) => void;
  isFirst: boolean;
}) {
  const [attributes, setAttributes] = useState<Record<string, string>>(
    variant.attributes || {}
  );

  const handleAttributeChange = (key: string, value: string) => {
    const newAttrs = { ...attributes, [key]: value };
    setAttributes(newAttrs);
    onChange(index, "attributes", newAttrs);
  };

  const addAttribute = () => {
    const newKey = `attr${Object.keys(attributes).length + 1}`;
    const newAttrs = { ...attributes, [newKey]: "" };
    setAttributes(newAttrs);
    onChange(index, "attributes", newAttrs);
  };

  return (
    <div className="border border-border rounded-lg p-4 bg-background space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium">Variant {index + 1}</h4>
        {!isFirst && (
          <button
            type="button"
            onClick={() => onRemove(index)}
            className="text-red-500 hover:text-red-700 p-1"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">SKU</label>
          <input
            type="text"
            value={variant.sku}
            onChange={(e) => onChange(index, "sku", e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-input bg-background"
            placeholder="Auto-generated if empty"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Variant Name</label>
          <input
            type="text"
            value={variant.variant_name || ""}
            onChange={(e) => onChange(index, "variant_name", e.target.value || undefined)}
            className="w-full px-3 py-2 rounded-md border border-input bg-background"
            placeholder="e.g., Large / Red"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-1">Barcode</label>
        <input
          type="text"
          value={variant.barcode || ""}
          onChange={(e) => onChange(index, "barcode", e.target.value || undefined)}
          className="w-full px-3 py-2 rounded-md border border-input bg-background"
          placeholder="Optional"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-1">Attributes</label>
        <div className="space-y-2">
          {Object.entries(attributes).map(([key, value]) => (
            <div key={key} className="flex gap-2">
              <input
                type="text"
                value={key}
                onChange={(e) => handleAttributeChange(e.target.value, value)}
                className="w-1/3 px-3 py-2 rounded-md border border-input bg-background"
                placeholder="Key (e.g., size)"
              />
              <input
                type="text"
                value={value}
                onChange={(e) => handleAttributeChange(key, e.target.value)}
                className="flex-1 px-3 py-2 rounded-md border border-input bg-background"
                placeholder="Value (e.g., XL)"
              />
              <button
                type="button"
                onClick={() => {
                  const newAttrs = { ...attributes };
                  delete newAttrs[key];
                  setAttributes(newAttrs);
                  onChange(index, "attributes", newAttrs);
                }}
                className="text-red-500 hover:text-red-700 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addAttribute}
            className="text-sm text-primary hover:underline flex items-center gap-1"
          >
            <Plus className="h-4 w-4" />
            Add Attribute
          </button>
        </div>
      </div>
    </div>
  );
}

function ImageForm({
  image,
  index,
  onChange,
  onRemove,
  isFirst,
}: {
  image: ImageCreate;
  index: number;
  onChange: (index: number, field: string, value: string | number | boolean) => void;
  onRemove: (index: number) => void;
  isFirst: boolean;
}) {
  return (
    <div className="border border-border rounded-lg p-4 bg-background space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium">Image {index + 1}</h4>
        {!isFirst && (
          <button
            type="button"
            onClick={() => onRemove(index)}
            className="text-red-500 hover:text-red-700 p-1"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Image URL</label>
          <input
            type="url"
            value={image.image_url}
            onChange={(e) => onChange(index, "image_url", e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-input bg-background"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Alt Text</label>
          <input
            type="text"
            value={image.alt_text || ""}
            onChange={(e) => onChange(index, "alt_text", e.target.value || null)}
            className="w-full px-3 py-2 rounded-md border border-input bg-background"
            placeholder="Optional"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Sort Order</label>
          <input
            type="number"
            value={image.sort_order}
            onChange={(e) => onChange(index, "sort_order", parseInt(e.target.value) || 0)}
            className="w-full px-3 py-2 rounded-md border border-input bg-background"
            min="0"
          />
        </div>

        <div className="flex items-end">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={image.is_primary}
              onChange={(e) => onChange(index, "is_primary", e.target.checked)}
              className="rounded border-input"
            />
            <span className="text-sm">Primary Image</span>
          </label>
        </div>
      </div>
    </div>
  );
}

export default function StoreAdminProductEditPage() {
  const { store, loading: contextLoading, error: contextError } = useStoreContext();
  const router = useRouter();
  const params = useParams();
  const productId = params.id as string;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductRead | null>(null);
  const [formData, setFormData] = useState<ProductUpdate>({
    name: "",
    slug: "",
    description: "",
    brand: "",
    product_type: "physical",
    status: "draft",
    is_featured: false,
    variants: [],
    images: [],
  });

  useEffect(() => {
    const fetchProduct = async () => {
      setLoading(true);
      try {
        const data = await apiFetch<ProductRead>(`/admin/products/${productId}`);
        setProduct(data);
        setFormData({
          name: data.name,
          slug: data.slug,
          description: data.description || "",
          brand: data.brand || "",
          product_type: data.product_type || "physical",
          status: data.status,
          is_featured: data.is_featured,
          variants: data.variants.map((v) => ({
            sku: v.sku,
            variant_name: v.variant_name || undefined,
            attributes: v.attributes,
            barcode: v.barcode || undefined,
          })),
          images: data.images.map((img) => ({
            image_url: img.image_url,
            alt_text: img.alt_text,
            sort_order: img.sort_order,
            is_primary: img.is_primary,
          })),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load product");
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [productId]);

  const handleChange = (field: string, value: string | boolean | number | Record<string, string>) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleVariantChange = (index: number, field: string, value: string | Record<string, string>) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) => (i === index ? { ...v, [field]: value } : v)),
    }));
  };

  const handleImageChange = (index: number, field: string, value: string | number | boolean) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => (i === index ? { ...img, [field]: value } : img)),
    }));
  };

  const addVariant = () => {
    setFormData((prev) => ({
      ...prev,
      variants: [...prev.variants, { sku: "", attributes: {} }],
    }));
  };

  const removeVariant = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== index),
    }));
  };

  const addImage = () => {
    setFormData((prev) => ({
      ...prev,
      images: [...prev.images, { image_url: "", alt_text: null, sort_order: prev.images.length, is_primary: false }],
    }));
  };

  const removeImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;

    setSaving(true);
    setError(null);

    try {
      const data: ProductUpdate = { ...formData };
      // Remove empty strings for optional fields
      Object.keys(data).forEach((key) => {
        if (data[key as keyof ProductUpdate] === "") {
          delete data[key as keyof ProductUpdate];
        }
      });

      await apiFetch(`/admin/products/${productId}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      });

      router.push("/store-admin/products");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update product");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to archive this product? This action cannot be undone.")) {
      return;
    }

    setDeleting(true);
    setError(null);

    try {
      await apiFetch(`/admin/products/${productId}`, {
        method: "DELETE",
      });

      router.push("/store-admin/products");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete product");
    } finally {
      setDeleting(false);
    }
  };

  if (contextLoading || loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (contextError || !store) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">{contextError || "No store assigned to your account."}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">{error || "Product not found"}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Edit Product</h2>
          <p className="text-muted-foreground">{product.name}</p>
        </div>
        <Link
          href="/store-admin/products"
          className="px-4 py-2 rounded-md border border-input bg-background hover:bg-accent"
        >
          ← Back to Products
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500 bg-red-500/10 p-4 text-red-500">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-border bg-card p-6 space-y-6">
        <h3 className="text-lg font-semibold">Basic Information</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-muted-foreground mb-1">
              Product Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="name"
              value={formData.name}
              onChange={(e) => handleChange("name", e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-input bg-background"
              required
            />
          </div>

          <div>
            <label htmlFor="slug" className="block text-sm font-medium text-muted-foreground mb-1">
              Slug
            </label>
            <input
              type="text"
              id="slug"
              value={formData.slug}
              onChange={(e) => handleChange("slug", e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-input bg-background"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="brand" className="block text-sm font-medium text-muted-foreground mb-1">
              Brand
            </label>
            <input
              type="text"
              id="brand"
              value={formData.brand}
              onChange={(e) => handleChange("brand", e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-input bg-background"
              placeholder="Optional"
            />
          </div>

          <div>
            <label htmlFor="product_type" className="block text-sm font-medium text-muted-foreground mb-1">
              Product Type
            </label>
            <select
              id="product_type"
              value={formData.product_type}
              onChange={(e) => handleChange("product_type", e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-input bg-background"
            >
              {PRODUCT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="status" className="block text-sm font-medium text-muted-foreground mb-1">
              Status
            </label>
            <select
              id="status"
              value={formData.status}
              onChange={(e) => handleChange("status", e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-input bg-background"
            >
              {PRODUCT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-2 cursor-pointer w-full">
              <input
                type="checkbox"
                checked={formData.is_featured}
                onChange={(e) => handleChange("is_featured", e.target.checked)}
                className="rounded border-input"
              />
              <span className="text-sm">Featured Product</span>
            </label>
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium text-muted-foreground mb-1">
            Description
          </label>
          <textarea
            id="description"
            value={formData.description}
            onChange={(e) => handleChange("description", e.target.value)}
            rows={4}
            className="w-full px-3 py-2 rounded-md border border-input bg-background"
            placeholder="Product description..."
          />
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Tag className="h-5 w-5" />
            Variants
          </h3>
          <button
            type="button"
            onClick={addVariant}
            className="px-3 py-1.5 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1"
          >
            <Plus className="h-4 w-4" />
            Add Variant
          </button>
        </div>

        <div className="space-y-4">
          {formData.variants.map((variant, index) => (
            <VariantForm
              key={index}
              variant={variant}
              index={index}
              onChange={handleVariantChange}
              onRemove={removeVariant}
              isFirst={index === 0}
            />
          ))}
        </div>

        {formData.variants.length === 0 && (
          <p className="text-muted-foreground text-center py-4">No variants added. Add at least one variant.</p>
        )}
      </div>

      <div className="rounded-lg border border-border bg-card p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Image className="h-5 w-5" />
            Images
          </h3>
          <button
            type="button"
            onClick={addImage}
            className="px-3 py-1.5 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1"
          >
            <Plus className="h-4 w-4" />
            Add Image
          </button>
        </div>

        <div className="space-y-4">
          {formData.images.map((image, index) => (
            <ImageForm
              key={index}
              image={image}
              index={index}
              onChange={handleImageChange}
              onRemove={removeImage}
              isFirst={index === 0}
            />
          ))}
        </div>

        {formData.images.length === 0 && (
          <p className="text-muted-foreground text-center py-4">No images added. Add at least one image.</p>
        )}
      </div>

      <div className="flex gap-4 pt-4 border-t">
        <Link
          href="/store-admin/products"
          className="px-6 py-3 rounded-md border border-input bg-background hover:bg-accent"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="flex items-center gap-2 px-6 py-3 rounded-md bg-red-500/10 border border-red-500 text-red-500 hover:bg-red-500/20 disabled:opacity-50"
        >
          <Trash className="h-4 w-4" />
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Archive Product"}
        </button>
      </div>
    </form>
  );
}