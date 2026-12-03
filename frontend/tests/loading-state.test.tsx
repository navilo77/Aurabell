// Accessibility and rendering tests for the LoadingState UI component.
//
// Uses react-dom/server renderToString, which works in the jsdom
// environment and lets us assert on rendered ARIA attributes and
// content without DOM event simulation.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";

import { LoadingState } from "@/components/ui/loading-state";

function renderLoadingState(props: React.ComponentProps<typeof LoadingState>): string {
  return renderToString(React.createElement(LoadingState, props));
}

describe("LoadingState — rendering and content", () => {
  it("renders the loader icon", () => {
    const html = renderLoadingState({});
    expect(html).toContain("animate-spin");
    expect(html).toContain("lucide-loader-circle");
  });

  it("renders the default label", () => {
    const html = renderLoadingState({});
    expect(html).toContain("Loading...");
  });

  it("renders a custom label", () => {
    const html = renderLoadingState({ label: "Loading products..." });
    expect(html).toContain("Loading products...");
  });

  it("omits label text when empty string provided", () => {
    const html = renderLoadingState({ label: "" });
    expect(html).not.toContain("Loading...");
  });
});

describe("LoadingState — ARIA and accessibility", () => {
  it("marks container as a status region", () => {
    const html = renderLoadingState({});
    expect(html).toMatch(/role="status"/);
  });

  it("sets aria-live to polite", () => {
    const html = renderLoadingState({});
    expect(html).toMatch(/aria-live="polite"/);
  });

  it("applies min-h-screen when fullscreen is true", () => {
    const html = renderLoadingState({ fullscreen: true });
    expect(html).toContain("min-h-screen");
  });

  it("does not apply min-h-screen when fullscreen is false", () => {
    const html = renderLoadingState({ fullscreen: false });
    expect(html).not.toContain("min-h-screen");
  });

  it("merges custom className", () => {
    const html = renderLoadingState({ className: "my-loading-class" });
    expect(html).toContain("my-loading-class");
    expect(html).toContain("animate-spin");
  });
});

describe("LoadingState — API compatibility", () => {
  it("accepts all props without crashing", () => {
    const html = renderLoadingState({
      label: "Loading...",
      className: "custom",
      fullscreen: true,
    });
    expect(html).toContain("Loading...");
    expect(html).toContain("custom");
    expect(html).toContain("min-h-screen");
  });
});
