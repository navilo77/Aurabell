"use client";

import { AuthProvider } from "@/lib/auth-context";
import { OfflineSync } from "@/components/offline-sync";
import { ReactNode } from "react";

interface AuthWrapperProps {
  children: ReactNode;
}

export function AuthWrapper({ children }: AuthWrapperProps) {
  return (
    <AuthProvider>
      {children}
      <OfflineSync />
    </AuthProvider>
  );
}