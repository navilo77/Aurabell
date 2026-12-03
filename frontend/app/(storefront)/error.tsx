"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function StorefrontError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Something went wrong"
      message="An unexpected error occurred while loading this page. Please try again."
      onRetry={reset}
      retryLabel="Try Again"
      className="max-w-md mx-auto"
    />
  );
}