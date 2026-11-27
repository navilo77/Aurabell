import { apiFetch } from "@/lib/api";
import { enqueueMutation } from "@/lib/offline/db";

/**
 * Execute a mutating request with offline queue fallback.
 *
 * - Guests (no userId): plain apiFetch — nothing to queue.
 * - Online success: return apiFetch result.
 * - Network error / offline: enqueue the mutation via IndexedDB and return { queued: true }.
 * - HTTP error (4xx/5xx): rethrow — not queued (server-side failure).
 */
export async function mutateWithOffline({
  endpoint,
  init,
  userId,
  type,
}: {
  endpoint: string;
  init: RequestInit;
  userId: string | null;
  type: string;
}): Promise<{ queued: true } | null> {
  if (!userId) {
    await apiFetch(endpoint, init);
    return null;
  }

  try {
    await apiFetch(endpoint, init);
    return null;
  } catch (err: any) {
    const isNetworkError =
      err instanceof TypeError ||
      (err.message && /network|fetch/i.test(err.message)) ||
      typeof navigator !== "undefined" && !navigator.onLine;

    if (isNetworkError) {
      let payload: unknown;
      try {
        payload = init.body ? JSON.parse(init.body as string) : undefined;
      } catch {
        payload = undefined;
      }

      await enqueueMutation({
        user_id: userId,
        type,
        endpoint,
        method: init.method || "GET",
        payload,
      });
      return { queued: true };
    }

    throw err;
  }
}