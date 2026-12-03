// Route canonicalization and redirect tests.
//
// Tests Next.js App Router route components that use `redirect()` from
// `next/navigation`. `redirect` and `notFound` are mocked so they record
// calls instead of throwing.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect, notFound } from "next/navigation";

// Mock page components (default exports).
import ShopPage from "@/app/(storefront)/shop/page";
import CartAliasPage from "@/app/(storefront)/cart/page";
import ProductDetailRedirectPage from "@/app/(storefront)/shop/[id]/page";

import { apiFetchOptional } from "@/lib/api";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  apiFetchOptional: vi.fn(),
}));

const mockRedirect = vi.mocked(redirect);
const mockNotFound = vi.mocked(notFound);
const mockApiFetchOptional = vi.mocked(apiFetchOptional);

const MOCK_PRODUCT = {
  id: "prod-123",
  store_id: "store-1",
  name: "Test Product",
  slug: "test-product",
  variants: [],
  images: [],
  status: "active",
} as any;

const MOCK_STORE = {
  id: "store-1",
  name: "Test Store",
  slug: "test-store",
  status: "active",
} as any;

beforeEach(() => {
  vi.restoreAllMocks();
  mockRedirect.mockClear();
  mockNotFound.mockClear();
  mockApiFetchOptional.mockReset();
});

describe("Route canonicalization — /shop", () => {
  it("redirects /shop to /stores", () => {
    ShopPage();
    expect(mockRedirect).toHaveBeenCalledWith("/stores");
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});

describe("Route canonicalization — /cart", () => {
  it("redirects /cart to /shop/cart", () => {
    CartAliasPage();
    expect(mockRedirect).toHaveBeenCalledWith("/shop/cart");
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});

describe("Route canonicalization — /shop/[id]", () => {
  it("redirects to /{storeSlug}/products/[id] on success", async () => {
    mockApiFetchOptional
      .mockResolvedValueOnce(MOCK_PRODUCT)   // /products/${id}
      .mockResolvedValueOnce([MOCK_STORE]);   // /stores

    await ProductDetailRedirectPage({
      params: { id: "prod-123" },
      searchParams: {},
    });

    expect(mockRedirect).toHaveBeenCalledWith("/test-store/products/prod-123");
    expect(mockNotFound).not.toHaveBeenCalled();
  });

  it("preserves query parameters on redirect", async () => {
    mockApiFetchOptional
      .mockResolvedValueOnce(MOCK_PRODUCT)
      .mockResolvedValueOnce([MOCK_STORE]);

    await ProductDetailRedirectPage({
      params: { id: "prod-123" },
      searchParams: { utm_source: "newsletter", variant: "red" },
    });

    expect(mockRedirect).toHaveBeenCalledWith(
      "/test-store/products/prod-123?utm_source=newsletter&variant=red"
    );
  });

  it("returns 404 when product not found", async () => {
    mockApiFetchOptional.mockResolvedValueOnce(null);

    await ProductDetailRedirectPage({
      params: { id: "missing-product" },
      searchParams: {},
    });

    expect(mockNotFound).toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("returns 404 when store cannot be resolved (safe 404)", async () => {
    mockApiFetchOptional
      .mockResolvedValueOnce(MOCK_PRODUCT)
      .mockResolvedValueOnce([]); // no stores found

    await ProductDetailRedirectPage({
      params: { id: "prod-123" },
      searchParams: {},
    });

    expect(mockNotFound).toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("returns 404 when product store_id mismatches all stores (safe 404)", async () => {
    const mismatchedProduct = { ...MOCK_PRODUCT, store_id: "nonexistent-store" };
    mockApiFetchOptional
      .mockResolvedValueOnce(mismatchedProduct)
      .mockResolvedValueOnce([MOCK_STORE]); // store-1 doesn't match nonexistent-store

    await ProductDetailRedirectPage({
      params: { id: "prod-123" },
      searchParams: {},
    });

    expect(mockNotFound).toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("returns 404 when /stores endpoint fails", async () => {
    mockApiFetchOptional
      .mockResolvedValueOnce(MOCK_PRODUCT)
      .mockResolvedValueOnce(null); // /stores returns null

    await ProductDetailRedirectPage({
      params: { id: "prod-123" },
      searchParams: {},
    });

    expect(mockNotFound).toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
