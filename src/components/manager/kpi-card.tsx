import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StatTone } from "@/components/shared/stat-card";

const TONE_BOX: Record<StatTone, string> = {
  red: "bg-brand-red/10 text-brand-red",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  sky: "bg-sky-50 text-sky-600",
  violet: "bg-indigo-50 text-indigo-600",
  rose: "bg-rose-50 text-rose-600",
  neutral: "bg-neutral-100 text-neutral-600",
};

export type KpiStatusVariant = "success" | "danger" | "warning" | "secondary" | "info" | "violet";

const STATUS_STYLE: Record<KpiStatusVariant, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  danger: "border-rose-200 bg-rose-50 text-rose-700",
  warning: "border-amber-200 bg-amber-50 text-amber-700",
  secondary: "border-neutral-200 bg-neutral-100 text-neutral-600",
  info: "border-sky-200 bg-sky-50 text-sky-700",
  violet: "border-indigo-200 bg-indigo-50 text-indigo-700",
};

interface KpiCardProps {
  title: string;
  icon: LucideIcon;
  tone?: StatTone;
  actual: React.ReactNode;
  actualLabel?: string;
  target: string;
  baseline: string;
  status?: { label: string; variant: KpiStatusVariant };
  note?: React.ReactNode;
  className?: string;
}

/**
 * Kartu KPI manajer yang memisahkan secara eksplisit:
 * - Hasil aktual (dihitung dari data simulasi)
 * - Target bisnis (PRD)
 * - Estimasi awal (PRD, sebelum ShelfReady)
 */
export function KpiCard({ title, icon: Icon, tone = "red", actual, actualLabel = "Hasil aktual · dihitung dari data simulasi", target, baseline, status, note, className }: KpiCardProps) {
  return (
    <div className={cn("flex flex-col rounded-2xl border border-black/[0.05] bg-white p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", TONE_BOX[tone])}>
            <Icon className="h-[17px] w-[17px]" strokeWidth={2.1} />
          </span>
          <p className="text-[13px] font-semibold leading-tight text-neutral-600">{title}</p>
        </div>
        {status ? (
          <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold leading-5", STATUS_STYLE[status.variant])}>{status.label}</span>
        ) : null}
      </div>

      <div className="mt-4">
        <p className="font-heading text-[30px] font-bold leading-none tracking-tight text-brand-ink">{actual}</p>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-neutral-400">{actualLabel}</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-neutral-100 bg-neutral-50/70 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Target bisnis</p>
          <p className="mt-0.5 text-[13px] font-bold text-brand-ink">{target}</p>
        </div>
        <div className="rounded-xl border border-neutral-100 bg-neutral-50/70 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Estimasi awal</p>
          <p className="mt-0.5 text-[13px] font-bold text-brand-ink">{baseline}</p>
        </div>
      </div>

      {note ? <p className="mt-3 text-[11px] leading-relaxed text-neutral-400">{note}</p> : null}
    </div>
  );
}
