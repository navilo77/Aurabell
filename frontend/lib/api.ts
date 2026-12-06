export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isRefreshEndpoint = path === "/auth/refresh";

  const res = await fetchRaw(path, options);

  if (res.status === 401 && !isRefreshEndpoint) {
    const refreshed = await refreshSession();
    if (refreshed) {
      // Retry the original request once, preserving method/body/headers
      const retried = await fetchRaw(path, options);
      return parseResponse(retried);
    }
    // Refresh failed: end the auth lifecycle
    await handleAuthFailure();
    throw new Error("Session expired: refresh failed");
  }

  return parseResponse(res);
}

export async function apiFetchOptional<T>(path: string, options: RequestInit = {}): Promise<T | null> {
  const isRefreshEndpoint = path === "/auth/refresh";

  const res = await fetchRaw(path, options);

  if (res.status === 401 && !isRefreshEndpoint) {
    const refreshed = await refreshSession();
    if (refreshed) {
      const retried = await fetchRaw(path, options);
      if (!retried.ok) {
        return null;
      }
      return parseResponse(retried);
    }
    // Return null instead of triggering auth failure redirect
    return null;
  }

  if (!res.ok) {
    return null;
  }

  return parseResponse(res);
}

const API_BASE_URL =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) ||
  "http://127.0.0.1:8000";

async function fetchRaw(path: string, options: RequestInit = {}): Promise<Response> {
  const url =
    typeof window === "undefined"
      ? `${API_BASE_URL}/api/v1${path}`
      : `/api/v1${path}`;
  return fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...options.headers,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errorBody: unknown = await res.json().catch(() => ({}));
    const message = extractErrorMessage(errorBody, res.status);
    const error = new Error(message);
    (error as { status?: number }).status = res.status;
    throw error;
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

/**
 * Extract a human-readable message from common API error shapes:
 * - FastAPI HTTPException: { detail: "msg" } or { detail: { detail: "msg", code } }
 * - FastAPI validation error: { detail: [{ msg, loc, ... }] }
 * - Generic: { message: "msg" }
 * Falls back to a status-based message so callers never render "[object Object]".
 */
function extractErrorMessage(body: unknown, status: number): string {
  const fallback = `API error: ${status}`;

  const readString = (value: unknown): string | null =>
    typeof value === "string" && value.trim() !== "" ? value : null;

  if (!body || typeof body !== "object") {
    return fallback;
  }

  const obj = body as Record<string, unknown>;
  const detail = obj.detail;

  // Plain string detail (or generic message field)
  const direct = readString(detail) ?? readString(obj.message);
  if (direct) return direct;

  // Nested object detail: { detail: { detail: "msg", code: "..." } }
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const nested = detail as Record<string, unknown>;
    const nestedMessage = readString(nested.detail) ?? readString(nested.message);
    if (nestedMessage) return nestedMessage;
  }

  // FastAPI validation array: { detail: [{ type, loc, msg, ... }] }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (item && typeof item === "object") {
          const entry = item as Record<string, unknown>;
          return readString(entry.msg) ?? readString(entry.message) ?? readString(entry.detail);
          }
        return readString(item);
      })
      .filter((m): m is string => Boolean(m));
    if (messages.length > 0) return messages.join("; ");
  }

  return fallback;
}

// ─── Refresh lifecycle ───

// Shared refresh promise so concurrent 401s coalesce into a single
// /auth/refresh request. Null when no refresh is in-flight.
let refreshPromise: Promise<void> | null = null;

async function refreshSession(): Promise<boolean> {
  // If a refresh is already in-flight, all callers wait on the same promise
  if (refreshPromise) {
    try {
      await refreshPromise;
      return true;
    } catch {
      return false;
    }
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`Refresh failed: ${res.status}`);
      }
    } finally {
      refreshPromise = null;
    }
  })();

  try {
    await refreshPromise;
    return true;
  } catch {
    return false;
  }
}

async function handleAuthFailure(): Promise<void> {
  // Best-effort server-side session clearing
  try {
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Ignore - best effort
  }

  if (typeof window !== "undefined") {
    window.location.href = "/login";
  }
}
