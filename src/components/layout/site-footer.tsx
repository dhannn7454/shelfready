import { DISCLAIMER } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SiteFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("mt-auto px-4 pb-6 pt-6 sm:px-6 lg:px-8", className)}>
      <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-1 border-t border-black/5 pt-4 text-center text-[11px] leading-relaxed text-neutral-400 sm:flex-row sm:text-left">
        <p>{DISCLAIMER}</p>
        <p className="shrink-0">ShelfReady v1.0 · UAS AI dalam Bisnis</p>
      </div>
    </footer>
  );
}
