import { redirect } from "next/navigation";
import { ProductRead, StoreRead } from "@/lib/types";
import { apiFetchOptional } from "@/lib/api";

interface PageProps {
  params: { id: string };
  searchParams: { [key: string]: string | string[] | undefined };
}

async function getRedirectTarget(
  productId: string
): Promise<{ storeSlug: string; productId: string } | null> {
  const product = await apiFetchOptional<ProductRead>(`/products/${productId}`);
  if (!product) return null;

  const stores = await apiFetchOptional<StoreRead[]>("/stores");
  if (!stores) return null;

  const store = stores.find((s) => s.id === product.store_id);
  if (!store) return null;

  return { storeSlug: store.slug, productId: product.id };
}

export default async function ProductDetailRedirectPage({
  params,
  searchParams,
}: PageProps) {
  const productId = typeof params.id === "string" ? params.id : String(params.id);

  const target = await getRedirectTarget(productId);

  if (!target) {
    const { notFound } = await import("next/navigation");
    notFound();
    return;
  }

  const searchParamsRecord: Record<string, string> = {};
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") {
      searchParamsRecord[key] = value;
    }
  }
  const qs = new URLSearchParams(searchParamsRecord).toString();
  const url = qs
    ? `/${target.storeSlug}/products/${target.productId}?${qs}`
    : `/${target.storeSlug}/products/${target.productId}`;

  redirect(url);
}
