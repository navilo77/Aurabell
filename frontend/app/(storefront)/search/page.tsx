import { Suspense } from "react";
import { SearchPageClient } from "./search-client";
import { LoadingState } from "@/components/ui/loading-state";

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center">
        <LoadingState label="Searching products..." />
      </div>
    }>
      <SearchPageClient />
    </Suspense>
  );
}