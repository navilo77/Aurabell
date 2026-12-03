// Vitest global test setup.
//
// Unit tests run in the "jsdom" environment, which provides a full `window`.
// `window.location` is replaced with a plain object so that auth-flow
// redirects (setting `window.location.href`) do not trigger jsdom's
// unimplemented document navigation. `window.dispatchEvent` and
// `window.addEventListener` work natively via jsdom and preserve actual
// event dispatch behavior: listeners registered with addEventListener are
// invoked when dispatchEvent is called.
//
// Enable React's act() for component testing with createRoot.
if (
  typeof process !== "undefined" &&
  (process as { env?: Record<string, string> }).env
) {
  (process.env as Record<string, string>).IS_REACT_ACT_ENVIRONMENT = "1";
}

export function resetWindow(): void {
  if (typeof window !== "undefined") {
    (window as unknown as { location: { href: string } }).location = {
      href: "",
    };
  }
}

resetWindow();
