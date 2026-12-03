"use client";

import { LoadingState } from "@/components/ui/loading-state";

export default function StoreLoading() {
  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f7f6f0] flex items-center justify-center">
      <LoadingState label="Loading boutique..." fullscreen={false} />
    </div>
  );
}
