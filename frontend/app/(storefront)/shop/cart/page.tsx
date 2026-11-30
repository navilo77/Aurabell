"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { CartItem, CartItemView } from "@/components/cart-item";
import { CartSummary, CheckoutPreview } from "@/components/cart-summary";
import { Breadcrumb } from "@/components/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { mutateWithOffline } from "@/lib/offline/mutate";
import { useAuth } from "@/lib/auth-context";

export default function CartPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [cartId, setCartId] = useState<string | null>(null);
  const [items, setItems] = useState<CartItemView[]>([]);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCart = useCallback(async () => {
    try {
      setError(null);
      // GET /cart returns CartRead (create-or-fetch) with an id
      const cart = await apiFetch<{ id: string }>("/cart");
      setCartId(cart.id);
      const cartItems = await apiFetch<CartItemView[]>(`/cart/${cart.id}/items`);
      setItems(cartItems ?? []);
      return cart.id;
    } catch (e: any) {
      setError(e.message || "Failed to load cart");
      return null;
    }
  }, []);

  const loadPreview = useCallback(async (id: string) => {
    try {
      const data = await apiFetch<CheckoutPreview>(`/cart/${id}/checkout-preview`);
      setPreview(data);
    } catch {
      setPreview(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      const id = await loadCart();
      if (mounted) setLoading(false);
      if (id) loadPreview(id);
    })();
    return () => {
      mounted = false;
    };
  }, [loadCart, loadPreview]);

  const refresh = async () => {
    const id = cartId ?? (await loadCart());
    if (!id) return;
    const cartItems = await apiFetch<CartItemView[]>(`/cart/${id}/items`);
    setItems(cartItems ?? []);
    loadPreview(id);
    window.dispatchEvent(new Event("cart-updated"));
  };

  const handleQuantityChange = async (variantId: string, newQty: number) => {
    if (!cartId || busy) return;
    setBusy(true);
    try {
      const result = await mutateWithOffline({
        endpoint: `/cart/${cartId}/items/${variantId}`,
        init: {
          method: "PATCH",
          body: JSON.stringify({ quantity: newQty }),
        },
        userId: user?.id ?? null,
        type: "cart.update",
      });
      if (!result?.queued) await refresh();
    } catch (e: any) {
      setError(e.message || "Failed to update quantity");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (variantId: string) => {
    if (!cartId || busy) return;
    setBusy(true);
    try {
      const result = await mutateWithOffline({
        endpoint: `/cart/${cartId}/items/${variantId}`,
        init: { method: "DELETE" },
        userId: user?.id ?? null,
        type: "cart.remove",
      });
      if (!result?.queued) await refresh();
    } catch (e: any) {
      setError(e.message || "Failed to remove item");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading your cart..." />;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Cart" }]} />

      <div className="flex items-center gap-2">
        <ShoppingCart className="h-6 w-6 text-gold-400" />
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white">
          Your Shopping Cart
        </h1>
        {items.length > 0 && (
          <span className="ml-1 rounded-full bg-gold-500/20 border border-gold-400/40 px-2.5 py-0.5 text-xs font-mono text-gold-300">
            {items.length}
          </span>
        )}
      </div>

      {error && (
        <ErrorState
          title="Cart error"
          message={error}
          onRetry={() => {
            setLoading(true);
            loadCart().finally(() => setLoading(false));
          }}
        />
      )}

      {!error && items.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-7 w-7" />}
          title="Your cart is empty"
          description="Browse our flagship boutiques and add products to your shared cart."
          actionLabel="Start Shopping"
          actionHref="/shop"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#0e1117] overflow-hidden">
            {items.map((item) => (
              <CartItem
                key={item.variant_id}
                item={item}
                onQuantityChange={handleQuantityChange}
                onRemove={handleRemove}
                disabled={busy}
              />
            ))}
          </div>

          <div className="lg:col-span-1 lg:sticky lg:top-24">
            <CartSummary
              preview={preview}
              loading={busy}
              onProceed={() => router.push("/checkout")}
            />
          </div>
        </div>
      )}
    </div>
  );
}