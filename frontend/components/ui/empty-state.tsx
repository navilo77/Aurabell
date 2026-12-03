"use client";

import Link from "next/link";
import { ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: ReactNode;
  illustration?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  illustration,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  className,
}: EmptyStateProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  return (
    <div
      role="region"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-16 text-center rounded-2xl border border-gold-500/15 bg-[#0e1117]/60 px-6",
        className
      )}
    >
      {illustration && (
        <div
          aria-hidden="true"
          className="flex h-24 w-24 items-center justify-center rounded-2xl bg-gold-500/10 border border-gold-400/30 text-gold-300"
        >
          {illustration}
        </div>
      )}
      {icon && !illustration && (
        <div
          aria-hidden="true"
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gold-500/10 border border-gold-400/30 text-gold-300"
        >
          {icon}
        </div>
      )}
      <h3 id={titleId} className="font-serif text-lg font-bold text-zinc-100">
        {title}
      </h3>
      {description && (
        <p id={descriptionId} className="text-xs text-zinc-400 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-2 inline-flex items-center gap-2 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider px-6 py-2.5 shadow-gold hover:opacity-95 transition-all"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionHref && (
        <button
          onClick={onAction}
          className="mt-2 inline-flex items-center gap-2 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider px-6 py-2.5 shadow-gold hover:opacity-95 transition-all"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}