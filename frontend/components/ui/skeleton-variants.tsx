"use client";

import * as React from "react";
import { Skeleton } from "./skeleton";
import { cn } from "@/lib/utils";

interface SkeletonListProps extends React.HTMLAttributes<HTMLDivElement> {
  itemCount?: number;
  variant?: "default" | "compact";
}

export function SkeletonList({
  className,
  itemCount = 5,
  variant = "default",
  ...props
}: SkeletonListProps) {
  return (
    <div
      className={cn(
        "space-y-3",
        variant === "compact" && "space-y-2",
        className
      )}
      {...props}
    >
      {Array.from({ length: itemCount }).map((_, i) => (
        <Skeleton key={i} variant="text" className={variant === "compact" ? "h-2" : "h-3"} />
      ))}
    </div>
  );
}

interface SkeletonCardProps extends React.HTMLAttributes<HTMLDivElement> {
  itemCount?: number;
  columns?: 1 | 2 | 3;
  hasImage?: boolean;
  hasTitle?: boolean;
  hasDescription?: boolean;
  hasAction?: boolean;
}

export function SkeletonCard({
  className,
  itemCount = 3,
  columns = 3,
  hasImage = true,
  hasTitle = true,
  hasDescription = true,
  hasAction = true,
  ...props
}: SkeletonCardProps) {
  const gridCols = {
    1: "grid-cols-1",
    2: "grid-cols-1 sm:grid-cols-2",
    3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  }[columns];

  return (
    <div
      className={cn("grid gap-6", gridCols, className)}
      {...props}
    >
      {Array.from({ length: itemCount }).map((_, i) => (
        <div key={i} className="p-6 rounded-2xl bg-gradient-to-br from-[#1a150c] to-[#120e08] border border-gold-500/20 animate-pulse space-y-3">
          {hasImage && (
            <Skeleton variant="default" className="h-12 w-12 rounded-xl" />
          )}
          {hasTitle && (
            <Skeleton variant="text" className="h-6 w-3/4" />
          )}
          {hasDescription && (
            <>
              <Skeleton variant="text" className="h-4 w-full" />
              <Skeleton variant="text" className="h-4 w-2/3" />
            </>
          )}
          {hasAction && (
            <Skeleton variant="text" className="h-4 w-1/2 mt-6" />
          )}
        </div>
      ))}
    </div>
  );
}

interface SkeletonTableProps extends React.HTMLAttributes<HTMLDivElement> {
  rowCount?: number;
  columnCount?: number;
  hasHeader?: boolean;
}

export function SkeletonTable({
  className,
  rowCount = 5,
  columnCount = 4,
  hasHeader = true,
  ...props
}: SkeletonTableProps) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-border", className)} {...props}>
      {hasHeader && (
        <div className="grid gap-4 p-4 bg-muted/50" style={{ gridTemplateColumns: `repeat(${columnCount}, 1fr)` }}>
          {Array.from({ length: columnCount }).map((_, i) => (
            <Skeleton key={i} variant="text" className="h-4 w-3/4" />
          ))}
        </div>
      )}
      <div className="divide-y divide-border">
        {Array.from({ length: rowCount }).map((_, rowIndex) => (
          <div key={rowIndex} className="grid gap-4 p-4" style={{ gridTemplateColumns: `repeat(${columnCount}, 1fr)` }}>
            {Array.from({ length: columnCount }).map((_, colIndex) => (
              <Skeleton key={colIndex} variant="text" className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

interface SkeletonDetailProps extends React.HTMLAttributes<HTMLDivElement> {
  hasImage?: boolean;
  hasTitle?: boolean;
  hasDescription?: boolean;
  hasMetadata?: boolean;
  actionCount?: number;
}

export function SkeletonDetail({
  className,
  hasImage = true,
  hasTitle = true,
  hasDescription = true,
  hasMetadata = true,
  actionCount = 2,
  ...props
}: SkeletonDetailProps) {
  return (
    <div className={cn("space-y-6", className)} {...props}>
      {hasImage && (
        <Skeleton variant="default" className="aspect-video w-full rounded-2xl" />
      )}
      {hasTitle && (
        <div className="space-y-2">
          <Skeleton variant="text" className="h-8 w-1/2" />
          <Skeleton variant="text" className="h-4 w-1/3" />
        </div>
      )}
      {hasDescription && (
        <div className="space-y-2">
          <Skeleton variant="text" className="h-4 w-full" />
          <Skeleton variant="text" className="h-4 w-full" />
          <Skeleton variant="text" className="h-4 w-3/4" />
        </div>
      )}
      {hasMetadata && (
        <div className="flex flex-wrap gap-4">
          <Skeleton variant="text" className="h-4 w-32" />
          <Skeleton variant="text" className="h-4 w-32" />
          <Skeleton variant="text" className="h-4 w-32" />
        </div>
      )}
      {actionCount > 0 && (
        <div className="flex flex-wrap gap-3 pt-4 border-t border-border">
          {Array.from({ length: actionCount }).map((_, i) => (
            <Skeleton key={i} variant="button" className="w-auto min-w-[120px]" />
          ))}
        </div>
      )}
    </div>
  );
}

SkeletonList.displayName = "SkeletonList";
SkeletonCard.displayName = "SkeletonCard";
SkeletonTable.displayName = "SkeletonTable";
SkeletonDetail.displayName = "SkeletonDetail";