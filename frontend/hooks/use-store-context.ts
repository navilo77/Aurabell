"use client";

import { useEffect, useState } from "react";
import { apiFetch, apiFetchOptional } from "@/lib/api";
import { StoreRead, UserProfileRead } from "@/lib/types";

interface StoreContextValue {
  store: StoreRead | null;
  user: UserProfileRead | null;
  loading: boolean;
  error: string | null;
}

export function useStoreContext(): StoreContextValue {
  const [store, setStore] = useState<StoreRead | null>(null);
  const [user, setUser] = useState<UserProfileRead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchContext = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch user profile with store_ids
        const userData = await apiFetchOptional<UserProfileRead>("/users/me");
        
        if (cancelled) return;

        if (!userData) {
          setError("Not authenticated");
          setLoading(false);
          return;
        }

        setUser(userData);

        // Check if user has any store assigned
        const storeIds = userData.store_ids || [];
        
        if (storeIds.length === 0) {
          setError("No store assigned to your account");
          setLoading(false);
          return;
        }

        // Fetch the first store (store_ids[0])
        const storeData = await apiFetch<StoreRead>(`/stores/id/${storeIds[0]}`);
        
        if (cancelled) return;
        
        setStore(storeData);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load store context");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchContext();

    return () => {
      cancelled = true;
    };
  }, []);

  return { store, user, loading, error };
}