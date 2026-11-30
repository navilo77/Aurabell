"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { KeyRound, Mail, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { refetch } = useAuth();
  const [stage, setStage] = useState<"request" | "verify">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ email, channel: "email" }),
      });
      setStage("verify");
    } catch (e: any) {
      setError(e.message || "Failed to send sign-in code");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ email, code, channel: "email" }),
      });
      await refetch();
      router.push("/account");
    } catch (e: any) {
      setError(e.message || "Invalid or expired code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090b0e] px-4">
      <div className="w-full max-w-md rounded-3xl border border-gold-500/25 bg-[#0d1017] p-8 shadow-[0_0_50px_rgba(0,0,0,0.9)]">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-400">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-white">
            {stage === "request" ? "Reset / Sign-in Link" : "Enter Verification Code"}
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            {stage === "request"
              ? "Enter your email and we'll send a 6-digit sign-in code."
              : `We sent a 6-digit code to ${email}.`}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {stage === "request" ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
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
                  Send Code
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              maxLength={6}
              placeholder="• • • • • •"
              className="w-full h-14 rounded-2xl bg-[#141824] border border-gold-400/60 text-center text-2xl tracking-[0.4em] font-mono text-gold-200 focus:outline-none focus:ring-2 focus:ring-gold-400/50"
            />
            <button
              type="submit"
              disabled={loading || code.length < 6}
              className="w-full h-12 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Verify & Sign In
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setStage("request");
                setCode("");
                setError(null);
              }}
              className="w-full text-center text-xs text-zinc-400 hover:text-gold-300 transition-colors"
            >
              Use a different email
            </button>
          </form>
        )}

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