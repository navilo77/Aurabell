"use client";

import React from "react";

// Backend CheckoutPreviewItem (GET /cart/{cart_id}/checkout-preview)
export interface CheckoutPreviewItem {
  variant_id: string;
  sku?: string | null;
  product_name?: string | null;
  quantity: number;
  unit_price: number | string;
  line_total: number | string;
  discount_amount: number | string;
  store_id: string;
  store_name?: string | null;
  in_stock: boolean;
  available_qty?: number | null;
}

// Backend CheckoutPreview
export interface CheckoutPreview {
  items: CheckoutPreviewItem[];
  subtotal: number | string;
  discount_total: number | string;
  delivery_total: number | string;
  grand_total: number | string;
  currency_code: string;
}

interface Props {
  preview: CheckoutPreview | null;
  onProceed: () => void;
  loading?: boolean;
}

export function CartSummary({ preview, onProceed, loading }: Props) {
  if (!preview) return null;

  const toNum = (v: unknown): number => (typeof v === "number" ? v : Number(v)) || 0;
  const subtotal = toNum(preview.subtotal);
  const discount = toNum(preview.discount_total);
  const delivery = toNum(preview.delivery_total);
  const grandTotal = toNum(preview.grand_total);

  // Per-store subtotal breakdown
  const storeMap: Record<string, number> = {};
  preview.items.forEach((it) => {
    const key = it.store_name ?? it.store_id;
    storeMap[key] = (storeMap[key] ?? 0) + toNum(it.line_total);
  });

  const hasUnavailable = preview.items.some((i) => !i.in_stock);

  return (
    <div className="rounded-2xl border border-gold-500/20 bg-[#0e1117] p-6 mt-6">
      <h2 className="font-serif text-lg font-bold text-zinc-100 mb-4">
        Order Summary
      </h2>

      <div className="space-y-1 mb-4">
        {Object.entries(storeMap).map(([store, amt]) => (
          <div key={store} className="flex justify-between text-sm">
            <span className="text-zinc-400">{store}</span>
            <span className="text-zinc-200">৳{amt.toFixed(2)}</span>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 pt-3 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-zinc-400">Subtotal</span>
          <span className="text-zinc-200">৳{subtotal.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-zinc-400">Discount</span>
          <span className="text-emerald-400">−৳{discount.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-zinc-400">Delivery Fee</span>
          <span className="text-zinc-200">৳{delivery.toFixed(2)}</span>
        </div>
      </div>

      <div className="border-t border-white/10 mt-3 pt-3">
        <div className="flex justify-between text-lg font-bold">
          <span className="text-zinc-100">Grand Total</span>
          <span className="text-gold-gradient">৳{grandTotal.toFixed(2)}</span>
        </div>
      </div>

      {hasUnavailable && (
        <p className="text-xs text-rose-400 mt-2">
          Some items are out of stock — remove them to continue to checkout.
        </p>
      )}

      <button
        onClick={onProceed}
        disabled={hasUnavailable || loading}
        className="mt-4 w-full rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider px-4 py-3 shadow-gold hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
      >
        Proceed to Checkout
      </button>
    </div>
  );
}