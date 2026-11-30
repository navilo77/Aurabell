import { notFound } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/header";
import { MobileBottomBar } from "@/components/mobile-bottom-bar";
import { FloorDetail, FloorStoreSummary } from "@/lib/types";
import { fetchFloorDetail } from "@/lib/floors";
import { Cpu, Flower2, Sparkles, Store, Shield, ChevronRight } from "lucide-react";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ floorSlug: string }>;
}

async function getFloorData(floorSlug: string) {
  const floor = await fetchFloorDetail(floorSlug);
  if (!floor) {
    notFound();
  }
  if (!floor.is_active) {
    notFound();
  }
  return floor;
}

function StoreCard({ store }: { store: FloorStoreSummary }) {
  const isGadget = store.slug.includes("gadget") || store.primary_color?.includes("cyan") || store.primary_color?.includes("blue");
  const isSkin = store.slug.includes("skin") || store.slug.includes("care") || store.primary_color?.includes("rose") || store.primary_color?.includes("red");
  const accentColor = isGadget ? "#0284c7" : isSkin ? "#e11d48" : "#d4af37";
  const accentHover = isGadget ? "#0ea5e9" : isSkin ? "#fda4af" : "#ebdfad";
  const accentLight = isGadget ? "rgba(2, 132, 199, 0.1)" : isSkin ? "rgba(225, 29, 72, 0.1)" : "rgba(212, 175, 55, 0.1)";
  const iconColor = isGadget ? "text-cyan-300" : isSkin ? "text-rose-300" : "text-gold-300";
  const bgColor = isGadget ? "bg-cyan-500/20 border-cyan-400/40" : isSkin ? "bg-rose-500/20 border-rose-400/40" : "bg-gold-500/20 border-gold-400/40";
  const borderColor = isGadget ? "border-cyan-500/30" : isSkin ? "border-rose-500/30" : "border-gold-500/30";
  const hoverBorderColor = isGadget ? "hover:border-cyan-400 hover:shadow-[0_0_25px_rgba(34,211,238,0.4)]" : isSkin ? "hover:border-rose-400 hover:shadow-[0_0_25px_rgba(251,113,133,0.4)]" : "hover:border-gold-400 hover:shadow-[0_0_25px_rgba(212,175,55,0.4)]";

  return (
    <Link
      href={`/${store.slug}`}
      className={`group p-6 rounded-2xl cursor-pointer transition-all duration-300 backdrop-blur-xl flex flex-col h-full ${borderColor} bg-gradient-to-br from-[#1a150c] to-[#120e08] hover:border-opacity-100 ${hoverBorderColor}`}
      style={{ "--store-primary": store.primary_color ?? "#d4af37" }}
    >
      <div className="flex items-center gap-4 mb-4">
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${bgColor}`}>
          <Store className="w-7 h-7" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-serif text-lg font-bold text-white truncate">{store.name}</h3>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold" style={{ backgroundColor: accentColor + "40", color: accentColor }}>
            Verified Boutique
          </span>
        </div>
      </div>
      
      <p className="text-zinc-400 text-sm mb-6 line-clamp-2 flex-1">
        {store.description ?? "Explore our curated collection of premium products."}
      </p>
      
      <div className="mt-auto pt-4 border-t border-white/10">
        <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-gold-300 hover:text-gold-200 transition-colors">
          <span>Visit Store</span>
          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </span>
      </div>
    </Link>
  );
}

function StoresGrid({ stores, floorSlug }: { stores: FloorStoreSummary[]; floorSlug: string }) {
  if (stores.length === 0) {
    return (
      <div className="col-span-full flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 rounded-3xl bg-gold-500/10 border border-gold-400/20 flex items-center justify-center text-gold-300 mb-4">
          <Store className="w-7 h-7" />
        </div>
        <p className="text-lg text-zinc-300 font-semibold">No stores on this floor yet</p>
        <p className="text-sm text-zinc-500 mt-1">Check back soon — new boutiques are added regularly.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {stores.map((store) => (
        <StoreCard key={store.id} store={store} />
      ))}
    </div>
  );
}

function FloorDetailContent({ floor }: { floor: FloorDetail }) {
  const isGadget = floor.slug.includes("gadget");
  const isSkin = floor.slug.includes("skin") || floor.slug.includes("care");
  const accentColor = isGadget ? "#0284c7" : isSkin ? "#e11d48" : "#d4af37";
  const accentHover = isGadget ? "#0ea5e9" : isSkin ? "#fda4af" : "#ebdfad";
  const iconColor = isGadget ? "text-cyan-300" : isSkin ? "text-rose-300" : "text-gold-300";
  const bgColor = isGadget ? "bg-cyan-500/20 border-cyan-400/40" : isSkin ? "bg-rose-500/20 border-rose-400/40" : "bg-gold-500/20 border-gold-400/40";
  const borderColor = isGadget ? "border-cyan-500/30" : isSkin ? "border-rose-500/30" : "border-gold-500/30";
  const hoverBorderColor = isGadget ? "hover:border-cyan-400 hover:shadow-[0_0_25px_rgba(34,211,238,0.4)]" : isSkin ? "hover:border-rose-400 hover:shadow-[0_0_25px_rgba(251,113,133,0.4)]" : "hover:border-gold-400 hover:shadow-[0_0_25px_rgba(212,175,55,0.4)]";

  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f7f6f0] selection:bg-gold-500/30 selection:text-gold-200 pb-20 md:pb-0">
      {/* Floating Glass Header */}
      <Header activeTab="stores" />

      {/* Floor Hero Section */}
      <section className="relative w-full overflow-hidden">
        <div className="relative w-full h-[50vh] min-h-[400px] max-h-[500px] flex items-center justify-center">
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#0a1525] via-[#090b0e] to-[#1a0d16] pointer-events-none"
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(212,175,55,0.08)_0%,_transparent_70%)] pointer-events-none" />
          <div className="absolute inset-0 hero-vignette pointer-events-none" />

          <div className="relative z-10 text-center max-w-5xl mx-auto px-4 pt-16 flex flex-col items-center">
            {/* Floor Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/60 backdrop-blur-xl border border-gold-400/40 text-gold-300 text-xs font-bold mb-4 shadow-gold">
              <Sparkles className="w-3.5 h-3.5 text-gold-400" />
              <span>Floor {floor.sort_order / 10} — {floor.name}</span>
            </div>

            {/* Floor Icon */}
            <div className={`w-20 h-20 rounded-2xl flex items-center justify-center border ${bgColor} mb-6`}>
              {isGadget ? (
                <Cpu className="w-10 h-10 text-cyan-300" />
              ) : isSkin ? (
                <Flower2 className="w-10 h-10 text-rose-300" />
              ) : (
                <Store className="w-10 h-10 text-gold-300" />
              )}
            </div>

            <h1 className="font-serif text-4xl sm:text-6xl md:text-7xl font-black tracking-wider text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
              {floor.name}
            </h1>
            <p className="font-serif text-xs sm:text-sm text-[#f5df88] tracking-[0.3em] uppercase font-bold mt-2 drop-shadow-md">
              Official Flagship Floor
            </p>

            {floor.description && (
              <p className="mt-4 text-xs sm:text-sm text-zinc-200 max-w-2xl mx-auto leading-relaxed drop-shadow-md">
                {floor.description}
              </p>
            )}

            {/* Navigate to Floor Directory */}
            <Link
              href="/floors"
              className="mt-8 inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gold-gradient text-black font-extrabold text-xs uppercase tracking-wider shadow-gold hover:opacity-95 transition-all group"
            >
              <ChevronRight className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              <span>All Floors</span>
            </Link>
          </div>
        </div>

        {/* Trust Guarantee Strip */}
        <div className="bg-[#0a0c11] border-y border-gold-500/10 py-2.5 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-2 sm:gap-0">
            <div className="flex items-center gap-2 justify-center">
              <Shield className="w-4 h-4 text-gold-400 flex-shrink-0" />
              <p className="text-[11px] font-semibold text-zinc-300">100% Genuine Guarantee</p>
            </div>
            <div className="hidden sm:block w-px h-4 bg-white/10" />
            <div className="flex items-center gap-2 justify-center">
              <Store className="w-4 h-4 text-gold-400 flex-shrink-0" />
              <p className="text-[11px] font-semibold text-zinc-300">Shared Multi-Store Cart</p>
            </div>
            <div className="hidden sm:block w-px h-4 bg-white/10" />
            <div className="flex items-center gap-2 justify-center">
              <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6 0a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a6 6 0 016 0m6 0a2 2 0 10-4 0m-4 0a6 6 0 01-6 0" />
              </svg>
              <p className="text-[11px] font-semibold text-zinc-300">Cash on Delivery (COD)</p>
            </div>
          </div>
        </div>
      </section>

      {/* Stores Grid Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 border-t border-gold-500/10">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gold-500/15 border border-gold-400/30 text-gold-300 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Boutiques on This Floor</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-extrabold text-white">
            Discover Our <span className="text-gold-gradient">Flagship Stores</span>
          </h2>
          <p className="mt-2 text-lg text-zinc-300 max-w-2xl mx-auto leading-relaxed">
            Each boutique is independently operated with official brand authorization.
          </p>
        </div>

        <StoresGrid stores={floor.stores} floorSlug={floor.slug} />
      </section>

      {/* Store Discovery for Floor */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 border-t border-gold-500/10">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gold-500/15 border border-gold-400/30 text-gold-300 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Browse Stores</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-extrabold text-white">
            Shop This Floor&apos;s <span className="text-gold-gradient">Stores</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {floor.stores.length > 0 ? (
            floor.stores.slice(0, 4).map((store, index) => {
              const isGadget = store.slug.includes("gadget") || store.primary_color?.includes("cyan") || store.primary_color?.includes("blue");
              const isSkin = store.slug.includes("skin") || store.slug.includes("care") || store.primary_color?.includes("rose") || store.primary_color?.includes("red");
              const accentColor = isGadget ? "#0284c7" : isSkin ? "#e11d48" : "#d4af37";
              const accentHover = isGadget ? "#0ea5e9" : isSkin ? "#fda4af" : "#ebdfad";
              const iconColor = isGadget ? "text-cyan-300" : isSkin ? "text-rose-300" : "text-gold-300";
              const bgColor = isGadget ? "bg-cyan-500/20 border-cyan-400/40" : isSkin ? "bg-rose-500/20 border-rose-400/40" : "bg-gold-500/20 border-gold-400/40";
              const borderColor = isGadget ? "border-cyan-500/30" : isSkin ? "border-rose-500/30" : "border-gold-500/30";
              const hoverBorderColor = isGadget ? "hover:border-cyan-400 hover:shadow-[0_0_25px_rgba(34,211,238,0.4)]" : isSkin ? "hover:border-rose-400 hover:shadow-[0_0_25px_rgba(251,113,133,0.4)]" : "hover:border-gold-400 hover:shadow-[0_0_25px_rgba(212,175,55,0.4)]";

              const categoryLabels = [
                { title: isGadget ? "All Tech" : isSkin ? "All Beauty" : "All Collections", desc: isGadget ? "Browse all technology categories" : isSkin ? "Browse all skincare categories" : "Explore all products", icon: isGadget ? <Cpu className="w-6 h-6" /> : isSkin ? <Flower2 className="w-6 h-6" /> : <Store className="w-6 h-6" />, cta: "Browse" },
                { title: isGadget ? "Smartphones" : isSkin ? "Serums" : "Featured", desc: isGadget ? "Latest mobile devices" : isSkin ? "Targeted treatments" : "Top picks", icon: isGadget ? <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg> : isSkin ? <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" /></svg> : <Sparkles className="w-6 h-6" />, cta: "Shop" },
                { title: isGadget ? "Audio" : isSkin ? "Moisturizers" : "New Arrivals", desc: isGadget ? "Headphones, speakers & more" : isSkin ? "Creams & lotions" : "Latest products", icon: isGadget ? <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg> : isSkin ? <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" /></svg> : <Flower2 className="w-6 h-6" />, cta: isGadget ? "Listen" : isSkin ? "Shop" : "View" },
                { title: isGadget ? "Accessories" : isSkin ? "Cleansers" : "Essentials", desc: isGadget ? "Cases, chargers & cables" : isSkin ? "Gentle cleansing" : "Must-haves", icon: isGadget ? <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg> : isSkin ? <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg> : <Cpu className="w-6 h-6" />, cta: "Explore" },
              ];

              const label = categoryLabels[index] || categoryLabels[0];

              return (
                <Link
                  key={`${store.id}-${index}`}
                  href={`/${store.slug}`}
                  className={`group relative rounded-2xl overflow-hidden ${borderColor} bg-gradient-to-br from-[#1a150c] to-[#120e08] p-6 shadow-xl transition-all ${hoverBorderColor}`}
                >
                  <div className="absolute inset-0 bg-gradient-to-tr from-transparent to-transparent pointer-events-none group-hover:from-white/5 transition-all" style={{ "--store-primary": store.primary_color ?? "#d4af37" }} />
                  <div className="relative z-10 flex flex-col">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${bgColor} mb-3`}>
                      {label.icon}
                    </div>
                    <h3 className="font-serif text-lg font-bold text-white">{label.title}</h3>
                    <p className="text-xs text-zinc-300 mt-1">{label.desc}</p>
                    <div className="mt-auto flex items-center gap-1 text-gold-300 text-xs font-mono">
                      <span>{label.cta}</span>
                      <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </Link>
              );
            })
          ) : (
            <div className="col-span-full text-center py-8">
              <p className="text-zinc-400">No stores on this floor yet.</p>
            </div>
          )}
        </div>
      </section>

      {/* Luxury Footer */}
      <footer className="border-t border-gold-500/15 bg-[#06070a] py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full border border-gold-400/40 flex items-center justify-center text-gold-400 font-serif font-bold text-sm">
              A
            </div>
            <div>
              <p className="font-serif text-base font-bold text-gold-gradient uppercase">
                Aura Bell
              </p>
              <p className="text-[10px] text-zinc-500 tracking-widest uppercase">
                Shop Beyond Limits • Multi-Vendor Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6 text-xs text-zinc-400">
            <Link href="/floors" className="hover:text-gold-300 transition-colors">
              All Floors
            </Link>
            {floor.stores.slice(0, 2).map((store) => (
            <Link key={store.id} href={`/${store.slug}`} className="hover:text-gold-300 transition-colors">
              {store.name}
            </Link>
          ))}
            <Link href="/shop/cart" className="hover:text-gold-300 transition-colors">
              Cart
            </Link>
            <Link href="/account" className="hover:text-gold-300 transition-colors">
              Account
            </Link>
            <Link href="/community" className="hover:text-gold-300 transition-colors">
              Community
            </Link>
          </div>

          <p className="text-xs text-zinc-600">
            &copy; {new Date().getFullYear()} Aura Bell. All rights reserved.
          </p>
        </div>
      </footer>

      {/* Mobile Thumb-Zone Bottom Navigation Bar */}
      <MobileBottomBar />
    </div>
  );
}

export default async function FloorDetailPage({ params }: PageProps) {
  const { floorSlug } = await params;
  const floor = await getFloorData(floorSlug);
  return <FloorDetailContent floor={floor} />;
}
