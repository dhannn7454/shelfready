"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Layers, MapPin, PieChart, ShoppingBag, Store, TrendingUp, Wallet } from "lucide-react";
import { ProductSalesChart, StatusDonutChart } from "@/components/charts";
import { DEFAULT_FILTER, ManagerFilterBar, buildQuery, describeFilter } from "@/components/manager/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY_LABEL, type ProductCategory } from "@/lib/constants";
import { formatDateId } from "@/lib/date";
import { formatCompact, formatNumber, formatPercent, formatRupiah, retailerTypeLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ManagerAnalytics, ManagerFilterState } from "@/types/analytics";

const AREA_COLORS = ["#F40009", "#B90009", "#F97316", "#0EA5E9", "#0E9F6E"];
const CATEGORY_COLORS: Record<string, string> = {
  cola: "#F40009",
  sprite: "#0E9F6E",
  fanta: "#F97316",
  water: "#0EA5E9",
};
const TYPE_COLORS: Record<string, string> = {
  warung: "#F40009",
  minimarket: "#171717",
  restoran: "#D97706",
};

function skuSizeLabel(sku: string): string {
  if (sku.endsWith("1500B")) return "1.5 L";
  if (sku.endsWith("390B")) return "390 ml";
  if (sku.endsWith("250K")) return "250 ml";
  if (sku.endsWith("600B")) return "600 ml";
  return "";
}

function DistributionSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-2 h-4 w-[520px] max-w-full" />
      <Skeleton className="mt-6 h-24 w-full rounded-2xl" />
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-[320px] rounded-2xl" />
        <Skeleton className="h-[320px] rounded-2xl" />
      </div>
    </div>
  );
}

