"use client";

import { useEffect, useState } from "react";
import { MapPin, Plus, Pencil, Trash2, Loader2, Check } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Breadcrumb } from "@/components/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";

interface Address {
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

interface AddressForm {
  recipient_name: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  area: string;
  address_line: string;
  postal_code: string;
  is_default: boolean;
}

const emptyForm: AddressForm = {
  recipient_name: "",
  phone: "",
  division: "",
  district: "",
  upazila: "",
  area: "",
  address_line: "",
  postal_code: "",
  is_default: false,
};

const inputCls =
  "w-full h-11 px-3.5 rounded-xl bg-[#141824] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400";

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<AddressForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<Address[]>("/users/me/addresses");
      setAddresses(data ?? []);
    } catch (e: any) {
      setError(e.message || "Failed to load addresses");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const startNew = () => {
    setForm(emptyForm);
    setEditing("new");
  };

  const startEdit = (addr: Address) => {
    setForm({
      recipient_name: addr.recipient_name,
      phone: addr.phone,
      division: addr.division,
      district: addr.district,
      upazila: addr.upazila ?? "",
      area: addr.area ?? "",
      address_line: addr.address_line,
      postal_code: addr.postal_code ?? "",
      is_default: addr.is_default,
    });
    setEditing(addr.id);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        recipient_name: form.recipient_name,
        phone: form.phone,
        division: form.division,
        district: form.district,
        upazila: form.upazila || null,
        area: form.area || null,
        address_line: form.address_line,
        postal_code: form.postal_code || null,
        is_default: form.is_default,
      };
      if (editing === "new") {
        await apiFetch("/users/me/addresses", {
          method: "POST",
          body: JSON.stringify(body),
        });
      } else if (editing) {
        await apiFetch(`/users/me/addresses/${editing}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      }
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e.message || "Failed to save address");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this address?")) return;
    setError(null);
    try {
      await apiFetch(`/users/me/addresses/${id}`, { method: "DELETE" });
      await load();
    } catch (e: any) {
      setError(e.message || "Failed to delete address");
    }
  };

  const setDefault = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/users/me/addresses/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_default: true }),
      });
      await load();
    } catch (e: any) {
      setError(e.message || "Failed to set default address");
    }
  };

  if (loading) return <LoadingState label="Loading addresses..." />;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Account", href: "/account" }, { label: "Addresses" }]} />

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-6 w-6 text-gold-400" />
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white">
            Addresses
          </h1>
        </div>
        {editing === null && (
          <button
            onClick={startNew}
            className="inline-flex items-center gap-1.5 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider px-4 py-2 shadow-gold hover:opacity-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            Add New
          </button>
        )}
      </div>

      {error && <ErrorState title="Address error" message={error} onRetry={load} />}

      {editing !== null ? (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-gold-500/20 bg-[#0e1117] p-6 space-y-3"
        >
          <h2 className="font-serif text-lg font-bold text-zinc-100">
            {editing === "new" ? "New Address" : "Edit Address"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              placeholder="Recipient Name *"
              value={form.recipient_name}
              onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
              className={inputCls}
            />
            <input
              placeholder="Phone *"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={inputCls}
            />
            <input
              placeholder="Division *"
              value={form.division}
              onChange={(e) => setForm({ ...form, division: e.target.value })}
              className={inputCls}
            />
            <input
              placeholder="District *"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className={inputCls}
            />
            <input
              placeholder="Upazila / Thana"
              value={form.upazila}
              onChange={(e) => setForm({ ...form, upazila: e.target.value })}
              className={inputCls}
            />
            <input
              placeholder="Area / Road"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              className={inputCls}
            />
            <input
              placeholder="Postal Code"
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              className={inputCls}
            />
          </div>
          <textarea
            placeholder="Street address, house/apartment *"
            value={form.address_line}
            onChange={(e) => setForm({ ...form, address_line: e.target.value })}
            rows={2}
            className="w-full p-3 rounded-xl bg-[#141824] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400 resize-none"
          />
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              className="accent-gold-400"
            />
            Set as default address
          </label>
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="h-11 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider px-6 shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Save Address
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="h-11 rounded-full bg-white/5 border border-white/10 text-zinc-300 text-xs font-semibold px-6 hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : addresses.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-7 w-7" />}
          title="No saved addresses"
          description="Use the “Add New” button above to add a delivery address for faster checkout."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="rounded-2xl border border-white/10 bg-[#0e1117] p-5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-zinc-100">
                    {addr.recipient_name}
                  </span>
                  {addr.is_default && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-gold-500/20 text-gold-300 font-mono">
                      Default
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => startEdit(addr)}
                    aria-label="Edit address"
                    className="h-8 w-8 rounded-md text-zinc-400 hover:bg-white/5 hover:text-white transition-colors flex items-center justify-center"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(addr.id)}
                    aria-label="Delete address"
                    className="h-8 w-8 rounded-md text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center justify-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-zinc-400">
                {[addr.address_line, addr.area, addr.upazila, addr.district, addr.division]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <p className="text-[11px] text-zinc-500">{addr.phone}</p>
              {!addr.is_default && (
                <button
                  onClick={() => setDefault(addr.id)}
                  className="text-[11px] text-gold-300 hover:text-gold-200 font-semibold"
                >
                  Set as default
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}