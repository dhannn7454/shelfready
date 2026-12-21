"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  ShieldCheck,
  Users,
} from "lucide-react";
import { DEFAULT_FILTER, ManagerFilterBar, buildQuery, describeFilter } from "@/components/manager/filter-bar";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateId, formatDateTimeId } from "@/lib/date";
import { formatNumber, formatPercent, formatPercentValue, formatRupiah, retailerTypeLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import type { ManagerAnalytics, ManagerFilterState } from "@/types/analytics";

function ReportsSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-2 h-4 w-full max-w-96" />
      <Skeleton className="mt-6 h-24 w-full rounded-2xl" />
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
      <Skeleton className="mt-5 h-[380px] w-full rounded-2xl" />
    </div>
  );
}

export default function ManagerReportsPage() {
  const [filter, setFilter] = useState<ManagerFilterState>(DEFAULT_FILTER);
  const { data, error, loading, refreshing, refetch } = useApi<ManagerAnalytics>(`/api/manager/kpi?${buildQuery(filter)}`);

  if (loading && !data) return <ReportsSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  const k = data.kpis;
  const ai = k.modelAccuracy;
  const generatedAt = formatDateTimeId(data.generatedAt);
  const ordersHref = `/api/manager/export?${buildQuery(filter, { dataset: "orders" })}`;
  const kpiHref = `/api/manager/export?${buildQuery(filter, { dataset: "kpi" })}`;

  const kpiRows: Array<{ name: string; target: string; baseline: string; actual: string; achieved: boolean | null; note: string }> = [
    {
      name: "Total volume pesanan",
      target: "Tidak ada target PRD",
      baseline: "Tidak ada estimasi",
      actual: `${formatNumber(k.volume.units)} unit`,
      achieved: null,
      note: `${formatNumber(k.volume.orders)} pesanan dihitung Â· nilai ${formatRupiah(k.volume.value)}`,
    },
    {
      name: "Tingkat stockout",
      target: `â‰¤ ${formatPercent(k.stockout.target, 0)}`,
      baseline: formatPercent(k.stockout.baseline, 0),
      actual: k.stockout.actual === null ? "â€”" : formatPercent(k.stockout.actual, 2),
      achieved: k.stockout.achieved,
      note: `${formatNumber(k.stockout.stockoutDays)} dari ${formatNumber(k.stockout.totalDays)} hari-produk`,
    },
    {
      name: "Tingkat overstock (stok > 14 hari penjualan)",
      target: `â‰¤ ${formatPercent(k.overstock.target, 0)}`,
      baseline: formatPercent(k.overstock.baseline, 0),
      actual: k.overstock.actual === null ? "â€”" : formatPercent(k.overstock.actual, 2),
      achieved: k.overstock.achieved,
      note: `${formatNumber(k.overstock.overstockDays)} dari ${formatNumber(k.overstock.totalDays)} hari-produk`,
    },
    {
      name: "Ketepatan jadwal pengiriman",
      target: `â‰¥ ${formatPercent(k.schedule.target, 0)}`,
      baseline: formatPercent(k.schedule.baseline, 0),
      actual: k.schedule.actual === null ? "â€”" : formatPercent(k.schedule.actual, 1),
      achieved: k.schedule.achieved,
      note: `${formatNumber(k.schedule.onTime)} dari ${formatNumber(k.schedule.total)} pesanan diterima tepat waktu`,
    },
    {
      name: "Rata-rata waktu pemrosesan pesanan",
      target: `â‰¤ ${k.processing.targetMinutes} menit`,
      baseline: `${k.processing.baselineMinutes} menit`,
      actual: k.processing.actualMinutes === null ? "â€”" : `${formatNumber(k.processing.actualMinutes, 2)} menit`,
      achieved: k.processing.achieved,
      note: `${k.processing.sampleCount} pesanan (submittedAt â†’ approvedAt)`,
    },
    {
      name: "Tingkat adopsi rekomendasi AI",
      target: "Tidak ada target PRD",
      baseline: "Tidak ada estimasi",
      actual: k.adoption.actual === null ? "â€”" : formatPercent(k.adoption.actual, 1),
      achieved: null,
      note: `${k.adoption.followed}/${k.adoption.itemsWithRecommendation} item mengikuti rekomendasi Â· kedekatan ${k.adoption.avgCloseness === null ? "â€”" : formatPercent(k.adoption.avgCloseness, 1)}`,
    },
    {
      name: "Akurasi model AI (100% âˆ’ MAPE)",
      target: `MAPE ${ai.targetLowPct}â€“${ai.targetHighPct}%`,
      baseline: "MAPE 35% (manual)",
      actual: ai.actualAccuracyPct === null ? "â€”" : `${formatPercentValue(ai.actualAccuracyPct, 2)} (MAPE ${formatPercentValue(ai.mape, 2)})`,
      achieved: ai.targetAchieved,
      note: ai.mape === null ? "Model belum dilatih" : `Baseline MA4 ${formatPercentValue(ai.baselineMape ?? 0, 2)} Â· peningkatan ${formatPercentValue(ai.improvementPct ?? 0, 2)} Â· ${ai.modelVersion}`,
    },
  ];

  function statusBadge(achieved: boolean | null) {
    if (achieved === null) return <Badge variant="secondary">Tanpa target</Badge>;
    return achieved ? <Badge variant="success">Tercapai</Badge> : <Badge variant="danger">Belum tercapai</Badge>;
  }

  return (
    <div>
      <PageHeader
        title="Laporan"
        description="Ringkasan eksekutif performa distribusi dan evaluasi model AI, siap diekspor ke CSV untuk lampiran laporan UAS."
        actions={
          <Button asChild variant="outline">
            <Link href="/manager/model">
              <BrainCircuit className="h-4 w-4" /> Evaluasi Model AI
            </Link>
          </Button>
        }
      />

      <ManagerFilterBar value={filter} onChange={setFilter} loading={refreshing} />

      {/* Ekspor CSV */}
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="surface-card flex flex-col p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div>
              <h2 className="section-title">Laporan Pesanan (CSV)</h2>
              <p className="mt-1 text-sm leading-relaxed text-neutral-500">
                Daftar pesanan pada filter terpilih: nomor pesanan, tanggal pesan, retailer, tipe, wilayah, status, tanggal diminta/disetujui/diterima, jumlah produk, total unit, total nilai (IDR), catatan admin, dan alasan penolakan.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
            <Badge variant="outline">{data.ordersInPeriod} pesanan dalam periode</Badge>
            <span>{describeFilter(filter)}</span>
          </div>
          <div className="mt-auto pt-5">
            <a
              href={ordersHref}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-red px-5 text-sm font-semibold text-white shadow-sm shadow-brand-red/25 transition-colors hover:bg-brand-deep sm:w-auto"
            >
              <Download className="h-4 w-4" /> Unduh Laporan Pesanan (CSV)
            </a>
          </div>
        </div>

        <div className="surface-card flex flex-col p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h2 className="section-title">Ringkasan KPI & Evaluasi Model (CSV)</h2>
              <p className="mt-1 text-sm leading-relaxed text-neutral-500">
                Tabel KPI lengkap (target bisnis, estimasi awal, hasil aktual simulasi, status, catatan) ditambah metrik model AI: versi, tanggal latih, MAE, MAPE, WAPE, baseline MAPE, dan peningkatan relatif.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
            <Badge variant="outline">{data.filters.label}</Badge>
            <span>Target & estimasi awal dari PRD Â· hasil aktual dari database simulasi</span>
          </div>
          <div className="mt-auto pt-5">
            <a
              href={kpiHref}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-5 text-sm font-semibold text-brand-ink shadow-sm transition-colors hover:border-brand-red/30 hover:bg-brand-red/5 hover:text-brand-red sm:w-auto"
            >
              <Download className="h-4 w-4" /> Unduh Ringkasan KPI (CSV)
            </a>
          </div>
        </div>
      </section>

      {/* Ringkasan eksekutif */}
      <section className="surface-card mt-5 overflow-hidden">
        <div className="bg-brand-radial relative overflow-hidden px-5 py-5 text-white sm:px-6">
          <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
          <div className="relative flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70">Laporan Eksekutif Â· Data Simulasi</p>
              <h2 className="mt-1 font-heading text-xl font-bold tracking-tight">Ringkasan Performa Distribusi</h2>
            </div>
            <div className="text-xs text-white/80 sm:text-right">
              <p>Periode {formatDateId(data.filters.startDate)} â€“ {formatDateId(data.filters.endDate)}</p>
              <p className="mt-0.5">Dihasilkan {generatedAt} WIB</p>
            </div>
          </div>
        </div>

        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <h3 className="text-[13px] font-semibold text-brand-ink">Filter laporan</h3>
            <p className="mt-1 text-xs text-neutral-500">{describeFilter(filter)}</p>

            <h3 className="mt-5 text-[13px] font-semibold text-brand-ink">Temuan utama</h3>
            <ul className="mt-2.5 space-y-2.5 text-[13px] leading-relaxed text-neutral-600">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Tercatat <strong className="text-brand-ink">{formatNumber(k.volume.orders)} pesanan</strong> dengan total{" "}
                  <strong className="text-brand-ink">{formatNumber(k.volume.units)} unit</strong> senilai{" "}
                  <strong className="text-brand-ink">{formatRupiah(k.volume.value)}</strong> pada periode ini.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                {k.stockout.achieved ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
                <span>
                  Tingkat stockout aktual <strong className="text-brand-ink">{k.stockout.actual === null ? "â€”" : formatPercent(k.stockout.actual, 2)}</strong>{" "}
                  (target â‰¤ {formatPercent(k.stockout.target, 0)}, estimasi awal {formatPercent(k.stockout.baseline, 0)}) â€”{" "}
                  {k.stockout.achieved === null ? "belum ada data" : k.stockout.achieved ? "memenuhi target" : "belum memenuhi target"}. Overstock{" "}
                  <strong className="text-brand-ink">{k.overstock.actual === null ? "â€”" : formatPercent(k.overstock.actual, 2)}</strong> (target â‰¤{" "}
                  {formatPercent(k.overstock.target, 0)}, estimasi awal {formatPercent(k.overstock.baseline, 0)}).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                {k.schedule.achieved ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
                <span>
                  Ketepatan jadwal pengiriman <strong className="text-brand-ink">{k.schedule.actual === null ? "â€”" : formatPercent(k.schedule.actual, 1)}</strong>{" "}
                  (target â‰¥ {formatPercent(k.schedule.target, 0)}, estimasi awal {formatPercent(k.schedule.baseline, 0)}); rata-rata waktu pemrosesan admin{" "}
                  <strong className="text-brand-ink">{k.processing.actualMinutes === null ? "â€”" : `${formatNumber(k.processing.actualMinutes, 2)} menit`}</strong>{" "}
                  (target â‰¤ {k.processing.targetMinutes} menit, estimasi awal {k.processing.baselineMinutes} menit).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0 text-brand-violet" style={{ color: "#4F46E5" }} />
                <span>
                  Tingkat adopsi rekomendasi AI <strong className="text-brand-ink">{k.adoption.actual === null ? "â€”" : formatPercent(k.adoption.actual, 1)}</strong>{" "}
                  ({k.adoption.followed} dari {k.adoption.itemsWithRecommendation} item persis mengikuti rekomendasi). Model{" "}
                  <strong className="text-brand-ink">{ai.modelVersion ?? "belum dilatih"}</strong>
                  {ai.mape !== null ? (
                    <>
                      {" "}memperoleh MAPE <strong className="text-brand-ink">{formatPercentValue(ai.mape, 2)}</strong> dibanding baseline MA4{" "}
                      {formatPercentValue(ai.baselineMape ?? 0, 2)} (peningkatan {formatPercentValue(ai.improvementPct ?? 0, 2)} relatif; target â‰¥ 20% â†’{" "}
                      {ai.targetAchieved ? "tercapai" : "belum tercapai"}).
                    </>
                  ) : (
                    "."
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                {data.riskSummary.atRiskRetailers > 0 ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> : <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
                <span>
                  Terdapat <strong className="text-brand-ink">{data.riskSummary.atRiskRetailers} retailer</strong> berisiko kehabisan stok,{" "}
                  {data.riskSummary.criticalRetailers} di antaranya memiliki produk kritis (stok habis atau &lt; 1,5 hari penjualan) berdasarkan snapshot stok terkini.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-neutral-100 bg-neutral-50/60 p-4 sm:p-5">
            <h3 className="text-[13px] font-semibold text-brand-ink">Legenda & metodologi</h3>
            <dl className="mt-3 space-y-3 text-[11px] leading-relaxed text-neutral-500">
              <div>
                <dt className="font-semibold text-neutral-700">Target bisnis</dt>
                <dd>Angka sasaran yang dikutip dari PRD (bukan hasil pengukuran).</dd>
              </div>
              <div>
                <dt className="font-semibold text-neutral-700">Estimasi awal</dt>
                <dd>Kondisi sebelum ShelfReady menurut PRD (stockout 12%, overstock 20%, ketepatan kirim 60%, proses 15 menit, MAPE manual 35%).</dd>
              </div>
              <div>
                <dt className="font-semibold text-neutral-700">Hasil aktual (simulasi)</dt>
                <dd>Dihitung langsung dari database: volume dari orders, stockout/overstock dari window function sales_logs, ketepatan dari deliveredDate â‰¤ requestedDate, waktu proses dari submittedAt â†’ approvedAt, adopsi dari order_items, akurasi dari model_metrics.</dd>
              </div>
              <div>
                <dt className="font-semibold text-neutral-700">Periode stok & tren</dt>
                <dd>Analitik stok memakai lookback 13 hari sebelum periode untuk rata-rata 14 hari; snapshot risiko memakai 14 hari terakhir hingga hari ini.</dd>
              </div>
            </dl>
            <p className="mt-4 flex items-start gap-1.5 rounded-xl bg-white px-3 py-2.5 text-[11px] leading-relaxed text-neutral-500 shadow-sm">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-red" />
              Seluruh data adalah simulasi akademik, bukan data riil Coca-Cola. File CSV memakai UTF-8 dengan BOM agar karakter Indonesia tampil benar di Excel.
            </p>
          </div>
        </div>
      </section>

      {/* Tabel KPI */}
      <section className="surface-card mt-5 overflow-hidden">
        <div className="flex flex-col gap-2 p-5 pb-3 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
          <div>
            <h2 className="section-title">Tabel KPI â€” Target vs Estimasi Awal vs Hasil Aktual</h2>
            <p className="mt-1 text-xs text-neutral-400">Ketiga jenis angka dipisahkan secara eksplisit sesuai PRD</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">Target bisnis</Badge>
            <Badge variant="outline">Estimasi awal</Badge>
            <Badge variant="default">Hasil aktual simulasi</Badge>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5 sm:pl-6">KPI</TableHead>
              <TableHead>Target Bisnis (PRD)</TableHead>
              <TableHead>Estimasi Awal (PRD)</TableHead>
              <TableHead>Hasil Aktual (Simulasi)</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="pr-5 sm:pr-6">Catatan Perhitungan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {kpiRows.map((row) => (
              <TableRow key={row.name}>
                <TableCell className="pl-5 text-[13px] font-semibold text-brand-ink sm:pl-6">{row.name}</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-neutral-500">{row.target}</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-neutral-500">{row.baseline}</TableCell>
                <TableCell className="whitespace-nowrap text-[13px] font-bold text-brand-ink">{row.actual}</TableCell>
                <TableCell>{statusBadge(row.achieved)}</TableCell>
                <TableCell className="max-w-[300px] pr-5 text-[11px] leading-relaxed text-neutral-400 sm:pr-6">{row.note}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {/* Retailer berisiko */}
      <section className="surface-card mt-5 overflow-hidden">
        <div className="flex flex-col gap-2 p-5 pb-3 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
          <div>
            <h2 className="section-title">Lampiran: Retailer Berisiko Kehabisan Stok</h2>
            <p className="mt-1 text-xs text-neutral-400">Snapshot stok 7 hari terakhir Â· {data.riskSummary.atRiskRetailers} retailer berisiko dari {data.riskSummary.evaluatedProducts} produk-retailer dievaluasi</p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/manager/distribution">
              <Users className="h-3.5 w-3.5" /> Analisis Distribusi
            </Link>
          </Button>
        </div>
        {data.riskRetailers.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-neutral-400">Tidak ada retailer berisiko pada filter ini.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 sm:pl-6">Retailer</TableHead>
                <TableHead>Tipe / Wilayah</TableHead>
                <TableHead className="text-center">Kritis</TableHead>
                <TableHead className="text-center">Menipis</TableHead>
                <TableHead>Produk Paling Kritis</TableHead>
                <TableHead className="pr-5 text-right sm:pr-6">Total Stok</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.riskRetailers.slice(0, 10).map((r) => (
                <TableRow key={r.retailerId}>
                  <TableCell className="pl-5 sm:pl-6">
                    <p className="text-[13px] font-semibold text-brand-ink">{r.retailerName}</p>
                    <p className="text-[11px] text-neutral-400">{r.retailerCode}</p>
                  </TableCell>
                  <TableCell className="text-xs">
                    {retailerTypeLabel(r.type)} Â· {r.area}
                  </TableCell>
                  <TableCell className={cn("text-center text-xs font-bold", r.criticalProducts > 0 ? "text-rose-600" : "text-neutral-300")}>{r.criticalProducts}</TableCell>
                  <TableCell className={cn("text-center text-xs font-bold", r.lowProducts > 0 ? "text-amber-600" : "text-neutral-300")}>{r.lowProducts}</TableCell>
                  <TableCell className="text-xs text-neutral-600">
                    {r.worstProduct} <span className="text-neutral-400">(Â±{r.worstDaysCover} hari)</span>
                  </TableCell>
                  <TableCell className="pr-5 text-right text-xs font-semibold text-brand-ink sm:pr-6">{formatNumber(r.totalStock)} unit</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-400">
        <span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Laporan dihasilkan otomatis dari database simulasi</span>
        <Link href="/manager" className="inline-flex items-center gap-1 font-semibold text-brand-red hover:underline">
          Kembali ke Dashboard KPI <ArrowRight className="h-3 w-3" />
        </Link>
      </p>
    </div>
  );
}
