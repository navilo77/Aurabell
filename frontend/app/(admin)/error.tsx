"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Something went wrong"
      message="An unexpected error occurred in the admin panel. Please try again."
      onRetry={reset}
      retryLabel="Try Again"
      className="max-w-md mx-auto"
    />
  );
}