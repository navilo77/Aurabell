"use client";

import { LoadingState } from "@/components/ui/loading-state";

export default function AdminLoading() {
  return (
    <LoadingState label="Loading admin panel..." fullscreen={false} />
  );
}