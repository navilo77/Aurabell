// Unit tests for the frontend API-fetch layer (lib/api.ts).
//
// These tests mock the network boundary (globalThis.fetch) and never hit a
// real backend. They run under the "node" environment configured in
// vitest.config.ts; the window stub comes from tests/setup.ts.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiFetch, apiFetchOptional } from "@/lib/api";
import { resetWindow } from "./setup";

// ─── Helpers ───

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function errorResponse(status: number, body?: unknown): Response {
  return new Response(JSON.stringify(body ?? { detail: "error" }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// ─── apiFetch ───

describe("apiFetch", () => {
  beforeEach(() => {
    resetWindow();
    vi.restoreAllMocks();
  });

  it("sends credentials:include and no Authorization header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    globalThis.fetch = fetchMock;

    await apiFetch("/cart", { method: "GET" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1];
    expect(init.credentials).toBe("include");
    expect(init.headers).not.toHaveProperty("Authorization");
    expect(JSON.stringify(init.headers)).not.toMatch(/bearer/i);
  });

  it("returns parsed JSON on a successful response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 7, name: "bell" }));
    globalThis.fetch = fetchMock;

    const result = await apiFetch<{ id: number; name: string }>("/products/7");

    expect(result).toEqual({ id: 7, name: "bell" });
    // Request is prefixed with the API base path.
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/products/7");
  });

  it("sets Content-Type: application/json when a body is present", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ created: true }));
    globalThis.fetch = fetchMock;

    await apiFetch("/cart/items", {
      method: "POST",
      body: JSON.stringify({ productId: 1, qty: 2 }),
    });

    const init = fetchMock.mock.calls[0][1];
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ productId: 1, qty: 2 }));
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json",
    );
    expect(init.credentials).toBe("include");
  });

  it("returns undefined for a 204 No Content response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock;

    const result = await apiFetch<void>("/cart/items/1", { method: "DELETE" });

    expect(result).toBeUndefined();
  });

  it("throws with the server detail on a non-2xx response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(errorResponse(400, { detail: "Quantity must be positive" }));
    globalThis.fetch = fetchMock;

    await expect(apiFetch("/cart/items", { method: "POST" })).rejects.toThrow(
      "Quantity must be positive",
    );
  });

  it("attaches the HTTP status to the thrown error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(errorResponse(404, { detail: "Not found" }));
    globalThis.fetch = fetchMock;

    const error = await apiFetch("/products/999").catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as { status?: number }).status).toBe(404);
  });

  it("falls back to a generic message when the error body has no detail", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("not json", { status: 500 }));
    globalThis.fetch = fetchMock;

    await expect(apiFetch("/cart")).rejects.toThrow("API error: 500");
  });

  it("401 → refresh → retry once → success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(401, { detail: "expired" }))
      .mockResolvedValueOnce(jsonResponse({ access_token: "new" }))
      .mockResolvedValueOnce(jsonResponse({ data: "retried" }));
    globalThis.fetch = fetchMock;

    const result = await apiFetch<{ data: string }>("/cart", { method: "GET" });

    expect(result).toEqual({ data: "retried" });
    // 3 calls: original, refresh, retry.
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // Refresh call targets the refresh endpoint with credentials.
    const refreshCall = fetchMock.mock.calls[1];
    expect(refreshCall[0]).toContain("/auth/refresh");
    expect(refreshCall[1].credentials).toBe("include");
    // Retry preserves the original method and path.
    const retryCall = fetchMock.mock.calls[2];
    expect(retryCall[0]).toContain("/cart");
    expect(retryCall[1].method).toBe("GET");
  });

  it("401 → refresh fails → session terminated, throws", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(401))
      .mockResolvedValueOnce(errorResponse(401, { detail: "refresh expired" }));
    globalThis.fetch = fetchMock;

    await expect(apiFetch("/cart", { method: "GET" })).rejects.toThrow();

    // 3 calls: original + refresh + best-effort logout (no retry of /cart).
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // The original request is never retried after refresh failure.
    const cartCalls = fetchMock.mock.calls.filter((c) => c[0].toString().includes("/cart"));
    expect(cartCalls).toHaveLength(1);
    // Session is cleared server-side via a credentials-included logout.
    const logoutCall = fetchMock.mock.calls[2];
    expect(logoutCall[0]).toContain("/auth/logout");
    expect(logoutCall[1].credentials).toBe("include");
    // User is redirected to the login page.
    expect(globalThis.window.location.href).toBe("/login");
  });

  it("concurrent 401s share a single refresh", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(401))
      .mockResolvedValueOnce(errorResponse(401))
      .mockResolvedValueOnce(jsonResponse({ access_token: "new" }))
      .mockResolvedValueOnce(jsonResponse({ data: "a" }))
      .mockResolvedValueOnce(jsonResponse({ data: "b" }));
    globalThis.fetch = fetchMock;

    const [r1, r2] = await Promise.all([
      apiFetch<{ data: string }>("/cart", { method: "GET" }),
      apiFetch<{ data: string }>("/cart", { method: "GET" }),
    ]);

    expect(r1).toEqual({ data: "a" });
    expect(r2).toEqual({ data: "b" });
    // 5 calls: 2 originals + 1 refresh + 2 retries.
    expect(fetchMock).toHaveBeenCalledTimes(5);
    // Refresh happens exactly once.
    const refreshUrls = fetchMock.mock.calls
      .map((c) => c[0])
      .filter((u) => u.toString().includes("/auth/refresh"));
    expect(refreshUrls).toHaveLength(1);
  });

  it("refresh endpoint does not recursively refresh", async () => {
    const fetchMock = vi.fn().mockResolvedValue(errorResponse(401));
    globalThis.fetch = fetchMock;

    await expect(apiFetch("/auth/refresh", { method: "POST" })).rejects.toThrow();

    // Only 1 call — no recursive refresh on /auth/refresh 401.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("network error is thrown, not treated as auth failure", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    globalThis.fetch = fetchMock;

    await expect(apiFetch("/cart", { method: "GET" })).rejects.toThrow("Failed to fetch");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // No redirect on a network failure.
    expect(globalThis.window.location.href).toBe("");
  });
});

// ─── apiFetchOptional ───

describe("apiFetchOptional", () => {
  beforeEach(() => {
    resetWindow();
    vi.restoreAllMocks();
  });

  it("returns parsed JSON on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 3 }));
    globalThis.fetch = fetchMock;

    const result = await apiFetchOptional<{ id: number }>("/products/3");

    expect(result).toEqual({ id: 3 });
  });

  it("returns null on a non-2xx response instead of throwing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(errorResponse(404, { detail: "missing" }));
    globalThis.fetch = fetchMock;

    const result = await apiFetchOptional("/products/404");

    expect(result).toBeNull();
  });

  it("returns null when refresh fails after a 401 (no redirect)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(401))
      .mockResolvedValueOnce(errorResponse(401));
    globalThis.fetch = fetchMock;

    const result = await apiFetchOptional("/cart");

    expect(result).toBeNull();
    // Optional path must not trigger the auth-failure redirect.
    expect(globalThis.window.location.href).toBe("");
  });

  it("returns null when the post-refresh retry is non-2xx (does not throw)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(401))
      .mockResolvedValueOnce(jsonResponse({ access_token: "new" }))
      .mockResolvedValueOnce(errorResponse(500, { detail: "boom" }));
    globalThis.fetch = fetchMock;

    const result = await apiFetchOptional("/cart");

    expect(result).toBeNull();
  });
});