"use client";

import { useEffect, useState, useCallback } from "react";
import { User, Loader2, Check } from "lucide-react";
import { apiFetch, apiFetchOptional } from "@/lib/api";
import { UserProfileRead } from "@/lib/types";
import { Breadcrumb } from "@/components/breadcrumb";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";

const inputCls =
  "w-full h-11 px-3.5 rounded-xl bg-[#141824] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400";

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfileRead | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetchOptional<UserProfileRead>("/users/me");
      setProfile(data);
      setFullName(data?.full_name ?? "");
      setPhone(data?.phone ?? "");
    } catch (e: any) {
      setError(e.message || "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await apiFetchOptional<UserProfileRead>("/users/me");
        if (!mounted) return;
        setProfile(data);
        setFullName(data?.full_name ?? "");
        setPhone(data?.phone ?? "");
      } catch (e: any) {
        if (mounted) setError(e.message || "Failed to load profile");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await apiFetch<UserProfileRead>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ full_name: fullName, phone }),
      });
      setProfile(updated);
      setSaved(true);
      window.dispatchEvent(new Event("auth-updated"));
      setTimeout(() => setSaved(false), 2500);
    } catch (e: any) {
      setError(e.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading profile..." />;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Account", href: "/account" }, { label: "Profile" }]} />

      <div className="flex items-center gap-2">
        <User className="h-6 w-6 text-gold-400" />
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white">
          Profile
        </h1>
      </div>

      {error && <ErrorState title="Profile error" message={error} onRetry={loadProfile} />}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="md:col-span-2 rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Full Name
            </label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Phone
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Email
            </label>
            <input
              value={profile?.email ?? ""}
              disabled
              className={`${inputCls} opacity-60 cursor-not-allowed`}
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Email cannot be changed here.
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-11 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider px-6 shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : saved ? (
              <>
                <Check className="w-4 h-4" />
                Saved
              </>
            ) : (
              "Save Changes"
            )}
          </button>
        </form>

        <div className="rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-3">
          <div className="w-14 h-14 rounded-full bg-gold-500/15 border border-gold-400/30 flex items-center justify-center text-gold-300">
            <User className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-zinc-500">Account</p>
            <p className="text-sm text-zinc-200 truncate">{profile?.email}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Role</p>
            <p className="text-sm text-zinc-200">
              {profile?.roles?.join(", ") || "customer"}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Status</p>
            <p className="text-sm text-emerald-400">{profile?.status ?? "active"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}