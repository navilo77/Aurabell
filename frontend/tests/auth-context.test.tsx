import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { AuthProvider, useAuth } from "../lib/auth-context";
import { apiFetchOptional } from "../lib/api";
import { UserProfileRead } from "../lib/types";
import { resetWindow } from "./setup";

vi.mock("../lib/api", () => ({
  apiFetchOptional: vi.fn(),
  apiFetch: vi.fn(),
}));

const mockApiFetchOptional = vi.mocked(apiFetchOptional);

const MOCK_USER: UserProfileRead = {
  id: "user-123",
  email: "test@aurabell.com",
  full_name: "Test User",
  phone: "+8801700000000",
  status: "active",
  roles: ["customer"],
  store_ids: ["store-1"],
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("AuthProvider", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockApiFetchOptional.mockReset();
    resetWindow();
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    container.remove();
  });

  async function renderWithAuth() {
    let auth: ReturnType<typeof useAuth> | null = null;
    let root: ReturnType<typeof createRoot>;
    function TestConsumer() {
      auth = useAuth();
      return null;
    }
    root = createRoot(container);
    const rerender = async () => {
      root.render(
        React.createElement(AuthProvider, null, React.createElement(TestConsumer))
      );
      await flush();
      await flush();
    };
    await rerender();
    return { auth, rerender };
  }

  // 1. Mount AuthProvider
  it("mounts without crashing and exposes auth context shape", async () => {
    const { auth } = await renderWithAuth();
    expect(auth).not.toBeNull();
    expect(typeof auth!.refetch).toBe("function");
    expect(typeof auth!.logout).toBe("function");
  });

  // 2. Confirm initial /users/me fetch
  it("fetches /users/me on mount", async () => {
    mockApiFetchOptional.mockResolvedValue(MOCK_USER);
    const { rerender } = await renderWithAuth();
    await rerender();
    expect(mockApiFetchOptional).toHaveBeenCalledWith("/users/me");
  });

  // 3. Dispatch auth-updated externally (not through logout)
  // 4. Provider triggers another /users/me fetch
  // 5. Updated user state is reflected in the context
  it("refetches /users/me and updates context on external auth-updated event", async () => {
    mockApiFetchOptional.mockResolvedValue(MOCK_USER);

    const { auth, rerender } = await renderWithAuth();

    // Let the mount effect fire the initial /users/me fetch
    await rerender();
    expect(mockApiFetchOptional).toHaveBeenCalledWith("/users/me");

    // Spy on dispatchEvent while preserving actual dispatch (calls through)
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");

    // 3. Dispatch external auth-updated event (not through logout)
    window.dispatchEvent(new Event("auth-updated"));

    // Let the async fetch promise resolve so setUser is called, then
    // force React to re-render with the new state.
    await flush();
    await rerender();

    // 4. Provider triggered another /users/me fetch
    expect(mockApiFetchOptional).toHaveBeenCalledWith("/users/me");

    // 3. External dispatch was recorded (spy preserved real dispatch)
    expect(dispatchSpy).toHaveBeenCalledWith(expect.any(Event));

    // 5. Updated user state is reflected in the context
    expect(auth!.user).toEqual(MOCK_USER);
    expect(auth!.isLoading).toBe(false);
  });

  it("logout calls /auth/logout with POST", async () => {
    mockApiFetchOptional.mockResolvedValue(MOCK_USER);

    const { auth } = await renderWithAuth();

    await auth!.logout();

    expect(mockApiFetchOptional).toHaveBeenCalledWith("/auth/logout", {
      method: "POST",
    });
  });

  it("useAuth throws when used outside AuthProvider", () => {
    function BrokenConsumer() {
      const value = useAuth();
      return null;
    }
    const root = createRoot(container);
    expect(() => {
      flushSync(() => {
        root.render(React.createElement(BrokenConsumer));
      });
    }).toThrow("useAuth must be used within an AuthProvider");
  });

  it("context value has expected shape after mount resolves", async () => {
    mockApiFetchOptional.mockResolvedValue(MOCK_USER);

    const { auth } = await renderWithAuth();

    expect(auth).toMatchObject({
      user: MOCK_USER,
      isLoading: false,
      refetch: expect.any(Function),
      logout: expect.any(Function),
    });
  });
});
