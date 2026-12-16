"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetchOptional } from "@/lib/api";
import { hasAnyRole } from "@/lib/roles";
import { UserRole } from "@/lib/types";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";

type AccessState = "loading" | "unauthenticated" | "denied" | "authorized";

export function RoleGuard({
  allowed,
  children,
}: {
  allowed: UserRole[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [access, setAccess] = useState<AccessState>("loading");

  useEffect(() => {
    let mounted = true;
    (async () => {
      const user = await apiFetchOptional<{ roles: UserRole[] }>("/users/me");
      if (!mounted) {
        return;
      }
      if (user === null) {
        router.replace("/login");
        setAccess("unauthenticated");
        return;
      }
      setAccess(hasAnyRole(user.roles, allowed) ? "authorized" : "denied");
    })();
    return () => {
      mounted = false;
    };
  }, [allowed, router]);

  if (access === "loading") {
    return <LoadingState label="Checking access..." fullscreen />;
  }

  if (access === "unauthenticated") {
    return null;
  }

  if (access === "denied") {
    return (
      <ErrorState
        title="Access denied"
        message="You do not have permission to access this area."
      />
    );
  }

  return <>{children}</>;
}
