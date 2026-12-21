import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "red" | "emerald" | "amber" | "sky" | "violet" | "rose" | "neutral";

const TONE_BOX: Record<StatTone, string> = {
  red: "bg-brand-red/10 text-brand-red",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  sky: "bg-sky-50 text-sky-600",
  violet: "bg-indigo-50 text-indigo-600",
  rose: "bg-rose-50 text-rose-600",
  neutral: "bg-neutral-100 text-neutral-600",
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  badge?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/** Kartu statistik ringkas dengan ikon berwarna lembut dan micro-interaction hover. */
export function StatCard({ label, value, hint, icon: Icon, tone = "red", badge, footer, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-black/[0.05] bg-white p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("inline-flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105", TONE_BOX[tone])}>
          <Icon className="h-[20px] w-[20px]" strokeWidth={2.1} />
        </span>
        {badge}
      </div>
      <p className="mt-4 font-heading text-[28px] font-bold leading-none tracking-tight text-brand-ink">{value}</p>
      <p className="mt-2 text-[13px] font-medium text-neutral-500">{label}</p>
      {hint ? <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-400">{hint}</p> : null}
      {footer ? <div className="mt-3">{footer}</div> : null}
    </div>
  );
}
