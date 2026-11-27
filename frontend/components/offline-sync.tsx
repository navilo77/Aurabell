"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { drainQueue } from "@/lib/offline/sync";
import { listPendingMutations } from "@/lib/offline/db";

/**
 * Offline sync controller.
 * - Drains the mutation queue on login and on online/focus events.
 * - Periodically drains while online.
 * - Renders a small pending-count badge when mutations are queued.
 */
export function OfflineSync() {
  const { user } = useAuth();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (!user) return;

    const drain = () => drainQueue(user.id);
    drain();

    const handleOnline = () => drain();
    const handleFocus = () => drain();

    window.addEventListener("online", handleOnline);
    window.addEventListener("focus", handleFocus);

    let interval: ReturnType<typeof setInterval> | null = null;
    if (navigator.onLine) {
      interval = setInterval(drain, 30000);
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("focus", handleFocus);
      if (interval) clearInterval(interval);
    };
  }, [user?.id]);

  useEffect(() => {
    const updateCount = async () => {
      try {
        const rows = await listPendingMutations();
        setPending(rows.filter((r) => r.status === "pending").length);
      } catch {
        setPending(0);
      }
    };
    updateCount();
    const id = setInterval(updateCount, 30000);
    return () => clearInterval(id);
  }, []);

  if (!pending) return null;
  return (
    <div
      className="fixed bottom-4 right-4 z-50 bg-amber-900 text-white px-3 py-2 rounded text-sm shadow-lg"
      title={pending > 1 ? `${pending} mutations queued` : "1 mutation queued"}
    >
      {pending} offline change{pending !== 1 ? "s" : ""} queued
    </div>
  );
}