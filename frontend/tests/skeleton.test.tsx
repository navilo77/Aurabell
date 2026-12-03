// Unit tests for the Skeleton UI component variants.
//
// Uses react-dom/server renderToString, which works in the jsdom
// environment and lets us assert on the rendered class names without
// needing DOM event simulation.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";

import { Skeleton, SkeletonVariant } from "@/components/ui/skeleton";

function renderedClassName(props: React.ComponentProps<typeof Skeleton>): string {
  const html = renderToString(React.createElement(Skeleton, props));
  const match = html.match(/class="([^"]*)"/);
  return match ? match[1] : "";
}

describe("Skeleton — default variant", () => {
  it("renders base pulse styles with no variant specified", () => {
    const className = renderedClassName({});
    expect(className).toContain("animate-pulse");
    expect(className).toContain("rounded-md");
    expect(className).toContain("bg-muted");
  });

  it("renders base pulse styles with explicit 'default' variant", () => {
    const className = renderedClassName({ variant: "default" });
    expect(className).toContain("animate-pulse");
    expect(className).toContain("rounded-md");
    expect(className).toContain("bg-muted");
  });
});

describe("Skeleton — circular variant", () => {
  it("renders as a circular avatar-sized skeleton", () => {
    const className = renderedClassName({ variant: "circular" });
    expect(className).toContain("animate-pulse");
    expect(className).toContain("rounded-full");
    expect(className).toContain("bg-muted");
    expect(className).toContain("h-10");
    expect(className).toContain("w-10");
  });
});

describe("Skeleton — text variant", () => {
  it("renders as a text-line skeleton", () => {
    const className = renderedClassName({ variant: "text" });
    expect(className).toContain("animate-pulse");
    expect(className).toContain("rounded-md");
    expect(className).toContain("bg-muted");
    expect(className).toContain("h-3");
    expect(className).toContain("w-full");
  });
});

describe("Skeleton — button variant", () => {
  it("renders as a button-sized skeleton", () => {
    const className = renderedClassName({ variant: "button" });
    expect(className).toContain("animate-pulse");
    expect(className).toContain("rounded-md");
    expect(className).toContain("bg-muted");
    expect(className).toContain("h-10");
    expect(className).toContain("w-full");
  });
});

describe("Skeleton — className override", () => {
  it("merges custom className with variant styles", () => {
    const className = renderedClassName({ variant: "text", className: "my-custom-class" });
    expect(className).toContain("my-custom-class");
    expect(className).toContain("h-3");
    expect(className).toContain("w-full");
  });

  it("applies custom className when no variant is given", () => {
    const className = renderedClassName({ className: "my-custom-class" });
    expect(className).toContain("my-custom-class");
    expect(className).toContain("animate-pulse");
  });
});

describe("Skeleton — ref forwarding and displayName", () => {
  it("has the expected display name", () => {
    expect(Skeleton.displayName).toBe("Skeleton");
  });

  it("renders a div element", () => {
    const html = renderToString(React.createElement(Skeleton, null));
    expect(html.startsWith("<div")).toBe(true);
  });
});
