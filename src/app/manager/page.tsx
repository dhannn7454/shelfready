"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CalendarCheck,
  CircleDollarSign,
  Clock,
  Download,
  Info,
  Layers,
  PackageX,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  ModelComparisonChart,
  OrderTrendChart,
  ProductSalesChart,
  StatusDonutChart,
  StockoutTrendChart,
} from "@/components/charts";
import { DEFAULT_FILTER, ManagerFilterBar, buildQuery, describeFilter } from "@/components/manager/filter-bar";
import { KpiCard, type KpiStatusVariant } from "@/components/manager/kpi-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateId } from "@/lib/date";
import {
  formatCompact,
  formatNumber,
  formatPercent,
  formatPercentValue,
  formatRupiah,
  retailerTypeLabel,
} from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import type { ManagerAnalytics, ManagerFilterState } from "@/types/analytics";

function skuSizeLabel(sku: string): string {
  if (sku.endsWith("1500B")) return "1.5 L";
  if (sku.endsWith("390B")) return "390 ml";
  if (sku.endsWith("250K")) return "250 ml";
  if (sku.endsWith("600B")) return "600 ml";
  return "";
}

function achievedStatus(achieved: boolean | null, lowerLabel = "Tercapai"): { label: string; variant: KpiStatusVariant } {
  if (achieved === null) return { label: "Belum ada data", variant: "secondary" };
  return achieved ? { label: lowerLabel, variant: "success" } : { label: "Belum tercapai", variant: "danger" };
}

function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-2 h-4 w-[520px] max-w-full" />
      <Skeleton className="mt-6 h-24 w-full rounded-2xl" />
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-[236px] w-full rounded-2xl" />
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Skeleton className="h-[380px] rounded-2xl xl:col-span-2" />
        <Skeleton className="h-[380px] rounded-2xl" />
      </div>
    </div>
  );
}

