import { Sparkles, TriangleAlert } from "lucide-react";
import { STATUS_META, type OrderStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const meta = STATUS_META[status as OrderStatus];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5",
        meta?.badge ?? "border-neutral-200 bg-neutral-100 text-neutral-600",
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta?.color ?? "#737373" }} />
      {meta?.label ?? status}
    </span>
  );
}

/** Menampilkan sumber rekomendasi: model AI atau fallback "Estimasi Sederhana". */
export function SourceBadge({ source, className }: { source: string; className?: string }) {
  const isModel = source === "model";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5",
        isModel
          ? "border-brand-red/20 bg-brand-red/[0.06] text-brand-deep"
          : "border-amber-200 bg-amber-50 text-amber-700",
        className
      )}
      title={isModel ? "Rekomendasi dari model machine learning ShelfReady" : "Layanan AI tidak tersedia — memakai baseline Moving Average 4 minggu"}
    >
      {isModel ? <Sparkles className="h-3 w-3" /> : <TriangleAlert className="h-3 w-3" />}
      {isModel ? "Rekomendasi AI" : "Estimasi Sederhana"}
    </span>
  );
}

export function ConfidenceBadge({ label, source, className }: { label: string; source: string; className?: string }) {
  if (source === "fallback") {
    return (
      <span className={cn("inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold leading-5 text-amber-700", className)}>
        Estimasi Sederhana
      </span>
    );
  }
  const tone =
    label === "Tinggi"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : label === "Sedang"
        ? "border-sky-200 bg-sky-50 text-sky-700"
        : "border-rose-200 bg-rose-50 text-rose-700";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5", tone, className)}>
      Keyakinan {label}
    </span>
  );
}
