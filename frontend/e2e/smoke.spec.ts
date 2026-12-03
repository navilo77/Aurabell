import { test, expect } from "@playwright/test";

// Minimal smoke test: verifies the Next.js app actually starts and serves the
// public storefront home page. No backend, login, seed data, or external
// services are required — the assertions target stable, always-rendered
// application markup (document title + the hero <h1>).
test("home page serves the Aura Bell storefront", async ({ page }) => {
  const response = await page.goto("/");

  // The document was served successfully (2xx/3xx, not a server error).
  expect(response, "navigation should return a response").not.toBeNull();
  expect(response!.status()).toBeLessThan(400);

  // Stable, app-level assertions (independent of backend data / animation).
  await expect(page).toHaveTitle(/Aura Bell/i);
  await expect(page.getByRole("heading", { level: 1, name: /AURA BELL/i })).toBeVisible();
});