export default function ManagerDistributionPage() {
  const [filter, setFilter] = useState<ManagerFilterState>(DEFAULT_FILTER);
  const { data, error, loading, refreshing, refetch } = useApi<ManagerAnalytics>(`/api/manager/kpi?${buildQuery(filter)}`);

  const productChart = useMemo(
    () =>
      (data?.salesByProduct ?? []).slice(0, 10).map((p) => ({
        label: `${p.productName} ${skuSizeLabel(p.sku)}`.trim(),
        qtySold: p.qtySold,
        accent: p.accent,
      })),
    [data]
  );

  if (loading && !data) return <DistributionSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  const k = data.kpis;
  const dist = data.distribution;
  const totalQtySold = data.salesByProduct.reduce((s, p) => s + p.qtySold, 0);
  const totalAreaValue = dist.byArea.reduce((s, a) => s + a.value, 0) || 1;
  const totalTypeValue = dist.byType.reduce((s, t) => s + t.value, 0) || 1;
  const topArea = dist.byArea[0];

  return (
    <div>
      <PageHeader
        title="Analisis Distribusi"
        description="Pahami sebaran pesanan dan penjualan menurut wilayah, tipe retailer, kategori produk, dan retailer teratas. Gunakan filter untuk mempersempit analisis."
        actions={
          <>
            <a
              href={`/api/manager/export?${buildQuery(filter, { dataset: "orders" })}`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 text-sm font-semibold text-brand-ink shadow-sm transition-colors hover:border-brand-red/30 hover:bg-brand-red/5 hover:text-brand-red"
            >
              <Download className="h-4 w-4" /> Ekspor Pesanan (CSV)
            </a>
            <Link href="/manager" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-red px-4 text-sm font-semibold text-white shadow-sm shadow-brand-red/25 transition-colors hover:bg-brand-deep">
              Dashboard KPI <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <ManagerFilterBar value={filter} onChange={setFilter} loading={refreshing} />
      <p className="mt-3 text-[11px] text-neutral-400">
        Periode {formatDateId(data.filters.startDate)} s.d. {formatDateId(data.filters.endDate)} · {describeFilter(filter)}
      </p>

      <section className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pesanan Dihitung" value={<>{formatNumber(k.volume.orders)} <span className="font-sans text-sm font-medium text-neutral-400">pesanan</span></>} hint={`${formatNumber(k.volume.units)} unit dipesan pada periode ini`} icon={ShoppingBag} tone="red" />
        <StatCard label="Nilai Pesanan" value={<span className="text-[24px]">{formatRupiah(k.volume.value)}</span>} hint="Harga satuan × jumlah pada pesanan dihitung" icon={Wallet} tone="emerald" />
        <StatCard label="Rata-rata Nilai Pesanan" value={k.volume.avgOrderValue === null ? "—" : <span className="text-[24px]">{formatRupiah(k.volume.avgOrderValue)}</span>} hint="Nilai pesanan ÷ jumlah pesanan dihitung" icon={TrendingUp} tone="sky" />
        <StatCard label="Unit Terjual (POS)" value={<>{formatCompact(totalQtySold)} <span className="font-sans text-sm font-medium text-neutral-400">unit</span></>} hint={topArea ? `Wilayah teratas: ${topArea.area} (${formatRupiah(topArea.value)})` : "Belum ada penjualan"} icon={Layers} tone="violet" />
      </section>

      {/* Wilayah & tipe retailer */}
      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Distribusi Pesanan per Wilayah</h2>
              <p className="mt-1 text-xs text-neutral-400">Berdasarkan nilai pesanan (Rp) dan jumlah pesanan</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <MapPin className="h-5 w-5" />
            </span>
          </div>
          {dist.byArea.length === 0 ? (
            <EmptyState icon={MapPin} title="Belum ada pesanan" description="Tidak ada pesanan pada filter yang dipilih." className="py-8" />
          ) : (
            <ul className="mt-5 space-y-4">
              {dist.byArea.map((a, i) => {
                const share = a.value / totalAreaValue;
                return (
                  <li key={a.area}>
                    <div className="flex items-end justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-bold text-white" style={{ backgroundColor: AREA_COLORS[i % AREA_COLORS.length] }}>
                          {i + 1}
                        </span>
                        <div>
                          <p className="text-[13px] font-semibold text-brand-ink">{a.area}</p>
                          <p className="text-[11px] text-neutral-400">{formatNumber(a.orders)} pesanan · {formatNumber(a.units)} unit</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-heading text-sm font-bold text-brand-ink">{formatRupiah(a.value)}</p>
                        <p className="text-[11px] text-neutral-400">{formatPercent(share, 1)} dari nilai</p>
                      </div>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(share * 100, 2)}%`, backgroundColor: AREA_COLORS[i % AREA_COLORS.length] }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Distribusi Pesanan per Tipe Retailer</h2>
              <p className="mt-1 text-xs text-neutral-400">Warung, minimarket, dan restoran</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <Store className="h-5 w-5" />
            </span>
          </div>
          {dist.byType.length === 0 ? (
            <EmptyState icon={Store} title="Belum ada pesanan" description="Tidak ada pesanan pada filter yang dipilih." className="py-8" />
          ) : (
            <ul className="mt-5 space-y-4">
              {dist.byType.map((t) => {
                const share = t.value / totalTypeValue;
                return (
                  <li key={t.type} className="rounded-2xl border border-neutral-100 bg-neutral-50/50 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: TYPE_COLORS[t.type] ?? "#737373" }} />
                        <p className="text-[13px] font-semibold text-brand-ink">{retailerTypeLabel(t.type)}</p>
                        <Badge variant="secondary">{formatPercent(share, 1)} nilai</Badge>
                      </div>
                      <p className="font-heading text-sm font-bold text-brand-ink">{formatRupiah(t.value)}</p>
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(share * 100, 2)}%`, backgroundColor: TYPE_COLORS[t.type] ?? "#737373" }} />
                    </div>
                    <div className="mt-2 flex justify-between text-[11px] text-neutral-400">
                      <span>{formatNumber(t.orders)} pesanan</span>
                      <span>{formatNumber(t.units)} unit</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {dist.byCategory.length > 0 ? (
            <div className="mt-6 border-t border-neutral-100 pt-5">
              <h3 className="text-[13px] font-semibold text-brand-ink">Komposisi Penjualan per Kategori Produk</h3>
              <p className="mt-0.5 text-[11px] text-neutral-400">Total unit terjual di retailer (sales_logs)</p>
              <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-neutral-100">
                {dist.byCategory.map((c) => {
                  const share = totalQtySold > 0 ? c.qtySold / totalQtySold : 0;
                  return <div key={c.category} style={{ width: `${share * 100}%`, backgroundColor: CATEGORY_COLORS[c.category] ?? "#737373" }} title={`${CATEGORY_LABEL[c.category as ProductCategory] ?? c.category}: ${formatNumber(c.qtySold)} unit (${formatPercent(share, 1)})`} />;
                })}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                {dist.byCategory.map((c) => (
                  <li key={c.category} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 text-neutral-500">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[c.category] ?? "#737373" }} />
                      {CATEGORY_LABEL[c.category as ProductCategory] ?? c.category}
                    </span>
                    <span className="font-semibold text-brand-ink">
                      {formatNumber(c.qtySold)} <span className="font-normal text-neutral-400">({totalQtySold > 0 ? formatPercent(c.qtySold / totalQtySold, 0) : "0%"})</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {/* Produk terlaris + status pesanan */}
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="surface-card p-5 sm:p-6 xl:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Penjualan per Produk</h2>
              <p className="mt-1 text-xs text-neutral-400">10 SKU dengan penjualan tertinggi (unit terjual) · {data.filters.label}</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <PieChart className="h-5 w-5" />
            </span>
          </div>
          {productChart.length > 0 ? (
            <div className="mt-4">
              <ProductSalesChart data={productChart} height={360} />
            </div>
          ) : (
            <EmptyState icon={PieChart} title="Belum ada penjualan" description="Tidak ada data penjualan pada filter yang dipilih." className="py-10" />
          )}
        </div>

        <div className="surface-card p-5 sm:p-6">
          <h2 className="section-title">Status Pesanan</h2>
          <p className="mt-1 text-xs text-neutral-400">Komposisi status pada periode terpilih</p>
          <div className="mt-5">
            <StatusDonutChart data={data.statusDistribution} /></div>
        </div>
      </section>

      {/* Retailer teratas + retailer berisiko */}
      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="surface-card overflow-hidden">
          <div className="p-5 pb-3 sm:px-6 sm:pt-6">
            <h2 className="section-title">Retailer dengan Nilai Pesanan Tertinggi</h2>
            <p className="mt-1 text-xs text-neutral-400">8 retailer teratas pada periode & filter terpilih</p>
          </div>
          {dist.topRetailers.length === 0 ? (
            <EmptyState icon={Store} title="Belum ada data retailer" description="Belum ada pesanan yang dihitung pada filter ini." className="py-8" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 sm:pl-6">#</TableHead>
                  <TableHead>Retailer</TableHead>
                  <TableHead className="text-right">Pesanan</TableHead>
                  <TableHead className="pr-5 text-right sm:pr-6">Nilai</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dist.topRetailers.map((r, i) => (
                  <TableRow key={r.retailerId}>
                    <TableCell className="pl-5 sm:pl-6">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-neutral-100 text-[11px] font-bold text-neutral-600">{i + 1}</span>
                    </TableCell>
                    <TableCell>
                      <p className="text-[13px] font-semibold text-brand-ink">{r.name}</p>
                      <p className="mt-0.5 text-[11px] text-neutral-400">
                        {retailerTypeLabel(r.type)} · {r.area}
                      </p>
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatNumber(r.orders)}
                      <p className="text-[11px] text-neutral-400">{formatNumber(r.units)} unit</p>
                    </TableCell>
                    <TableCell className="pr-5 text-right text-[13px] font-semibold text-brand-ink sm:pr-6">{formatRupiah(r.value)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="surface-card overflow-hidden">
          <div className="flex items-start justify-between gap-3 p-5 pb-3 sm:px-6 sm:pt-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="section-title">Retailer Berisiko Kehabisan Stok</h2>
                <Badge variant={data.riskRetailers.length > 0 ? "warning" : "success"}>{data.riskSummary.atRiskRetailers} retailer</Badge>
              </div>
              <p className="mt-1 text-xs text-neutral-400">Snapshot stok 7 hari terakhir · dihitung dari seluruh produk aktif retailer</p>
            </div>
          </div>
          {data.riskRetailers.length === 0 ? (
            <EmptyState icon={Store} title="Semua retailer aman" description="Tidak ada retailer dengan produk kritis atau menipis pada filter ini." className="py-8" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 sm:pl-6">Retailer</TableHead>
                  <TableHead className="text-center">Kritis</TableHead>
                  <TableHead className="text-center">Menipis</TableHead>
                  <TableHead>Produk Paling Kritis</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.riskRetailers.map((r) => (
                  <TableRow key={r.retailerId}>
                    <TableCell className="pl-5 sm:pl-6">
                      <p className="text-[13px] font-semibold text-brand-ink">{r.retailerName}</p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">
                        {r.retailerCode} · {retailerTypeLabel(r.type)} · {r.area}
                      </p>
                    </TableCell>
                    <TableCell className="text-center">
                      {r.criticalProducts > 0 ? <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">{r.criticalProducts}</span> : <span className="text-xs text-neutral-300">0</span>}
                    </TableCell>
                    <TableCell className="text-center">
                      {r.lowProducts > 0 ? <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{r.lowProducts}</span> : <span className="text-xs text-neutral-300">0</span>}
                    </TableCell>
                    <TableCell>
                      <p className="max-w-[170px] truncate text-xs text-neutral-600" title={r.worstProduct}>{r.worstProduct}</p>
                      <p className="mt-0.5 text-[11px] text-neutral-400">±{r.worstDaysCover} hari · stok {formatNumber(r.totalStock)} unit</p>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>

      <p className="mt-6 flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Distribusi wilayah & tipe dihitung dari pesanan berstatus Diajukan, Disetujui, Dijadwal Ulang, Dikirim, dan Diterima. Penjualan per produk & kategori dihitung dari sales_logs harian retailer. Semua data adalah simulasi.
      </p>
    </div>
  );
}
