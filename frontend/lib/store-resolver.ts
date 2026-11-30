import { StoreRead } from "@/lib/types";
import { apiFetchOptional } from "@/lib/api";
import { notFound } from "next/navigation";

export async function resolveStoreBySlug(slug: string): Promise<StoreRead> {
  const store = await apiFetchOptional<StoreRead>(`/stores/${slug}`);
  if (!store) {
    notFound();
  }
  if (store.status !== "active") {
    notFound();
  }
  return store;
}

const SORT_MAP: Record<string, string> = {
  newest: "created_at:desc",
  price_asc: "price:asc",
  price_desc: "price:desc",
  name_asc: "name:asc",
  name_desc: "name:desc",
};

export async function resolveStoreProducts(
  store: StoreRead,
  options?: { category?: string; page?: number; per_page?: number; sort?: string }
): Promise<{ data: any[]; meta: any } | null> {
  const params = new URLSearchParams();
  params.set("store_id", store.id);
  if (options?.category) params.set("category_id", options.category);
  const perPage = options?.per_page ?? 20;
  const page = options?.page ?? 1;
  // Public products list uses limit/offset (page/per_page kept for meta compatibility)
  params.set("limit", perPage.toString());
  params.set("offset", ((page - 1) * perPage).toString());
  params.set("page", page.toString());
  params.set("per_page", perPage.toString());
  if (options?.sort) params.set("sort", SORT_MAP[options.sort] ?? options.sort);
  params.set("format", "v2");

  return apiFetchOptional<any>(`/products?${params.toString()}`);
}

export async function resolveProductInStore(
  store: StoreRead,
  productId: string
): Promise<any | null> {
  const product = await apiFetchOptional<any>(`/products/${productId}`);
  if (!product) return null;

  if (product.store_id !== store.id) {
    return null;
  }

  return product;
}