import { Header } from "@/components/header";
import { MobileBottomBar } from "@/components/mobile-bottom-bar";
import { AccountNav } from "@/components/account-nav";

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f7f6f0] pb-20 md:pb-0">
      <Header activeTab="account" />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-6">
        <AccountNav />
        {children}
      </main>
      <MobileBottomBar />
    </div>
  );
}