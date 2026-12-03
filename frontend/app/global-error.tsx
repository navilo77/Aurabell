"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Home } from "lucide-react";
import { ErrorState } from "@/components/ui/error-state";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090b0e] text-[#f7f6f0] px-4 text-center">
      <ErrorState
        title="Application Error"
        message="An unexpected error occurred in the application layout. Please try again."
        onRetry={reset}
        retryLabel="Try Again"
        className="max-w-md"
      />
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition-colors"
      >
        <Home className="w-4 h-4" />
        Return Home
      </Link>
    </div>
  );
}
