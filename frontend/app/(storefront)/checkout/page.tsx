"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  Phone,
  MapPin,
  CreditCard,
  Truck,
  KeyRound,
  CheckCircle2,
  Loader2,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { initiatePayment } from "@/lib/payment-api";
import { CartItemView } from "@/components/cart-item";
import { CheckoutPreview } from "@/components/cart-summary";
import { Breadcrumb } from "@/components/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";

interface SavedAddress {
  id: string;
  user_id: string;
  recipient_name: string;
  phone: string;
  division: string;
  district: string;
  upazila: string | null;
  area: string | null;
  address_line: string;
  postal_code: string | null;
  is_default: boolean;
  created_at: string;
}

interface InlineAddress {
  recipient_name: string;
  phone: string;
  division: string;
  district: string;
  upazila?: string;
  area?: string;
  address_line: string;
  postal_code?: string;
}

const inputCls =
  "w-full h-11 px-3.5 rounded-xl bg-[#141824] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400";

export default function CheckoutPage() {
  const router = useRouter();

  const [cartId, setCartId] = useState<string | null>(null);
  const [items, setItems] = useState<CartItemView[]>([]);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [addressMode, setAddressMode] = useState<"saved" | "new">("new");
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [inlineAddress, setInlineAddress] = useState<InlineAddress>({
    recipient_name: "",
    phone: "",
    division: "",
    district: "",
    address_line: "",
  });

  const [district, setDistrict] = useState("");
  const [coupon, setCoupon] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cod");

  // COD OTP stage
  const [otpStage, setOtpStage] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);

  const loadPreview = useCallback(
    async (id: string, dist: string, cp: string) => {
      try {
        const params = new URLSearchParams();
        if (dist) params.set("district", dist);
        if (cp) params.set("coupon_code", cp);
        const data = await apiFetch<CheckoutPreview>(
          `/cart/${id}/checkout-preview?${params.toString()}`
        );
        setPreview(data);
      } catch {
        setPreview(null);
      }
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const cart = await apiFetch<{ id: string }>("/cart");
        const cartItems = await apiFetch<CartItemView[]>(`/cart/${cart.id}/items`);
        if (!mounted) return;
        setCartId(cart.id);
        setItems(cartItems ?? []);
        loadPreview(cart.id, "", "");
      } catch (e: any) {
        if (mounted) setError(e.message || "Failed to load checkout");
      } finally {
        if (mounted) setLoading(false);
      }

      try {
        const addrs = await apiFetch<SavedAddress[]>("/users/me/addresses");
        if (!mounted) return;
        setSavedAddresses(addrs ?? []);
        const def = addrs?.find((a) => a.is_default) ?? addrs?.[0];
        if (def) {
          setSelectedAddressId(def.id);
          setAddressMode("saved");
          setDistrict(def.district ?? "");
        }
      } catch {
        // ignore — user may have no saved addresses
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadPreview]);

  // Recompute preview when district / coupon changes
  useEffect(() => {
    if (!cartId) return;
    const t = setTimeout(() => loadPreview(cartId, district, coupon), 400);
    return () => clearTimeout(t);
  }, [cartId, district, coupon, loadPreview]);

  const handlePlaceOrder = async () => {
    if (!cartId) return;
    setError(null);

    let payload: Record<string, unknown> = {
      cart_id: cartId,
      payment_method: paymentMethod,
    };
    if (coupon.trim()) payload.coupon_code = coupon.trim();
    if (district.trim()) payload.district = district.trim();

    if (addressMode === "saved") {
      if (!selectedAddressId) {
        setError("Please select a delivery address.");
        return;
      }
      payload.delivery_address_id = selectedAddressId;
    } else {
      if (
        !inlineAddress.recipient_name ||
        !inlineAddress.phone ||
        !inlineAddress.division ||
        !inlineAddress.district ||
        !inlineAddress.address_line
      ) {
        setError("Please fill in all required address fields.");
        return;
      }
      payload.address = { ...inlineAddress, address_type: "delivery" };
    }

    setPlacing(true);
    try {
      const resp = await apiFetch<{ id: string; order_status: string }>(
        "/orders/checkout",
        { method: "POST", body: JSON.stringify(payload) }
      );

      if (paymentMethod === "cod") {
        setOrderId(resp.id);
        setOtpStage(true);
      } else {
        const paymentResult = await initiatePayment({ order_id: resp.id });
        sessionStorage.setItem(
          `amarpay_url_${paymentResult.payment_id}`,
          paymentResult.payment_url
        );
        window.location.href = `/payment/processing/${paymentResult.payment_id}`;
      }
    } catch (e: any) {
      setError(e.message || "Failed to place order. Please try again.");
    } finally {
      setPlacing(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!orderId) return;
    setPlacing(true);
    setOtpError(null);
    try {
      await apiFetch(`/orders/${orderId}/verify-cod`, {
        method: "POST",
        body: JSON.stringify({ order_id: orderId, otp_code: otp }),
      });
      router.push(`/account/orders/${orderId}`);
    } catch (e: any) {
      setOtpError(e.message || "Invalid OTP code.");
    } finally {
      setPlacing(false);
    }
  };

  if (loading) return <LoadingState label="Preparing checkout..." />;

  if (error && !cartId) {
    return (
      <ErrorState
        title="Checkout unavailable"
        message={error}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Truck className="h-7 w-7" />}
        title="Your cart is empty"
        description="Add products to your cart before proceeding to checkout."
        actionLabel="Start Shopping"
        actionHref="/shop"
      />
    );
  }

  const toNum = (v: unknown): number => (typeof v === "number" ? v : Number(v)) || 0;

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[{ label: "Cart", href: "/shop/cart" }, { label: "Checkout" }]}
      />

      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-gold-400" />
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white">
          Secure Checkout
        </h1>
      </div>

      {error && <ErrorState title="Checkout error" message={error} />}

      {otpStage ? (
        <div className="max-w-md mx-auto rounded-2xl border border-gold-500/25 bg-[#0e1117] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-400 mx-auto">
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-lg font-bold text-white">
            Verify Cash on Delivery
          </h3>
          <p className="text-xs text-zinc-400">
            Enter the 4-digit code sent to your phone to confirm your order.
          </p>
          <input
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))}
            maxLength={4}
            placeholder="• • • •"
            className="w-48 h-14 mx-auto rounded-2xl bg-[#141824] border border-gold-400/60 text-center text-2xl tracking-[0.5em] font-mono text-gold-200 focus:outline-none focus:ring-2 focus:ring-gold-400/50"
          />
          {otpError && <p className="text-xs text-rose-400">{otpError}</p>}
          <button
            onClick={handleVerifyOtp}
            disabled={placing || otp.length < 4}
            className="w-full h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
          >
            {placing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Verify & Complete Order
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left: form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Address */}
            <div className="rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300">
                <MapPin className="w-3.5 h-3.5" />
                Delivery Address
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAddressMode("saved")}
                  disabled={savedAddresses.length === 0}
                  className={`flex flex-col p-3 rounded-xl border text-left transition-all ${
                    addressMode === "saved"
                      ? "bg-gold-500/15 border-gold-400/80 text-white"
                      : savedAddresses.length === 0
                      ? "bg-[#141824]/50 border-white/5 text-zinc-600 cursor-not-allowed"
                      : "bg-[#141824] border-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="text-xs font-bold">Saved Address</span>
                  <span className="text-[11px] text-zinc-400">
                    {savedAddresses.length > 0
                      ? `${savedAddresses.length} saved`
                      : "None saved"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddressMode("new")}
                  className={`flex flex-col p-3 rounded-xl border text-left transition-all ${
                    addressMode === "new"
                      ? "bg-gold-500/15 border-gold-400/80 text-white"
                      : "bg-[#141824] border-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="text-xs font-bold">New Address</span>
                  <span className="text-[11px] text-zinc-400">Enter manually</span>
                </button>
              </div>

              {addressMode === "saved" && savedAddresses.length > 0 && (
                <div className="space-y-2">
                  {savedAddresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        selectedAddressId === addr.id
                          ? "bg-gold-500/10 border-gold-400/60"
                          : "bg-[#141824] border-white/5 hover:border-gold-400/30"
                      }`}
                    >
                      <input
                        type="radio"
                        name="saved-address"
                        checked={selectedAddressId === addr.id}
                        onChange={() => {
                          setSelectedAddressId(addr.id);
                          setDistrict(addr.district ?? "");
                        }}
                        className="accent-gold-400"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-white">
                            {addr.recipient_name}
                          </span>
                          {addr.is_default && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-gold-500/20 text-gold-300 font-mono">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 truncate">
                          {[addr.address_line, addr.area, addr.upazila, addr.district, addr.division]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                        <p className="text-[10px] text-zinc-500">{addr.phone}</p>
                      </div>
                    </label>
                  ))}
                </div>
              )}

              {addressMode === "new" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                      <input
                        placeholder="Recipient Full Name *"
                        value={inlineAddress.recipient_name}
                        onChange={(e) =>
                          setInlineAddress({ ...inlineAddress, recipient_name: e.target.value })
                        }
                        className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#141824] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
                      />
                    </div>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                      <input
                        placeholder="Phone (01XXXXXXXXX) *"
                        value={inlineAddress.phone}
                        onChange={(e) =>
                          setInlineAddress({ ...inlineAddress, phone: e.target.value })
                        }
                        className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#141824] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      placeholder="Division *"
                      value={inlineAddress.division}
                      onChange={(e) =>
                        setInlineAddress({ ...inlineAddress, division: e.target.value })
                      }
                      className={inputCls}
                    />
                    <input
                      placeholder="District / City *"
                      value={inlineAddress.district}
                      onChange={(e) => {
                        setInlineAddress({ ...inlineAddress, district: e.target.value });
                        setDistrict(e.target.value);
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      placeholder="Upazila / Thana"
                      value={inlineAddress.upazila || ""}
                      onChange={(e) =>
                        setInlineAddress({ ...inlineAddress, upazila: e.target.value })
                      }
                      className={inputCls}
                    />
                    <input
                      placeholder="Area / Road"
                      value={inlineAddress.area || ""}
                      onChange={(e) =>
                        setInlineAddress({ ...inlineAddress, area: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <textarea
                    placeholder="Street Address, House/Apartment No *"
                    value={inlineAddress.address_line}
                    onChange={(e) =>
                      setInlineAddress({ ...inlineAddress, address_line: e.target.value })
                    }
                    rows={2}
                    className="w-full p-3 rounded-xl bg-[#141824] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400 resize-none"
                  />
                  <input
                    placeholder="Postal Code"
                    value={inlineAddress.postal_code || ""}
                    onChange={(e) =>
                      setInlineAddress({ ...inlineAddress, postal_code: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
              )}
            </div>

            {/* Payment */}
            <div className="rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300">
                <CreditCard className="w-3.5 h-3.5" />
                Payment Method
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { value: "cod", label: "Cash on Delivery", badge: "Safe OTP", icon: Truck },
                  { value: "amarpay", label: "AmarPay Online", badge: "Cards/NetBanking", icon: CreditCard },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex flex-col p-3 rounded-xl border cursor-pointer transition-all ${
                      paymentMethod === opt.value
                        ? "bg-gold-500/15 border-gold-400/80 text-white"
                        : "bg-[#141824] border-white/5 text-zinc-400 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <input
                        type="radio"
                        name="payment"
                        value={opt.value}
                        checked={paymentMethod === opt.value}
                        onChange={() => setPaymentMethod(opt.value)}
                        className="accent-gold-400"
                      />
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/60 text-gold-300 font-mono">
                        {opt.badge}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <opt.icon className="w-4 h-4 text-gold-400" />
                      <span className="text-xs font-bold">{opt.label}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Right: summary */}
          <div className="lg:col-span-1 lg:sticky lg:top-24 space-y-4">
            <div className="rounded-2xl border border-gold-500/20 bg-[#0e1117] p-6 space-y-3">
              <h2 className="font-serif text-lg font-bold text-zinc-100">Order Summary</h2>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {items.map((it) => (
                  <div key={it.variant_id} className="flex justify-between text-xs gap-2">
                    <span className="text-zinc-300 truncate">
                      {it.product_name_snapshot ?? "Product"} × {it.quantity}
                    </span>
                    <span className="text-zinc-200 whitespace-nowrap">
                      ৳{(it.line_total != null ? toNum(it.line_total) : toNum(it.unit_price) * it.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/10 pt-3 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Subtotal</span>
                  <span className="text-zinc-200">৳{toNum(preview?.subtotal).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Discount</span>
                  <span className="text-emerald-400">−৳{toNum(preview?.discount_total).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Delivery</span>
                  <span className="text-zinc-200">৳{toNum(preview?.delivery_total).toFixed(2)}</span>
                </div>
              </div>

              <div className="border-t border-white/10 pt-3 flex justify-between text-lg font-bold">
                <span className="text-zinc-100">Total</span>
                <span className="text-gold-gradient">৳{toNum(preview?.grand_total).toFixed(2)}</span>
              </div>

              <div className="space-y-2 pt-2">
                <input
                  placeholder="District (for delivery fee)"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className={inputCls}
                />
                <input
                  placeholder="Coupon code (optional)"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                  className={inputCls}
                />
              </div>

              <button
                onClick={handlePlaceOrder}
                disabled={placing}
                className="w-full mt-2 h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
              >
                {placing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    Place Order
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}