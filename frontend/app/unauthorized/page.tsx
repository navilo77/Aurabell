"use client";

import Link from "next/link";
import { ShieldAlert, Home } from "lucide-react";

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090b0e] text-[#f7f6f0] px-4 text-center">
      <div className="w-16 h-16 rounded-3xl bg-gold-500/10 border border-gold-400/30 flex items-center justify-center text-gold-300 mb-6">
        <ShieldAlert className="w-8 h-8" />
      </div>
      <h1 className="font-serif text-5xl font-black text-gold-gradient mb-2">401</h1>
      <h2 className="font-serif text-xl sm:text-2xl font-bold text-white mb-2">
        Sign-in Required
      </h2>
      <p className="text-xs sm:text-sm text-zinc-400 max-w-md mb-8 leading-relaxed">
        You need to sign in to access this page.
      </p>
      <div className="flex items-center gap-3">
        <Link
          href="/login"
          className="flex items-center gap-2 px-6 py-3 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-90 transition-opacity"
        >
          Sign In
        </Link>
        <Link
          href="/"
          className="flex items-center gap-2 px-6 py-3 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition-colors"
        >
          <Home className="w-4 h-4" />
          Return Home
        </Link>
      </div>
    </div>
  );
}