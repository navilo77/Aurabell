"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface LoadingStateProps {
  label?: string;
  className?: string;
  fullscreen?: boolean;
}

export function LoadingState({
  label = "Loading...",
  className,
  fullscreen = false,
}: LoadingStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-16",
        fullscreen && "min-h-screen py-0",
        className
      )}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-8 w-8 animate-spin text-gold-400" />
      <p className="text-xs font-mono uppercase tracking-widest text-gold-300/80">
        {label}
      </p>
    </div>
  );
}