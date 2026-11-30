import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090b0e]">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-gold-400" />
        <p className="text-xs font-mono uppercase tracking-widest text-gold-300/80">
          Loading...
        </p>
      </div>
    </div>
  );
}