import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LayoutGrid, ChevronRight, FolderTree } from "lucide-react";
import { apiFetchOptional } from "@/lib/api";
import { CategoryTreeNode } from "@/lib/types";
import { Breadcrumb } from "@/components/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonList } from "@/components/ui/skeleton-variants";

export const metadata: Metadata = {
  title: "Categories — Aura Bell",
  description: "Browse all product categories across the Aura Bell marketplace.",
};

export const dynamic = "force-dynamic";

async function getCategoriesData() {
  return (await apiFetchOptional<CategoryTreeNode[]>("/categories")) ?? [];
}

function CategoriesContent({ categories }: { categories: CategoryTreeNode[] }) {
  return (
    <div className="space-y-8">
      <Breadcrumb items={[{ label: "Categories" }]} />

      <div className="text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gold-500/15 border border-gold-400/30 text-gold-300 text-xs font-semibold mb-3">
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Browse Collections</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-extrabold text-white">
          All <span className="text-gold-gradient">Categories</span>
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Explore every product category available across our boutiques.
        </p>
      </div>

      {categories.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="h-7 w-7" />}
          title="No categories found"
          description="Categories will appear here once they are available."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded-2xl border border-gold-500/20 bg-[#0e1117] p-5 shadow-xl"
            >
              <Link
                href={`/search?category=${cat.id}`}
                className="flex items-center justify-between group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gold-500/15 border border-gold-400/30 flex items-center justify-center text-gold-300">
                    <FolderTree className="w-5 h-5" />
                  </div>
                  <h3 className="font-serif text-base font-bold text-zinc-100 group-hover:text-gold-300 transition-colors">
                    {cat.name}
                  </h3>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:translate-x-1 group-hover:text-gold-300 transition-transform" />
              </Link>

              {cat.children && cat.children.length > 0 && (
                <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                  {cat.children.map((child) => (
                    <Link
                      key={child.id}
                      href={`/search?category=${child.id}`}
                      className="flex items-center justify-between text-xs text-zinc-400 hover:text-gold-300 transition-colors rounded-lg px-2 py-1.5 hover:bg-white/5"
                    >
                      <span>{child.name}</span>
                      <ChevronRight className="w-3 h-3" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default async function CategoriesPage() {
  return (
    <Suspense fallback={<SkeletonList itemCount={6} variant="default" />}>
      <CategoriesContent categories={await getCategoriesData()} />
    </Suspense>
  );
}