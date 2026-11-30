"use client";

import React from "react";
import { Package, Minus, Plus, Trash2 } from "lucide-react";

// Backend CartItemRead (GET /cart/{cart_id}/items)
export interface CartItemView {
  id: string;
  cart_id: string;
  variant_id: string;
  quantity: number;
  product_name_snapshot: string | null;
  sku_snapshot: string | null;
  variant_snapshot: Record<string, unknown> | null;
  unit_price: number | string | null;
  line_total: number | string | null;
  store_id: string | null;
  store_name: string | null;
  in_stock: boolean | null;
  available_qty: number | null;
}

interface Props {
  item: CartItemView;
  onQuantityChange: (variantId: string, newQty: number) => void;
  onRemove: (variantId: string) => void;
  disabled?: boolean;
}

export function CartItem({ item, onQuantityChange, onRemove, disabled }: Props) {
  const toNum = (v: unknown): number => (typeof v === "number" ? v : Number(v)) || 0;
  const price = toNum(item.unit_price);
  const lineTotal = item.line_total != null ? toNum(item.line_total) : price * item.quantity;
  const variantLabel = item.variant_snapshot
    ? Object.values(item.variant_snapshot).filter(Boolean).join(" / ")
    : null;

  const handleDecrement = () => {
    if (item.quantity > 1) onQuantityChange(item.variant_id, item.quantity - 1);
  };
  const handleIncrement = () => onQuantityChange(item.variant_id, item.quantity + 1);

  return (
    <div className="flex items-center gap-3 sm:gap-4 p-4 border-b border-white/5 last:border-b-0">
      <div className="h-16 w-16 shrink-0 rounded-xl bg-[#141824] border border-white/10 flex items-center justify-center text-zinc-500 overflow-hidden">
        <Package className="h-6 w-6" />
      </div>

      <div className="flex-1 min-w-0">
        <h3 className="font-semibold text-sm text-zinc-100 truncate">
          {item.product_name_snapshot ?? "Product"}
        </h3>
        {variantLabel && (
          <p className="text-xs text-zinc-400 truncate">{variantLabel}</p>
        )}
        <p className="text-[11px] text-zinc-500 truncate">
          {item.store_name ?? item.store_id ?? "Store"}
          {item.sku_snapshot ? ` • ${item.sku_snapshot}` : ""}
        </p>
        {item.in_stock === false && (
          <span className="text-[11px] text-rose-400 font-medium">Out of stock</span>
        )}
      </div>

      <div className="text-sm font-medium text-zinc-200 whitespace-nowrap hidden sm:block">
        ৳{price.toFixed(2)}
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={handleDecrement}
          disabled={disabled || item.quantity <= 1}
          aria-label="Decrease quantity"
          className="h-8 w-8 rounded-md border border-white/10 bg-[#141824] text-zinc-200 hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-8 text-center text-sm font-medium text-zinc-100">
          {item.quantity}
        </span>
        <button
          onClick={handleIncrement}
          disabled={disabled}
          aria-label="Increase quantity"
          className="h-8 w-8 rounded-md border border-white/10 bg-[#141824] text-zinc-200 hover:bg-white/5 disabled:opacity-40 transition-colors flex items-center justify-center"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="font-semibold text-zinc-100 whitespace-nowrap w-20 text-right text-sm">
        ৳{lineTotal.toFixed(2)}
      </div>

      <button
        onClick={() => onRemove(item.variant_id)}
        disabled={disabled}
        aria-label="Remove item"
        className="h-8 w-8 rounded-md text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center justify-center disabled:opacity-40"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}