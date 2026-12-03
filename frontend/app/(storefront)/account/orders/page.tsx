"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingState } from "@/components/ui/loading-state";

export default function AccountOrdersRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/account");
  }, [router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <LoadingState label="Redirecting..." />
    </div>
  );
}
