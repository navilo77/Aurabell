"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const validatePassword = (pw: string): string | null => {
    if (pw.length < 8) return "পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("পাসওয়ার্ড মেলেনি");
      setLoading(false);
      return;
    }

    try {
      await apiFetch("/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({
          email,
          token,
          password,
          confirm_password: confirmPassword,
        }),
      });
      setSuccess(true);
    } catch (e: any) {
      const msg = e.message || "Failed to reset password";
      if (msg.includes("Invalid or expired") || msg.includes("RECOVERY_OTP_INVALID")) {
        setError("অনুমান্য বা মেয়াদোত্তীর্ণ রিকভারি কোড");
      } else if (msg.includes("PASSWORD_MISMATCH")) {
        setError("পাসওয়ার্ড মেলেনি");
      } else if (msg.includes("PASSWORD_UPDATE_FAILED")) {
        setError("পাসওয়ার্ড আপডেট করতে সমস্যা হচ্ছে");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090b0e] px-4">
        <div className="w-full max-w-md rounded-3xl border border-gold-500/25 bg-[#0d1017] p-8 shadow-[0_0_50px_rgba(0,0,0,0.9)] text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-400">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-white">
            Password Reset Successful
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Your password has been updated. You are now signed in.
          </p>
          <Link
            href="/"
            className="mt-6 w-full h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 transition-all flex items-center justify-center gap-2"
          >
            Go to Home
            <ArrowRight className="w-4 h-4" />
          </Link>
          <p className="mt-6 text-center text-sm text-zinc-500">
            Need to sign in again?{" "}
            <Link href="/login" className="font-medium text-gold-300 hover:text-gold-200">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090b0e] px-4">
      <div className="w-full max-w-md rounded-3xl border border-gold-500/25 bg-[#0d1017] p-8 shadow-[0_0_50px_rgba(0,0,0,0.9)]">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-400">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-white">
            Reset Password
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Enter your email, recovery code, and new password.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Mail
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
            />
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#141824] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
            />
          </div>
          <div className="relative">
            <Lock
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
            />
            <input
              type="text"
              required
              autoComplete="off"
              placeholder="Recovery code"
              value={token}
              onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
              maxLength={6}
              disabled={loading}
              className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#141824] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="password"
              required
              autoComplete="new-password"
              placeholder="New password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#141824] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="password"
              required
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={loading}
              className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#141824] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Resetting...
              </>
            ) : (
              <>
                Reset Password
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-500">
          Remembered your password?{" "}
          <Link href="/login" className="font-medium text-gold-300 hover:text-gold-200">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
