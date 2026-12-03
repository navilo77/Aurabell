// Accessibility tests for the EmptyState UI component.
//
// Uses react-dom/server renderToString, which works in the jsdom
// environment and lets us assert on rendered ARIA attributes and
// heading structure without DOM event simulation.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";

import { EmptyState } from "@/components/ui/empty-state";

function renderEmptyState(props: React.ComponentProps<typeof EmptyState>): string {
  return renderToString(React.createElement(EmptyState, props));
}

describe("EmptyState — accessible heading and message", () => {
  it("renders the title in an h3 heading", () => {
    const html = renderEmptyState({ title: "No categories found" });
    expect(html).toContain("<h3");
    expect(html).toContain("No categories found");
  });

  it("renders the description in a paragraph", () => {
    const html = renderEmptyState({
      title: "No categories found",
      description: "Categories will appear here once they are available.",
    });
    expect(html).toContain("Categories will appear here once they are available.");
  });

  it("omits the description paragraph when not provided", () => {
    const html = renderEmptyState({ title: "No categories found" });
    expect(html).not.toContain("Categories will appear here once they are available.");
  });
});

describe("EmptyState — ARIA region and labeling", () => {
  it("marks the container as a region labeled by the title", () => {
    const html = renderEmptyState({ title: "No stores available" });
    expect(html).toMatch(/role="region"/);
    expect(html).toMatch(/aria-labelledby="[^"]+"/);
  });

  it("associates the description with the region via aria-describedby", () => {
    const html = renderEmptyState({
      title: "Your cart is empty",
      description: "Browse our flagship boutiques and add products to your shared cart.",
    });
    expect(html).toMatch(/aria-describedby="[^"]+"/);
  });

  it("does not set aria-describedby when no description is provided", () => {
    const html = renderEmptyState({ title: "No saved addresses" });
    expect(html).not.toMatch(/aria-describedby/);
  });
});

describe("EmptyState — icon handling", () => {
  it("hides decorative icons from screen readers with aria-hidden", () => {
    const html = renderEmptyState({
      icon: <svg className="h-7 w-7" />,
      title: "Your cart is empty",
    });
    expect(html).toMatch(/aria-hidden="true"/);
  });

  it("omits the icon wrapper entirely when no icon is provided", () => {
    const html = renderEmptyState({ title: "No categories found" });
    expect(html).not.toMatch(/aria-hidden/);
  });
});

describe("EmptyState — action link", () => {
  it("renders an anchor with the action label as accessible name", () => {
    const html = renderEmptyState({
      title: "Your cart is empty",
      actionLabel: "Start Shopping",
      actionHref: "/shop",
    });
    expect(html).toMatch(/<a[^>]*href="\/shop"/);
    expect(html).toContain("Start Shopping");
  });

  it("omits the action link when actionHref is missing", () => {
    const html = renderEmptyState({
      title: "Your cart is empty",
      actionLabel: "Start Shopping",
    });
    expect(html).not.toMatch(/href="\/shop"/);
  });

  it("omits the action link when actionLabel is missing", () => {
    const html = renderEmptyState({
      title: "Your cart is empty",
      actionHref: "/shop",
    });
    expect(html).not.toMatch(/href="\/shop"/);
  });
});
