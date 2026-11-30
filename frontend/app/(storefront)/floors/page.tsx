import { Suspense } from "react";
import Link from "next/link";
import { Header } from "@/components/header";
import { MobileBottomBar } from "@/components/mobile-bottom-bar";
import { FloorRead } from "@/lib/types";
import { fetchFloors } from "@/lib/floors";
import { Cpu, Flower2, Sparkles, ChevronRight } from "lucide-react";

export const dynamic = "force-dynamic";

async function getFloorsData() {
  return fetchFloors();
}

function FloorCard({ floor }: { floor: { id: string; name: string; slug: string; description: string | null; sort_order: number } }) {
  const isGadget = floor.slug.includes("gadget");
  const isSkin = floor.slug.includes("skin") || floor.slug.includes("care");
  
  return (
    <Link
      href={`/floors/${floor.slug}`}
      className={`group p-6 rounded-2xl cursor-pointer transition-all duration-300 backdrop-blur-xl flex flex-col h-full ${
        isGadget
          ? "bg-gradient-to-br from-[#0c1a2e] to-[#0a121c] border border-cyan-500/30 hover:border-cyan-400 hover:shadow-[0_0_25px_rgba(34,211,238,0.4)]"
          : isSkin
          ? "bg-gradient-to-br from-[#25101a] to-[#180a11] border border-rose-500/30 hover:border-rose-400 hover:shadow-[0_0_25px_rgba(251,113,133,0.4)]"
          : "bg-gradient-to-br from-[#1a150c] to-[#120e08] border border-gold-500/30 hover:border-gold-400 hover:shadow-[0_0_25px_rgba(212,175,55,0.4)]"
      }`}
    >
      <div className="flex items-center gap-4 mb-4">
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
          isGadget
            ? "bg-cyan-500/20 border-cyan-400/40 text-cyan-300"
            : isSkin
            ? "bg-rose-500/20 border-rose-400/40 text-rose-300"
            : "bg-gold-500/20 border-gold-400/40 text-gold-300"
        }`}>
          {isGadget ? (
            <svg className="w-7 h-7 text-cyan-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
            </svg>
          ) : isSkin ? (
            <svg className="w-7 h-7 text-rose-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
            </svg>
          ) : (
            <Sparkles className="w-7 h-7 text-gold-300" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-serif text-lg font-bold text-white truncate">{floor.name}</h3>
          <p className={`text-xs font-mono ${isGadget ? "text-cyan-400" : isSkin ? "text-rose-400" : "text-gold-400"}`}>
            Floor {floor.sort_order / 10}
          </p>
        </div>
      </div>
      
      <p className="text-zinc-400 text-sm mb-6 line-clamp-2 flex-1">
        {floor.description ?? "Explore our curated collection of premium brands and products."}
      </p>
      
      <div className="mt-auto pt-4 border-t border-white/10">
        <Link
          href={`/floors/${floor.slug}`}
          className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-gold-300 hover:text-gold-200 transition-colors"
        >
          <span>Explore Floor</span>
          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>
    </Link>
  );
}

function FloorsGrid({ floors }: { floors: FloorRead[] }) {
  if (floors.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-16 h-16 rounded-3xl bg-gold-500/10 border border-gold-400/20 flex items-center justify-center text-gold-300 mb-4">
          <Sparkles className="w-7 h-7" />
        </div>
        <p className="text-lg text-zinc-300 font-semibold">No active floors found</p>
        <p className="text-sm text-zinc-500 mt-1">Check back soon — new floors are added regularly.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {floors.map((floor) => (
        <FloorCard key={floor.id} floor={floor} />
      ))}
    </div>
  );
}

async function FloorsContent() {
  const floors = await getFloorsData();
  
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gold-500/15 border border-gold-400/30 text-gold-300 text-xs font-semibold mb-4">
          <Sparkles className="w-4 h-4" />
          <span>Shop by Floor</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-black tracking-wider text-white mb-4">
          Discover Our <span className="text-gold-gradient">Floors</span>
        </h1>
        <p className="text-lg sm:text-xl text-zinc-300 max-w-2xl mx-auto leading-relaxed">
          Each floor is a curated destination — explore our flagship boutiques organized by category.
        </p>
      </div>

      <Suspense fallback={
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-6 rounded-2xl bg-gradient-to-br from-[#1a150c] to-[#120e08] border border-gold-500/20 animate-pulse">
              <div className="h-12 w-12 rounded-xl bg-white/10 mb-4"></div>
              <div className="h-6 w-3/4 bg-white/10 mb-2 rounded"></div>
              <div className="h-4 w-full bg-white/5 rounded"></div>
              <div className="h-4 w-2/3 bg-white/5 rounded mt-2"></div>
              <div className="h-4 w-1/2 bg-white/5 rounded mt-6"></div>
            </div>
          ))}
        </div>
      }>
        <FloorsGrid floors={floors} />
      </Suspense>
    </section>
  );
}

export default function FloorsPage() {
  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f7f6f0] selection:bg-gold-500/30 selection:text-gold-200 pb-20 md:pb-0">
      <Header activeTab="stores" />
      
      <main className="flex-1">
        <FloorsContent />
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation Bar */}
      <MobileBottomBar />
    </div>
  );
}