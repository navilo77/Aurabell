"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Settings, LogOut, Shield, KeyRound, Store } from "lucide-react";
import { apiFetchOptional } from "@/lib/api";
import { UserProfileRead } from "@/lib/types";
import { useAuth } from "@/lib/auth-context";
import { Breadcrumb } from "@/components/breadcrumb";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";

export default function SettingsPage() {
  const router = useRouter();
  const { logout } = useAuth();
  const [profile, setProfile] = useState<UserProfileRead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetchOptional<UserProfileRead>("/users/me");
      setProfile(data);
    } catch (e: any) {
      setError(e.message || "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await apiFetchOptional<UserProfileRead>("/users/me");
        if (mounted) setProfile(data);
      } catch (e: any) {
        if (mounted) setError(e.message || "Failed to load settings");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  if (loading) return <LoadingState label="Loading settings..." />;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Account", href: "/account" }, { label: "Settings" }]} />

      <div className="flex items-center gap-2">
        <Settings className="h-6 w-6 text-gold-400" />
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white">Settings</h1>
      </div>

      {error && <ErrorState title="Settings error" message={error} onRetry={loadSettings} />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300">
            <Shield className="w-3.5 h-3.5" />
            Account
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500">Email</span>
              <span className="text-zinc-200 truncate">{profile?.email}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500">Status</span>
              <span className="text-emerald-400">{profile?.status ?? "active"}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500">Roles</span>
              <span className="text-zinc-200 text-right">
                {profile?.roles?.join(", ") || "customer"}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300">
            <KeyRound className="w-3.5 h-3.5" />
            Security
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Forgot your password? Use the passwordless sign-in link sent to your
            email to regain access.
          </p>
          <Link
            href="/forgot-password"
            className="inline-flex items-center gap-2 rounded-full bg-white/5 border border-white/10 text-zinc-200 text-xs font-semibold px-4 py-2 hover:bg-white/10 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Reset / Sign-in link
          </Link>
        </div>

        {profile && profile.store_ids.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-[#0e1117] p-6 space-y-3 md:col-span-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300">
              <Store className="w-3.5 h-3.5" />
              Store Access
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.store_ids.map((id) => (
                <span
                  key={id}
                  className="rounded-full bg-gold-500/15 border border-gold-400/30 text-gold-200 text-[11px] font-mono px-3 py-1"
                >
                  {id.slice(0, 8)}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 md:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-zinc-100">Sign out</p>
            <p className="text-xs text-zinc-400">
              End your current session on this device.
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-bold px-5 py-2.5 hover:bg-rose-600/30 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}