"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { Fragment } from "react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav
      aria-label="Breadcrumb"
      className={`flex flex-wrap items-center gap-1 text-xs text-zinc-400 ${className ?? ""}`}
    >
      <Link
        href="/"
        className="flex items-center gap-1 hover:text-gold-300 transition-colors"
      >
        <Home className="h-3.5 w-3.5" />
        <span>Home</span>
      </Link>
      {items.map((item, idx) => (
        <Fragment key={`${item.label}-${idx}`}>
          <ChevronRight className="h-3 w-3 text-zinc-600" />
          {item.href ? (
            <Link
              href={item.href}
              className="hover:text-gold-300 transition-colors line-clamp-1 max-w-[200px]"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-zinc-200 line-clamp-1 max-w-[200px]">
              {item.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}