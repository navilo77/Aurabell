"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { UserRole } from "@/lib/types";
import { hasAnyRole, STORE_ADMIN_ROLES, SUPER_ADMIN_ROLES } from "@/lib/roles";

export default function LoginPage() {
  const router = useRouter();
  const { refetch } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      await apiFetch<{
        access_token: string;
        refresh_token: string;
        token_type: string;
        expires_in: number;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      // Backend sets HttpOnly cookies; fetch authoritative user state (roles + store_ids)
      const user = await apiFetch<{
        id: string;
        email: string;
        roles: UserRole[];
        store_ids: string[];
      }>("/users/me");
      // Refresh auth context
      await refetch();
      // Redirect based on role
      if (hasAnyRole(user.roles, SUPER_ADMIN_ROLES)) {
        router.push("/super-admin");
      } else if (hasAnyRole(user.roles, STORE_ADMIN_ROLES)) {
        router.push("/store-admin");
      } else {
        router.push("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 shadow-lg">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-foreground">Aura Bell</h1>
          <p className="text-sm text-muted-foreground">Sign in to your account</p>
        </div>
        <LoginForm onSubmit={handleSubmit} loading={loading} error={error} />
      </div>
    </div>
  );
}