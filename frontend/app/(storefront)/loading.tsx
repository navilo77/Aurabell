"use client";

import { LoadingState } from "@/components/ui/loading-state";

export default function StorefrontLoading() {
  return (
    <LoadingState label="Loading..." fullscreen={false} />
  );
}