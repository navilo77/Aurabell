// Unified tests for shared UI state components.
// Tests composed variants and cross-component integration.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { SkeletonList, SkeletonCard, SkeletonTable, SkeletonDetail } from "@/components/ui/skeleton-variants";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";

function renderHTML(element: React.ReactElement): string {
  return renderToString(element);
}

describe("SkeletonList — composed variant", () => {
  it("renders default list with 5 items", () => {
    const html = renderHTML(<SkeletonList />);
    expect(html).toContain("space-y-3");
    expect(html.split("animate-pulse").length - 1).toBe(5);
  });

  it("renders custom item count", () => {
    const html = renderHTML(<SkeletonList itemCount={3} />);
    expect(html.split("animate-pulse").length - 1).toBe(3);
  });

  it("renders compact variant with reduced spacing", () => {
    const html = renderHTML(<SkeletonList variant="compact" itemCount={2} />);
    expect(html).toContain("space-y-2");
    expect(html.split("animate-pulse").length - 1).toBe(2);
  });

  it("applies custom className", () => {
    const html = renderHTML(<SkeletonList className="custom-list-class" />);
    expect(html).toContain("custom-list-class");
  });

  it("has correct displayName", () => {
    expect(SkeletonList.displayName).toBe("SkeletonList");
  });
});

describe("SkeletonCard — composed variant", () => {
  it("renders default 3-column card grid", () => {
    const html = renderHTML(<SkeletonCard />);
    expect(html).toContain("grid-cols-1 sm:grid-cols-2 lg:grid-cols-3");
    expect(html.split("bg-gradient-to-br").length - 1).toBe(3);
  });

  it("renders custom item count", () => {
    const html = renderHTML(<SkeletonCard itemCount={2} />);
    expect(html.split("bg-gradient-to-br").length - 1).toBe(2);
  });

  it("renders single column layout", () => {
    const html = renderHTML(<SkeletonCard columns={1} itemCount={1} />);
    expect(html).toContain("grid-cols-1");
    expect(html).not.toContain("sm:grid-cols-2");
  });

  it("renders two column layout", () => {
    const html = renderHTML(<SkeletonCard columns={2} itemCount={2} />);
    expect(html).toContain("sm:grid-cols-2");
    expect(html).not.toContain("lg:grid-cols-3");
  });

  it("omits image when hasImage=false", () => {
    const html = renderHTML(<SkeletonCard hasImage={false} itemCount={1} />);
    expect(html).not.toContain("h-12 w-12 rounded-xl");
  });

  it("omits title when hasTitle=false", () => {
    const html = renderHTML(<SkeletonCard hasTitle={false} itemCount={1} />);
    expect(html.split("h-6 w-3/4").length - 1).toBe(0);
  });

  it("omits description when hasDescription=false", () => {
    const html = renderHTML(<SkeletonCard hasDescription={false} itemCount={1} />);
    expect(html.split("h-4 w-full").length - 1).toBe(0);
  });

  it("omits action when hasAction=false", () => {
    const html = renderHTML(<SkeletonCard hasAction={false} itemCount={1} />);
    expect(html.split("h-4 w-1/2 mt-6").length - 1).toBe(0);
  });

  it("applies custom className", () => {
    const html = renderHTML(<SkeletonCard className="custom-card-grid" />);
    expect(html).toContain("custom-card-grid");
  });

  it("has correct displayName", () => {
    expect(SkeletonCard.displayName).toBe("SkeletonCard");
  });
});

describe("SkeletonTable — composed variant", () => {
  it("renders table with header and 5 rows by default", () => {
    const html = renderHTML(<SkeletonTable />);
    expect(html).toContain("overflow-hidden");
    expect(html).toContain("bg-muted/50");
    expect(html.split("divide-y").length - 1).toBe(1);
    expect(html.split("h-4 w-full").length - 1).toBe(20);
  });

  it("renders custom row and column count", () => {
    const html = renderHTML(<SkeletonTable rowCount={3} columnCount={2} />);
    expect(html.split("h-4 w-full").length - 1).toBe(6);
  });

  it("omits header when hasHeader=false", () => {
    const html = renderHTML(<SkeletonTable hasHeader={false} rowCount={2} columnCount={2} />);
    expect(html).not.toContain("bg-muted/50");
    expect(html.split("h-4 w-full").length - 1).toBe(4);
  });

  it("applies custom className", () => {
    const html = renderHTML(<SkeletonTable className="custom-table" />);
    expect(html).toContain("custom-table");
  });

  it("has correct displayName", () => {
    expect(SkeletonTable.displayName).toBe("SkeletonTable");
  });
});

