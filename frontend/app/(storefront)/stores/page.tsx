import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Store as StoreIcon, ChevronRight, Cpu, Flower2, Sparkles } from "lucide-react";
import { apiFetchOptional } from "@/lib/api";
import { StoreRead } from "@/lib/types";
import { Breadcrumb } from "@/components/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonCard } from "@/components/ui/skeleton-variants";

export const metadata: Metadata = {
  title: "Stores — Aura Bell",
  description: "Browse all official flagship boutiques on the Aura Bell marketplace.",
};

export const dynamic = "force-dynamic";

function accentFor(store: StoreRead) {
  const accent = (store.primary_color ?? "").toLowerCase();
  const isGadget =
    accent.includes("cyan") || accent.includes("blue") || accent.includes("sky") || accent.includes("teal");
  const isSkin =
    accent.includes("rose") || accent.includes("pink") || accent.includes("red") || accent.includes("coral");
  return { isGadget, isSkin, Icon: isGadget ? Cpu : isSkin ? Flower2 : Sparkles };
}

async function getStoresData() {
  const stores = (await apiFetchOptional<StoreRead[]>("/stores")) ?? [];
  return stores.filter((s) => s.status === "active");
}

function StoresContent({ stores }: { stores: StoreRead[] }) {
  return (
    <div className="space-y-8">
      <Breadcrumb items={[{ label: "Stores" }]} />

      <div className="text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gold-500/15 border border-gold-400/30 text-gold-300 text-xs font-semibold mb-3">
          <StoreIcon className="w-3.5 h-3.5" />
          <span>Official Boutiques</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-extrabold text-white">
          All <span className="text-gold-gradient">Stores</span>
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Discover every official flagship boutique across the Aura Bell marketplace.
        </p>
      </div>

      {stores.length === 0 ? (
        <EmptyState
          icon={<StoreIcon className="h-7 w-7" />}
          title="No stores available"
          description="There are no active boutiques at the moment. Please check back soon."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {stores.map((store) => {
            const { isGadget, isSkin, Icon } = accentFor(store);
            const borderColor = isGadget
              ? "border-cyan-500/30 hover:border-cyan-400"
              : isSkin
              ? "border-rose-500/30 hover:border-rose-400"
              : "border-gold-500/30 hover:border-gold-400";
            const textColor = isGadget
              ? "text-cyan-300"
              : isSkin
              ? "text-rose-300"
              : "text-gold-300";
            const iconBg = isGadget
              ? "bg-cyan-500/20 border-cyan-400/40"
              : isSkin
              ? "bg-rose-500/20 border-rose-400/40"
              : "bg-gold-500/20 border-gold-400/40";

            return (
              <Link
                key={store.id}
                href={`/${store.slug}`}
                className={`group relative rounded-2xl overflow-hidden border ${borderColor} bg-gradient-to-br from-[#0a121c] to-[#1a0d16] p-6 shadow-xl hover:scale-[1.02] transition-all`}
              >
                <div className="relative z-10 flex flex-col h-full">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 border ${iconBg} ${textColor}`}>
                    {store.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={store.logo_url} alt={store.name} className="h-8 w-8 object-contain" />
                    ) : (
                      <Icon className="w-6 h-6" />
                    )}
                  </div>
                  <h3 className="font-serif text-lg font-bold text-white">{store.name}</h3>
                  <p className={`text-xs mt-1 line-clamp-2 ${textColor}`}>
                    {store.description ?? `Explore the official ${store.name} boutique on Aura Bell.`}
                  </p>
                  <div className="mt-auto pt-4 flex items-center gap-1 text-zinc-400 text-xs font-mono">
                    <span>Visit Boutique</span>
                    <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default async function StoresPage() {
  return (
    <Suspense fallback={<SkeletonCard itemCount={3} columns={3} hasImage={true} hasTitle={true} hasDescription={true} hasAction={false} />}>
      <StoresContent stores={await getStoresData()} />
    </Suspense>
  );
}