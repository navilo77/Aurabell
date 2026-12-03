// Accessibility and rendering tests for the ErrorState UI component.
//
// Uses react-dom/server renderToString, which works in the jsdom
// environment and lets us assert on rendered ARIA attributes and
// content without DOM event simulation.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";

import { ErrorState } from "@/components/ui/error-state";

function renderErrorState(props: React.ComponentProps<typeof ErrorState>): string {
  return renderToString(React.createElement(ErrorState, props));
}

describe("ErrorState — rendering and content", () => {
  it("renders the default title", () => {
    const html = renderErrorState({});
    expect(html).toContain("Something went wrong");
  });

  it("renders a custom title", () => {
    const html = renderErrorState({ title: "Cart error" });
    expect(html).toContain("Cart error");
  });

  it("renders the message when provided", () => {
    const html = renderErrorState({ message: "Failed to load products" });
    expect(html).toContain("Failed to load products");
  });

  it("omits the message paragraph when not provided", () => {
    const html = renderErrorState({ title: "Error" });
    expect(html).not.toContain("Failed to load products");
  });

  it("renders the default retry button label", () => {
    const html = renderErrorState({ onRetry: vi.fn() });
    expect(html).toContain("Try again");
  });

  it("renders a custom retry button label", () => {
    const html = renderErrorState({ onRetry: vi.fn(), retryLabel: "Refresh" });
    expect(html).toContain("Refresh");
  });

  it("omits the retry button when onRetry is not provided", () => {
    const html = renderErrorState({ title: "Error" });
    expect(html).not.toContain("Try again");
  });
});

describe("ErrorState — ARIA and accessibility", () => {
  it("marks container as an alert region", () => {
    const html = renderErrorState({});
    expect(html).toMatch(/role="alert"/);
  });

  it("renders the alert icon", () => {
    const html = renderErrorState({});
    expect(html).toContain("lucide-circle-alert");
  });
});

describe("ErrorState — retry button presence", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a button when onRetry is provided", () => {
    const html = renderErrorState({ onRetry: vi.fn(), retryLabel: "Try again" });
    expect(html).toMatch(/<button/);
    expect(html).toContain("Try again");
  });

  it("renders no button when onRetry is not provided", () => {
    const html = renderErrorState({ title: "Error" });
    expect(html).not.toMatch(/<button/);
  });
});

describe("ErrorState — API compatibility", () => {
  it("accepts all props without crashing", () => {
    const html = renderErrorState({
      title: "Error",
      message: "Something failed",
      onRetry: vi.fn(),
      retryLabel: "Retry",
      className: "custom-error",
    });
    expect(html).toContain("Error");
    expect(html).toContain("Something failed");
    expect(html).toContain("Retry");
    expect(html).toContain("custom-error");
  });
});
