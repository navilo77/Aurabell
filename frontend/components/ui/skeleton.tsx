"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type SkeletonVariant = "default" | "circular" | "text" | "button";

const variantStyles: Record<SkeletonVariant, string> = {
  default: "animate-pulse rounded-md bg-muted",
  circular: "animate-pulse rounded-full bg-muted h-10 w-10",
  text: "animate-pulse rounded-md bg-muted h-3 w-full",
  button: "animate-pulse rounded-md bg-muted h-10 w-full",
};

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  variant?: SkeletonVariant;
}

const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(({ className, variant = "default", ...props }, ref) => (
  <div
    ref={ref}
    className={cn(variantStyles[variant], className)}
    {...props}
  />
));

Skeleton.displayName = "Skeleton";

export { Skeleton };