export default function ManagerDashboardPage() {
  const [filter, setFilter] = useState<ManagerFilterState>(DEFAULT_FILTER);
  const url = `/api/manager/kpi?${buildQuery(filter)}`;
  const { data, error, loading, refreshing, refetch } = useApi<ManagerAnalytics>(url);

  const productChart = useMemo(
    () =>
      (data?.salesByProduct ?? []).slice(0, 8).map((p) => ({
        label: `${p.productName} ${skuSizeLabel(p.sku)}`.trim(),
        qtySold: p.qtySold,
        accent: p.accent,
      })),
    [data]
  );

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  const k = data.kpis;
  const ai = k.modelAccuracy;
  const modelStatus: { label: string; variant: KpiStatusVariant } =
    ai.mape === null
      ? { label: "Belum ada model", variant: "secondary" }
      : ai.mape < ai.targetLowPct
        ? { label: "Melampaui target", variant: "violet" }
        : ai.mape <= ai.targetHighPct
          ? { label: "Tercapai", variant: "success" }
          : { label: "Belum tercapai", variant: "danger" };

  const exportHref = `/api/manager/export?${buildQuery(filter, { dataset: "kpi" })}`;

  return (
    <div>
      <PageHeader
        title="Dashboard KPI"
        description="Ringkasan performa distribusi dari data simulasi. Setiap kartu memisahkan target bisnis (PRD), estimasi awal sebelum ShelfReady, dan hasil aktual yang dihitung dari database."
        actions={
          <a
            href={exportHref}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 text-sm font-semibold text-brand-ink shadow-sm transition-colors hover:border-brand-red/30 hover:bg-brand-red/5 hover:text-brand-red"
          >
            <Download className="h-4 w-4" /> Ekspor KPI (CSV)
          </a>
        }
      />

      <ManagerFilterBar value={filter} onChange={setFilter} loading={refreshing} />

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-400">
        <span>
          Periode data: <strong className="font-medium text-neutral-600">{formatDateId(data.filters.startDate)}</strong> s.d.{" "}
          <strong className="font-medium text-neutral-600">{formatDateId(data.filters.endDate)}</strong>
        </span>
        <span>{data.ordersInPeriod} pesanan dalam periode</span>
        <span>Filter: {describeFilter(filter)}</span>
      </div>

      {/* Kartu KPI */}
      <section className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        <KpiCard
          title="Total Volume Pesanan"
          icon={Layers}
          tone="red"
          actual={
            <>
              {formatNumber(k.volume.units)} <span className="font-sans text-sm font-medium text-neutral-400">unit</span>
            </>
          }
          target="Tidak ada target PRD"
          baseline="Tidak ada estimasi"
          status={{ label: "Aktual", variant: "secondary" }}
          note={
            <>
              {formatNumber(k.volume.orders)} pesanan dihitung · nilai {formatRupiah(k.volume.value)}
              {k.volume.avgOrderValue !== null ? ` · rata-rata ${formatRupiah(k.volume.avgOrderValue)}/pesanan` : ""}
            </>
          }
        />
        <KpiCard
          title="Tingkat Stockout"
          icon={PackageX}
          tone="rose"
          actual={k.stockout.actual === null ? "—" : formatPercent(k.stockout.actual, 2)}
          target={`≤ ${formatPercent(k.stockout.target, 0)}`}
          baseline={formatPercent(k.stockout.baseline, 0)}
          status={achievedStatus(k.stockout.achieved)}
          note={`${formatNumber(k.stockout.stockoutDays)} dari ${formatNumber(k.stockout.totalDays)} hari-produk berakhir dengan stok nol.`}
        />
        <KpiCard
          title="Tingkat Overstock"
          icon={BarChart3}
          tone="amber"
          actual={k.overstock.actual === null ? "—" : formatPercent(k.overstock.actual, 2)}
          target={`≤ ${formatPercent(k.overstock.target, 0)}`}
          baseline={formatPercent(k.overstock.baseline, 0)}
          status={achievedStatus(k.overstock.achieved)}
          note={`${formatNumber(k.overstock.overstockDays)} dari ${formatNumber(k.overstock.totalDays)} hari-produk memiliki stok > 14× rata-rata penjualan.`}
        />
        <KpiCard
          title="Ketepatan Jadwal Pengiriman"
          icon={CalendarCheck}
          tone="emerald"
          actual={k.schedule.actual === null ? "—" : formatPercent(k.schedule.actual, 1)}
          target={`≥ ${formatPercent(k.schedule.target, 0)}`}
          baseline={formatPercent(k.schedule.baseline, 0)}
          status={achievedStatus(k.schedule.achieved)}
          note={`${formatNumber(k.schedule.onTime)} dari ${formatNumber(k.schedule.total)} pesanan diterima tiba pada/sebelum tanggal yang diminta.`}
        />
        <KpiCard
          title="Rata-rata Waktu Pemrosesan"
          icon={Clock}
          tone="sky"
          actual={
            k.processing.actualMinutes === null ? (
              "—"
            ) : (
              <>
                {formatNumber(k.processing.actualMinutes, 2)} <span className="font-sans text-sm font-medium text-neutral-400">menit</span>
              </>
            )
          }
          target={`≤ ${k.processing.targetMinutes} menit`}
          baseline={`${k.processing.baselineMinutes} menit`}
          status={achievedStatus(k.processing.achieved)}
          note={`Dari pesanan diajukan (submittedAt) sampai disetujui (approvedAt); ${k.processing.sampleCount} pesanan menjadi sampel.`}
        />
        <KpiCard
          title="Adopsi Rekomendasi AI"
          icon={Sparkles}
          tone="violet"
          actual={k.adoption.actual === null ? "—" : formatPercent(k.adoption.actual, 1)}
          target="Tidak ada target PRD"
          baseline="Tidak ada estimasi"
          status={{ label: "Dipantau", variant: "info" }}
          note={
            <>
              {formatNumber(k.adoption.followed)} dari {formatNumber(k.adoption.itemsWithRecommendation)} item persis mengikuti rekomendasi;{" "}
              {formatNumber(k.adoption.adjusted)} disesuaikan. Rata-rata kedekatan {k.adoption.avgCloseness === null ? "—" : formatPercent(k.adoption.avgCloseness, 1)}.
            </>
          }
        />
        <KpiCard
          title="Akurasi Model AI"
          icon={BrainCircuit}
          tone="violet"
          actual={
            ai.actualAccuracyPct === null ? (
              "—"
            ) : (
              <>
                {formatPercentValue(ai.actualAccuracyPct, 2)} <span className="font-sans text-sm font-medium text-neutral-400">(100% − MAPE)</span>
              </>
            )
          }
          target={`MAPE ${ai.targetLowPct}–${ai.targetHighPct}%`}
          baseline="MAPE 35% (manual)"
          status={modelStatus}
          note={
            ai.mape === null ? (
              "Model belum dilatih. Jalankan npm run ai:train."
            ) : (
              <>
                MAPE model {formatPercentValue(ai.mape, 2)} vs baseline MA4 {formatPercentValue(ai.baselineMape ?? 0, 2)} · peningkatan {formatPercentValue(ai.improvementPct ?? 0, 2)} · {ai.modelVersion}
              </>
            )
          }
        />

        {/* Kartu penjelas cara membaca KPI */}
        <div className="bg-brand-radial relative flex flex-col overflow-hidden rounded-2xl p-5 text-white shadow-lift">
          <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-12 -right-10 h-36 w-36 rounded-full bg-white/10" aria-hidden="true" />
          <div className="relative flex h-full flex-col">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Info className="h-[17px] w-[17px]" />
            </span>
            <h3 className="mt-3 font-heading text-[15px] font-semibold">Cara membaca angka ini</h3>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-white/85">
              <li><strong className="text-white">Target bisnis</strong> = sasaran PRD (stockout 5%, overstock 10%, kirim tepat 85%, proses 5 menit, MAPE 15–20%).</li>
              <li><strong className="text-white">Estimasi awal</strong> = kondisi sebelum ShelfReady menurut PRD (12%, 20%, 60%, 15 menit, MAPE 35%).</li>
              <li><strong className="text-white">Hasil aktual</strong> = dihitung langsung dari data simulasi di database, bukan angka target.</li>
            </ul>
            <Link href="/manager/model" className="relative mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-white underline-offset-4 hover:underline">
              Lihat evaluasi model lengkap <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Tren pesanan + status */}
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="surface-card p-5 sm:p-6 xl:col-span-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="section-title">Tren Pesanan</h2>
              <p className="mt-1 text-xs text-neutral-400">
                Jumlah pesanan (garis merah) dan total unit (garis putus-putus) per {data.filters.granularity === "week" ? "minggu" : "bulan"} · {data.filters.label}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">Total {formatNumber(k.volume.orders)} pesanan</Badge>
              <Badge variant="outline">{formatNumber(k.volume.units)} unit</Badge>
            </div>
          </div>
          <div className="mt-4">
            <OrderTrendChart data={data.orderTrend} />
          </div>
        </div>
        <div className="surface-card p-5 sm:p-6">
          <h2 className="section-title">Distribusi Status Pesanan</h2>
          <p className="mt-1 text-xs text-neutral-400">Seluruh status pesanan pada periode terpilih</p>
          <div className="mt-5">
            <StatusDonutChart data={data.statusDistribution} />
          </div>
          <p className="mt-4 rounded-xl bg-neutral-50 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-500">
            Volume pesanan hanya menghitung status Diajukan, Disetujui, Dijadwal Ulang, Dikirim, dan Diterima. Draft, Dibatalkan, dan Ditolak tidak dihitung sebagai volume.
          </p>
        </div>
      </section>

      {/* Penjualan per produk + tren stockout */}
      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Penjualan per Produk</h2>
              <p className="mt-1 text-xs text-neutral-400">Total unit terjual (sales_logs) 8 produk teratas · {data.filters.label}</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <TrendingUp className="h-5 w-5" />
            </span>
          </div>
          {productChart.length > 0 ? (
            <div className="mt-4">
              <ProductSalesChart data={productChart} />
            </div>
          ) : (
            <EmptyState icon={BarChart3} title="Belum ada data penjualan" description="Tidak ada sales_logs pada filter yang dipilih." className="py-10" />
          )}
        </div>

        <div className="surface-card p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="section-title">Tren Stockout & Overstock</h2>
              <p className="mt-1 text-xs text-neutral-400">Persentase hari-produk per bulan · {data.filters.label}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="danger">Stockout {k.stockout.actual === null ? "—" : formatPercent(k.stockout.actual, 2)}</Badge>
              <Badge variant="warning">Overstock {k.overstock.actual === null ? "—" : formatPercent(k.overstock.actual, 2)}</Badge>
            </div>
          </div>
          {data.stockTrend.length > 0 ? (
            <div className="mt-4">
              <StockoutTrendChart
                data={data.stockTrend.map((s) => ({
                  label: s.label,
                  stockoutPct: s.stockoutRate === null ? null : s.stockoutRate * 100,
                  overstockPct: s.overstockRate === null ? null : s.overstockRate * 100,
                }))}
              />
            </div>
          ) : (
            <EmptyState icon={PackageX} title="Belum ada data stok" description="Tidak ada sales_logs pada filter yang dipilih." className="py-10" />
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-neutral-400">
            Stockout = hari-produk dengan sisa stok 0. Overstock = sisa stok &gt; 14× rata-rata penjualan 14 hari terakhir (dihitung dengan window function SQL).
          </p>
        </div>
      </section>

      {/* Tabel retailer berisiko + perbandingan model */}
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="surface-card overflow-hidden xl:col-span-2">
          <div className="flex flex-col gap-2 p-5 pb-3 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="section-title">Retailer Berisiko Kehabisan Stok</h2>
                <Badge variant={data.riskSummary.atRiskRetailers > 0 ? "warning" : "success"}>
                  {data.riskSummary.atRiskRetailers} retailer
                </Badge>
              </div>
              <p className="mt-1 text-xs text-neutral-400">
                Snapshot stok terkini (7 hari terakhir) · {data.riskSummary.evaluatedProducts} produk-retailer dievaluasi · {data.riskSummary.criticalRetailers} retailer punya produk kritis
              </p>
            </div>
            <Link href="/manager/distribution" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-red hover:underline">
              Analisis lengkap <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.riskRetailers.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Tidak ada retailer berisiko" description="Seluruh produk-retailer pada filter ini memiliki stok yang cukup untuk beberapa hari ke depan." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 sm:pl-6">Retailer</TableHead>
                  <TableHead className="text-center">Kritis</TableHead>
                  <TableHead className="text-center">Menipis</TableHead>
                  <TableHead>Produk Terdampak</TableHead>
                  <TableHead className="pr-5 text-right sm:pr-6">Total Stok</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.riskRetailers.slice(0, 8).map((r) => (
                  <TableRow key={r.retailerId}>
                    <TableCell className="pl-5 sm:pl-6">
                      <p className="text-[13px] font-semibold text-brand-ink">{r.retailerName}</p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">
                        {r.retailerCode} · {retailerTypeLabel(r.type)} · {r.area}
                      </p>
                    </TableCell>
                    <TableCell className="text-center">
                      {r.criticalProducts > 0 ? (
                        <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">{r.criticalProducts}</span>
                      ) : (
                        <span className="text-xs text-neutral-300">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {r.lowProducts > 0 ? (
                        <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{r.lowProducts}</span>
                      ) : (
                        <span className="text-xs text-neutral-300">0</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="max-w-[190px] truncate text-xs text-neutral-600" title={r.worstProduct}>
                        {r.worstProduct}
                      </p>
                      <p className="mt-0.5 text-[11px] text-neutral-400">±{r.worstDaysCover} hari stok tersisa</p>
                    </TableCell>
                    <TableCell className="pr-5 text-right text-xs font-semibold text-brand-ink sm:pr-6">{formatNumber(r.totalStock)} unit</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="border-t border-neutral-100 bg-neutral-50/60 px-5 py-3 text-[11px] text-neutral-400 sm:px-6">
            Kritis: stok habis atau &lt; 1,5 hari penjualan · Menipis: 1,5–4 hari penjualan. Risiko dihitung per retailer dari seluruh produk aktif.
          </div>
        </div>

        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Baseline vs AI (MAPE)</h2>
              <p className="mt-1 text-xs text-neutral-400">Semakin rendah semakin baik · data uji 20% terakhir (berbasis waktu)</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <Target className="h-5 w-5" />
            </span>
          </div>
          {data.comparison.aiMape !== null ? (
            <>
              <div className="mt-4">
                <ModelComparisonChart aiMape={data.comparison.aiMape} baselineMape={data.comparison.baselineMape} />
              </div>
              <div className={cn("mt-3 rounded-xl border px-3.5 py-3 text-xs leading-relaxed", data.comparison.targetAchieved ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800")}>
                <p className="font-semibold">
                  {data.comparison.targetAchieved ? "Target peningkatan tercapai" : "Target peningkatan belum tercapai"}: {formatPercentValue(data.comparison.improvementPct ?? 0, 2)} relatif
                </p>
                <p className="mt-0.5 opacity-80">
                  Baseline MA4 {formatPercentValue(data.comparison.baselineMape ?? 0, 2)} → model AI {formatPercentValue(data.comparison.aiMape, 2)}. Target PRD: peningkatan MAPE minimal {data.comparison.targetImprovementPct}% relatif.
                </p>
              </div>
              <Link href="/manager/model" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-red hover:underline">
                Buka Evaluasi Model AI <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <EmptyState icon={BrainCircuit} title="Model belum dilatih" description="Jalankan npm run ai:train untuk melatih model dan mengisi halaman evaluasi." className="py-10" />
          )}
        </div>
      </section>

      <p className="mt-6 flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
        <CircleDollarSign className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Seluruh angka aktual dihitung dari data simulasi ShelfReady ({formatCompact(k.volume.units)} unit dalam periode ini). Bukan data riil Coca-Cola dan bukan klaim bisnis aktual. Target & estimasi awal dikutip dari PRD.
      </p>
    </div>
  );
}
