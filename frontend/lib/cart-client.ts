import { apiFetch } from "@/lib/api";

/**
 * Add a product variant to the current user's cart.
 *
 * Flow: GET /cart (create-or-fetch) to obtain the cart id, then
 * POST /cart/{cart_id}/items. The backend add-item route requires the
 * cart id in the path; posting to /cart/items returns 404.
 */
export async function addToCart(variantId: string, quantity = 1): Promise<void> {
  const cart = await apiFetch<{ id: string }>("/cart");
  await apiFetch(`/cart/${cart.id}/items`, {
    method: "POST",
    body: JSON.stringify({ variant_id: variantId, quantity }),
  });
}