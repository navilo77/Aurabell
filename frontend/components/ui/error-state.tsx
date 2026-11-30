"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-16 text-center rounded-2xl border border-rose-500/25 bg-rose-500/5 px-6",
        className
      )}
      role="alert"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h3 className="font-serif text-lg font-bold text-zinc-100">{title}</h3>
      {message && (
        <p className="text-xs text-zinc-400 max-w-sm leading-relaxed">{message}</p>
      )}
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/5 border border-white/10 px-5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}