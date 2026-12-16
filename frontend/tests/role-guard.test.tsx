import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { RoleGuard } from "@/components/role-guard";
import {
  STORE_ADMIN_ROLES,
  SUPER_ADMIN_ROLES,
  STORE_ADMIN_ACCESS_ROLES,
  hasAnyRole,
} from "@/lib/roles";
import { apiFetchOptional } from "@/lib/api";
import { UserRole } from "@/lib/types";

const mockReplace = vi.fn();
const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: vi.fn(),
  }),
}));

vi.mock("@/lib/api", () => ({
  apiFetchOptional: vi.fn(),
}));

const mockApiFetchOptional = vi.mocked(apiFetchOptional);

const CHILDREN = React.createElement("div", { "data-testid": "protected-content" }, "Protected Content");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function renderGuard(allowed: UserRole[]) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(React.createElement(RoleGuard, { allowed, children: CHILDREN }));
  return { root, container };
}

beforeEach(() => {
  vi.restoreAllMocks();
  mockReplace.mockClear();
  mockPush.mockClear();
  mockApiFetchOptional.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("RoleGuard — loading state", () => {
  it("renders LoadingState with role='status' element on initial render", () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["super_admin"] });
    const html = renderToString(
      React.createElement(RoleGuard, { allowed: STORE_ADMIN_ACCESS_ROLES, children: CHILDREN })
    );
    expect(html).toMatch(/role="status"/);
    expect(html).toContain("Checking access...");
    expect(html).not.toContain("Protected Content");
  });

  it("does not flash protected content during loading", () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["store_manager"] });
    const html = renderToString(
      React.createElement(RoleGuard, { allowed: STORE_ADMIN_ROLES, children: CHILDREN })
    );
    expect(html).not.toContain("Protected Content");
  });
});

describe("RoleGuard — unauthenticated", () => {
  it("redirects to /login when apiFetchOptional returns null", async () => {
    mockApiFetchOptional.mockResolvedValue(null);
    renderGuard(STORE_ADMIN_ROLES);
    await flush();
    await flush();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });
});

describe("RoleGuard — authenticated but unauthorized", () => {
  it("renders ErrorState 'Access denied' when user role not in allowed", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["customer"] });
    const { container } = renderGuard(STORE_ADMIN_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Access denied");
    expect(container.innerHTML).toContain("You do not have permission to access this area.");
    expect(container.innerHTML).not.toContain("Protected Content");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe("RoleGuard — authorized Store Admin access", () => {
  it("renders children when user has store_manager role with STORE_ADMIN_ACCESS_ROLES", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["store_manager"] });
    const { container } = renderGuard(STORE_ADMIN_ACCESS_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Protected Content");
    expect(container.innerHTML).not.toContain("Access denied");
  });

  it("renders children when user has owner role with STORE_ADMIN_ACCESS_ROLES", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["owner"] });
    const { container } = renderGuard(STORE_ADMIN_ACCESS_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Protected Content");
  });

  it("renders children when user has store_admin role with STORE_ADMIN_ACCESS_ROLES", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["store_admin"] });
    const { container } = renderGuard(STORE_ADMIN_ACCESS_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Protected Content");
  });
});

describe("RoleGuard — Super Admin cross-access to store-admin", () => {
  it("allows super_admin access to store-admin area (STORE_ADMIN_ACCESS_ROLES includes super_admin)", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["super_admin"] });
    const { container } = renderGuard(STORE_ADMIN_ACCESS_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Protected Content");
    expect(container.innerHTML).not.toContain("Access denied");
  });
});

describe("RoleGuard — authorized Super Admin access to super-admin", () => {
  it("allows super_admin access to super-admin area with SUPER_ADMIN_ROLES", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["super_admin"] });
    const { container } = renderGuard(SUPER_ADMIN_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Protected Content");
    expect(container.innerHTML).not.toContain("Access denied");
  });
});

describe("RoleGuard — Store Admin denied super-admin", () => {
  it("denies store_manager access to super-admin area", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["store_manager"] });
    const { container } = renderGuard(SUPER_ADMIN_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Access denied");
    expect(container.innerHTML).not.toContain("Protected Content");
  });

  it("denies owner access to super-admin area", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["owner"] });
    const { container } = renderGuard(SUPER_ADMIN_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Access denied");
  });

  it("denies store_admin access to super-admin area", async () => {
    mockApiFetchOptional.mockResolvedValue({ roles: ["store_admin"] });
    const { container } = renderGuard(SUPER_ADMIN_ROLES);
    await flush();
    await flush();
    expect(container.innerHTML).toContain("Access denied");
  });
});

describe("RoleGuard — existing role behavior intact", () => {
  it("preserves STORE_ADMIN_ROLES array", () => {
    expect(STORE_ADMIN_ROLES).toEqual(["store_manager", "owner", "store_admin"]);
  });

  it("preserves SUPER_ADMIN_ROLES array", () => {
    expect(SUPER_ADMIN_ROLES).toEqual(["super_admin"]);
  });

  it("hasAnyRole returns true when user role is in allowed", () => {
    expect(hasAnyRole(["store_manager"], STORE_ADMIN_ROLES)).toBe(true);
    expect(hasAnyRole(["super_admin"], SUPER_ADMIN_ROLES)).toBe(true);
  });

  it("hasAnyRole returns false when user role not in allowed", () => {
    expect(hasAnyRole(["customer"], STORE_ADMIN_ROLES)).toBe(false);
    expect(hasAnyRole(["store_manager"], SUPER_ADMIN_ROLES)).toBe(false);
    expect(hasAnyRole([], STORE_ADMIN_ROLES)).toBe(false);
  });

  it("hasAnyRole returns false for undefined roles", () => {
    expect(hasAnyRole(undefined, STORE_ADMIN_ROLES)).toBe(false);
  });
});
