"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorState } from "@/components/ui/error-state";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      // Generic success regardless of whether the account exists
      setSent(true);
    } catch (e: any) {
      setError(e.message || "Failed to send recovery email");
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    handleRequest({ preventDefault: () => {} } as React.FormEvent);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090b0e] px-4">
      <div className="w-full max-w-md rounded-3xl border border-gold-500/25 bg-[#0d1017] p-8 shadow-[0_0_50px_rgba(0,0,0,0.9)]">
        {!sent ? (
          <div className="text-center">
            <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-400">
              <Mail className="w-6 h-6" />
            </div>
            <h1 className="font-serif text-2xl font-bold text-white">
              Password Recovery
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Enter your email and we&rsquo;ll send a recovery code if an
              account exists.
            </p>

            {error && (
              <ErrorState title="Recovery request failed" message={error} onRetry={handleRetry} className="mb-4" />
            )}

            <form onSubmit={handleRequest} className="space-y-4">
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
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    Send Recovery Code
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
        ) : (
          <div className="text-center">
            <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-400">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h1 className="font-serif text-2xl font-bold text-white">
              Recovery Code Sent
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              If an account exists for this email, a recovery code has been
              sent. Check your inbox.
            </p>
            <button
              onClick={() => router.push("/reset-password")}
              className="mt-6 w-full h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 transition-all flex items-center justify-center gap-2"
            >
              Enter Recovery Code
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="mt-6 text-center text-sm text-zinc-500">
              Remembered your password?{" "}
              <Link href="/login" className="font-medium text-gold-300 hover:text-gold-200">
                Sign in
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