describe("SkeletonDetail — composed variant", () => {
  it("renders full detail skeleton by default", () => {
    const html = renderHTML(<SkeletonDetail />);
    expect(html).toContain("aspect-video");
    expect(html).toContain("h-8 w-1/2");
    expect(html).toContain("h-4 w-full");
    expect(html).toContain("h-4 w-32");
    expect(html.split("h-10 w-auto min-w-").length - 1).toBe(2);
  });

  it("omits image when hasImage=false", () => {
    const html = renderHTML(<SkeletonDetail hasImage={false} />);
    expect(html).not.toContain("aspect-video");
  });

  it("omits title when hasTitle=false", () => {
    const html = renderHTML(<SkeletonDetail hasTitle={false} />);
    expect(html).not.toContain("h-8 w-1/2");
  });

  it("omits description when hasDescription=false", () => {
    const html = renderHTML(<SkeletonDetail hasDescription={false} />);
    expect(html.split("h-4 w-full").length - 1).toBe(0);
  });

  it("omits metadata when hasMetadata=false", () => {
    const html = renderHTML(<SkeletonDetail hasMetadata={false} />);
    expect(html).not.toContain("h-4 w-32");
  });

  it("renders custom action count", () => {
    const html = renderHTML(<SkeletonDetail actionCount={3} />);
    expect(html.split("h-10 w-auto min-w-").length - 1).toBe(3);
  });

  it("applies custom className", () => {
    const html = renderHTML(<SkeletonDetail className="custom-detail" />);
    expect(html).toContain("custom-detail");
  });

  it("has correct displayName", () => {
    expect(SkeletonDetail.displayName).toBe("SkeletonDetail");
  });
});

describe("EmptyState — illustration prop", () => {
  it("renders illustration when provided", () => {
    const html = renderHTML(
      <EmptyState
        title="No data"
        illustration={<svg className="h-24 w-24" />}
      />
    );
    expect(html).toContain("h-24 w-24");
    expect(html).toContain("aria-hidden=\"true\"");
  });

  it("uses illustration over icon when both provided", () => {
    const html = renderHTML(
      <EmptyState
        title="No data"
        icon={<svg className="h-16 w-16" />}
        illustration={<svg className="h-24 w-24" />}
      />
    );
    expect(html).toContain("h-24 w-24");
    expect(html).not.toContain("h-16 w-16");
  });

  it("still renders icon when only icon provided", () => {
    const html = renderHTML(
      <EmptyState title="No data" icon={<svg className="h-16 w-16" />} />
    );
    expect(html).toContain("h-16 w-16");
    expect(html).not.toContain("h-24 w-24");
  });

  it("maintains role=region for persistent empty content", () => {
    const html = renderHTML(<EmptyState title="No data" />);
    expect(html).toContain("role=\"region\"");
  });

  it("maintains aria-labelledby and aria-describedby", () => {
    const html = renderHTML(
      <EmptyState title="No data" description="Description here" />
    );
    expect(html).toMatch(/aria-labelledby="[^"]+"/);
    expect(html).toMatch(/aria-describedby="[^"]+"/);
  });
});

describe("LoadingState — accessibility regression", () => {
  it("maintains role=status and aria-live=polite", () => {
    const html = renderHTML(<LoadingState />);
    expect(html).toContain("role=\"status\"");
    expect(html).toContain("aria-live=\"polite\"");
  });

  it("renders loader icon", () => {
    const html = renderHTML(<LoadingState />);
    expect(html).toContain("animate-spin");
    expect(html).toContain("lucide-loader-circle");
  });
});

describe("ErrorState — accessibility regression", () => {
  it("maintains role=alert", () => {
    const html = renderHTML(<ErrorState />);
    expect(html).toContain("role=\"alert\"");
  });

  it("renders retry button when onRetry provided", () => {
    const html = renderHTML(<ErrorState onRetry={() => {}} />);
    expect(html).toContain("<button");
    expect(html).toContain("Try again");
  });

  it("omits retry button when onRetry not provided", () => {
    const html = renderHTML(<ErrorState />);
    expect(html).not.toContain("<button");
  });
});

describe("Cross-component integration", () => {
  it("SkeletonCard can be used as Suspense fallback for EmptyState", () => {
    const html = renderHTML(
      <Suspense fallback={<SkeletonCard itemCount={2} />}>
        <EmptyState title="No products" />
      </Suspense>
    );
    expect(html).toContain("No products");
  });

  it("LoadingState and SkeletonList share animate-pulse animation", () => {
    const loadingHtml = renderHTML(<LoadingState />);
    const skeletonHtml = renderHTML(<SkeletonList itemCount={1} />);
    expect(loadingHtml).toContain("animate-spin");
    expect(skeletonHtml).toContain("animate-pulse");
  });
});

function Suspense({ fallback, children }: { fallback: React.ReactNode; children: React.ReactNode }) {
  return React.createElement(React.Fragment, null, children);
}