"use client";

import { Filter, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AREAS, RETAILER_TYPES } from "@/lib/constants";
import { retailerTypeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FilterArea, FilterType, ManagerFilterState, PeriodKey } from "@/types/analytics";

const PERIOD_OPTIONS: Array<{ value: PeriodKey; label: string }> = [
  { value: "30d", label: "30 hari terakhir" },
  { value: "90d", label: "90 hari terakhir" },
  { value: "180d", label: "6 bulan terakhir" },
  { value: "365d", label: "12 bulan terakhir" },
  { value: "all", label: "Semua data (12 bulan)" },
];

export const DEFAULT_FILTER: ManagerFilterState = { period: "90d", type: "all", area: "all" };

interface FilterBarProps {
  value: ManagerFilterState;
  onChange: (next: ManagerFilterState) => void;
  loading?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/** Bar filter manajer: periode, tipe retailer, wilayah (dipakai di Dashboard KPI, Analisis Distribusi, Laporan). */
export function ManagerFilterBar({ value, onChange, loading = false, className, children }: FilterBarProps) {
  const dirty = value.period !== DEFAULT_FILTER.period || value.type !== "all" || value.area !== "all";

  return (
    <div className={cn("surface-card p-4 sm:p-5", className)}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-400" htmlFor="filter-period">
              <Filter className="h-3 w-3" /> Periode
            </label>
            <Select value={value.period} onValueChange={(v) => onChange({ ...value, period: v as PeriodKey })}>
              <SelectTrigger id="filter-period" aria-label="Filter periode" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_OPTIONS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400" htmlFor="filter-type">
              Tipe Retailer
            </label>
            <Select value={value.type} onValueChange={(v) => onChange({ ...value, type: v as FilterType })}>
              <SelectTrigger id="filter-type" aria-label="Filter tipe retailer" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua tipe</SelectItem>
                {RETAILER_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {retailerTypeLabel(t)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400" htmlFor="filter-area">
              Wilayah
            </label>
            <Select value={value.area} onValueChange={(v) => onChange({ ...value, area: v as FilterArea })}>
              <SelectTrigger id="filter-area" aria-label="Filter wilayah" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua wilayah</SelectItem>
                {AREAS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="h-10" onClick={() => onChange(DEFAULT_FILTER)} disabled={!dirty || loading}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
          {children}
        </div>
      </div>
      {loading ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-neutral-400">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-neutral-300 border-t-brand-red" />
          Menghitung ulang KPI…
        </p>
      ) : null}
    </div>
  );
}

export function describeFilter(f: ManagerFilterState): string {
  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === f.period)?.label ?? f.period;
  return `${periodLabel} · ${f.type === "all" ? "Semua tipe retailer" : retailerTypeLabel(f.type)} · ${f.area === "all" ? "Semua wilayah" : f.area}`;
}

export function buildQuery(f: ManagerFilterState, extra?: Record<string, string>): string {
  const params = new URLSearchParams({ period: f.period, type: f.type, area: f.area, ...(extra ?? {}) });
  return params.toString();
}
