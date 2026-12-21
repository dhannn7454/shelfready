"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Info,
  Loader2,
  Save,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { ProductHistoryChart } from "@/components/charts";
import { ProductVisual, productBackdrop } from "@/components/product/product-visual";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addDays, dateRange, formatDateId, shortDateLabel, todayWIB } from "@/lib/date";
import { formatNumber, formatRupiah } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";

interface ProductLite {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  packaging: string;
  unitSize: string;
  unitsPerCase: number;
  price: number;
  accent: string;
}

interface LogRow {
  id: string;
  productId: string;
  date: string;
  qtySold: number;
  stockEnd: number;
  promoFlag: boolean;
}

interface SalesResponse {
  products: ProductLite[];
  logs: LogRow[];
  today: string;
  days: number;
}

const TONE_BADGE: Record<string, "success" | "warning" | "danger"> = {
  safe: "success",
  low: "warning",
  critical: "danger",
};

const TONE_LABEL: Record<string, string> = {
  safe: "Stok aman",
  low: "Stok menipis",
  critical: "Risiko kehabisan stok",
};

const TONE_BOX: Record<string, string> = {
  safe: "border-emerald-200 bg-emerald-50 text-emerald-800",
  low: "border-amber-200 bg-amber-50 text-amber-800",
  critical: "border-rose-200 bg-rose-50 text-rose-800",
};

const TONE_DOT: Record<string, string> = {
  safe: "bg-emerald-500",
  low: "bg-amber-500",
  critical: "bg-rose-500",
};

function computeTone(stock: number, avgDaily: number) {
  const days = avgDaily > 0 ? stock / avgDaily : stock > 0 ? 99 : 0;
  if (stock <= 0 || days < 1.5) return { tone: "critical", days, label: TONE_LABEL.critical };
  if (days < 4) return { tone: "low", days, label: TONE_LABEL.low };
  return { tone: "safe", days, label: TONE_LABEL.safe };
}

function StockSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 h-4 w-full max-w-96" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Skeleton className="h-[520px] w-full rounded-2xl" />
        <div className="space-y-5">
          <Skeleton className="h-[330px] w-full rounded-2xl" />
          <Skeleton className="h-[300px] w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export default function RetailerStockPage() {
  const { data, error, loading, refetch } = useApi<SalesResponse>("/api/retailer/sales?days=90");
  const today = todayWIB();
  const minDate = addDays(today, -30);
  const last30Dates = useMemo(() => dateRange(addDays(today, -29), today), [today]);

  const products = useMemo(() => data?.products ?? [], [data]);
  const logs = useMemo(() => data?.logs ?? [], [data]);

  const [chartProductId, setChartProductId] = useState("");
  const [productId, setProductId] = useState("");
  const [date, setDate] = useState(today);
  const [qtySold, setQtySold] = useState("");
  const [stockEnd, setStockEnd] = useState("");
  const [promoFlag, setPromoFlag] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (products.length && !products.some((p) => p.id === productId)) {
      setProductId(products[0].id);
      setChartProductId(products[0].id);
    }
  }, [products, productId]);

  // Statistik per produk berdasarkan data 90 hari terakhir
  const productStats = useMemo(() => {
    const map = new Map<string, { stock: number; lastDate: string; avg7: number; sold30: number; tone: string; days: number }>();
    const start7 = addDays(today, -6);
    const start30 = addDays(today, -29);
    for (const p of products) {
      const plogs = logs.filter((l) => l.productId === p.id).sort((a, b) => a.date.localeCompare(b.date));
      if (!plogs.length) continue;
      const latest = plogs[plogs.length - 1];
      const last7 = plogs.filter((l) => l.date >= start7);
      const avg7 = last7.length ? last7.reduce((s, l) => s + l.qtySold, 0) / 7 : 0;
      const sold30 = plogs.filter((l) => l.date >= start30).reduce((s, l) => s + l.qtySold, 0);
      const tone = computeTone(latest.stockEnd, avg7);
      map.set(p.id, { stock: latest.stockEnd, lastDate: latest.date, avg7, sold30, tone: tone.tone, days: Math.min(tone.days, 99) });
    }
    return map;
  }, [products, logs, today]);

  const counts = useMemo(() => {
    let safe = 0;
    let low = 0;
    let critical = 0;
    let sold30 = 0;
    for (const s of productStats.values()) {
      if (s.tone === "safe") safe += 1;
      else if (s.tone === "low") low += 1;
      else critical += 1;
      sold30 += s.sold30;
    }
    return { safe, low, critical, sold30, tracked: productStats.size };
  }, [productStats]);

  // Isi formulir saat produk/tanggal berubah (atau setelah data disegarkan)
  useEffect(() => {
    if (!productId) return;
    const existing = logs.find((l) => l.productId === productId && l.date === date);
    if (existing) {
      setQtySold(String(existing.qtySold));
      setStockEnd(String(existing.stockEnd));
      setPromoFlag(existing.promoFlag);
    } else {
      const stats = productStats.get(productId);
      setQtySold("");
      setStockEnd(stats ? String(stats.stock) : "");
      setPromoFlag(false);
    }
  }, [productId, date, logs, productStats]);

  const selectedProduct = products.find((p) => p.id === productId) ?? null;
  const existingLog = logs.find((l) => l.productId === productId && l.date === date) ?? null;
  const selectedStats = productId ? productStats.get(productId) : undefined;

  const parsedQty = qtySold === "" ? NaN : Number(qtySold);
  const parsedStock = stockEnd === "" ? NaN : Number(stockEnd);
  const avgDailyRef = selectedStats?.avg7 ?? 0;
  const previewTone = Number.isFinite(parsedStock) ? computeTone(parsedStock, avgDailyRef) : null;

  // Grafik & riwayat produk yang dipilih
  const chartProduct = products.find((p) => p.id === chartProductId) ?? products[0] ?? null;
  const chartLogs = useMemo(
    () => logs.filter((l) => l.productId === chartProduct?.id).sort((a, b) => a.date.localeCompare(b.date)),
    [logs, chartProduct?.id]
  );
  const chartData = useMemo(() => {
    if (!chartProduct) return [];
    const byDate = new Map(logs.filter((l) => l.productId === chartProduct.id).map((l) => [l.date, l]));
    return last30Dates.map((d) => ({ label: shortDateLabel(d), qtySold: byDate.get(d)?.qtySold ?? 0, stockEnd: byDate.get(d)?.stockEnd ?? 0 }));
  }, [logs, chartProduct, last30Dates]);
  const chartAvg7 = chartProduct ? productStats.get(chartProduct.id)?.avg7 ?? 0 : 0;
  const recentRows = useMemo(() => [...chartLogs].reverse().slice(0, 10), [chartLogs]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!productId) {
      setFormError("Pilih produk terlebih dahulu.");
      return;
    }
    if (!date || date > today) {
      setFormError("Tanggal pencatatan tidak boleh di masa depan.");
      return;
    }
    if (date < minDate) {
      setFormError("Pencatatan hanya dapat dilakukan untuk 30 hari terakhir.");
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty < 0) {
      setFormError("Jumlah penjualan harus bilangan bulat 0 atau lebih.");
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setFormError("Sisa stok harus bilangan bulat 0 atau lebih.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>("/api/retailer/sales", {
        method: "POST",
        body: JSON.stringify({ productId, date, qtySold: parsedQty, stockEnd: parsedStock, promoFlag }),
      });
      toast.success(res.message);
      await refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan catatan stok.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !data) return <StockSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  return (
    <div>
      <PageHeader
        title="Stok dan Penjualan"
        description="Catat penjualan harian dan sisa stok setiap produk. Data ini langsung menjadi input prediksi AI untuk rekomendasi pesanan Anda."
        actions={
          <Button asChild>
            <Link href="/retailer/order">
              <ShoppingCart className="h-4 w-4" /> Buat Pesanan
            </Link>
          </Button>
        }
      />

      {/* Ringkasan status ketersediaan */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Stok Aman" value={formatNumber(counts.safe)} hint={`${counts.tracked} produk memiliki data stok`} icon={CheckCircle2} tone="emerald" badge={<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Hijau</span>} />
        <StatCard label="Stok Menipis" value={formatNumber(counts.low)} hint="Perkiraan habis dalam 1,5â€“4 hari" icon={AlertTriangle} tone="amber" badge={<span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700"><span className="h-2 w-2 rounded-full bg-amber-500" /> Kuning</span>} />
        <StatCard label="Risiko Kehabisan Stok" value={formatNumber(counts.critical)} hint="Stok habis atau habis dalam < 1,5 hari" icon={AlertTriangle} tone="rose" badge={<span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"><span className="h-2 w-2 rounded-full bg-rose-500" /> Merah</span>} />
        <StatCard label="Penjualan 30 Hari" value={<>{formatNumber(counts.sold30)} <span className="font-sans text-sm font-medium text-neutral-400">unit</span></>} hint="Total seluruh produk berdasarkan catatan Anda" icon={TrendingUp} tone="red" />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Form pencatatan */}
        <section className="surface-card h-fit p-5 sm:p-6 xl:sticky xl:top-[84px]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Catat Stok & Penjualan Harian</h2>
              <p className="mt-1 text-xs text-neutral-400">Satu catatan per produk per tanggal. Mengisi tanggal yang sama akan memperbarui data.</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <CalendarDays className="h-5 w-5" />
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="stock-product">Produk</Label>
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger id="stock-product" aria-label="Pilih produk">
                  <SelectValue placeholder="Pilih produk" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} Â· {p.unitSize} ({p.packaging})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedProduct ? (
              <div className="flex items-center gap-3 rounded-xl border border-neutral-100 bg-neutral-50/70 p-3">
                <div className="flex h-[58px] w-12 shrink-0 items-center justify-center rounded-xl" style={{ background: productBackdrop(selectedProduct) }}>
                  <ProductVisual product={selectedProduct} uid={`stock-${selectedProduct.sku}`} className="h-[52px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-brand-ink">{selectedProduct.name}</p>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    {selectedProduct.sku} Â· {selectedProduct.unitSize} Â· isi {selectedProduct.unitsPerCase}/krat
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold text-brand-ink">{formatRupiah(selectedProduct.price)}</p>
                  <p className="text-[10px] text-neutral-400">per unit</p>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="stock-date">Tanggal Pencatatan</Label>
              <Input id="stock-date" type="date" value={date} min={minDate} max={today} onChange={(e) => setDate(e.target.value)} />
              <p className="text-[11px] text-neutral-400">Tidak dapat di masa depan Â· maksimal 30 hari ke belakang.</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qty-sold">Jumlah Penjualan (unit)</Label>
                <Input
                  id="qty-sold"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder="0"
                  value={qtySold}
                  onChange={(e) => {
                    setQtySold(e.target.value);
                    setFormError(null);
                  }}
                  aria-invalid={Boolean(formError && (!Number.isInteger(parsedQty) || parsedQty < 0))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stock-end">Sisa Stok (unit)</Label>
                <Input
                  id="stock-end"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder="0"
                  value={stockEnd}
                  onChange={(e) => {
                    setStockEnd(e.target.value);
                    setFormError(null);
                  }}
                  aria-invalid={Boolean(formError && (!Number.isInteger(parsedStock) || parsedStock < 0))}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3.5 py-3 transition-colors hover:border-brand-red/30">
              <span>
                <span className="block text-[13px] font-medium text-brand-ink">Periode promosi</span>
                <span className="mt-0.5 block text-[11px] text-neutral-400">Centang bila toko sedang mengadakan promo hari ini.</span>
              </span>
              <input
                type="checkbox"
                checked={promoFlag}
                onChange={(e) => setPromoFlag(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#F40009]"
              />
            </label>

            {/* Pratinjau status ketersediaan */}
            {previewTone ? (
              <div className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-3", TONE_BOX[previewTone.tone])}>
                <span className={cn("mt-1 h-2.5 w-2.5 shrink-0 rounded-full", TONE_DOT[previewTone.tone])} />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">
                    {previewTone.label} {avgDailyRef > 0 ? `Â· perkiraan cukup Â±${Math.min(previewTone.days, 99).toFixed(1)} hari` : ""}
                  </p>
                  <p className="mt-0.5 opacity-80">
                    Berdasarkan sisa stok {formatNumber(Number.isFinite(parsedStock) ? parsedStock : 0)} unit dan rata-rata penjualan {avgDailyRef.toFixed(1)} unit/hari (7 hari terakhir).
                  </p>
                </div>
              </div>
            ) : null}

            {existingLog ? (
              <p className="flex items-start gap-1.5 rounded-lg bg-sky-50 px-3 py-2 text-[11px] leading-relaxed text-sky-800">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Data tanggal {formatDateId(date)} untuk produk ini sudah ada (terjual {existingLog.qtySold} unit, sisa stok {existingLog.stockEnd} unit). Menyimpan akan memperbarui data tersebut.
              </p>
            ) : null}

            {formError ? (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
                {formError}
              </p>
            ) : null}

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {submitting ? "Menyimpanâ€¦" : existingLog ? "Perbarui Catatan Harian" : "Simpan Catatan Harian"}
            </Button>

            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-red" />
              Catatan ini menjadi fitur lag & moving average untuk prediksi AI. Rekomendasi di halaman Buat Pesanan dihitung dari data terbaru (latensi Â±1 detik).
            </p>
          </form>
        </section>

        {/* Grafik & riwayat */}
        <div className="min-w-0 space-y-5">
          <section className="surface-card p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="section-title">Grafik Histori Penjualan</h2>
                <p className="mt-1 text-xs text-neutral-400">30 hari terakhir Â· penjualan harian dan sisa stok</p>
              </div>
              <div className="w-full sm:w-[260px]">
                <Select value={chartProduct?.id ?? ""} onValueChange={setChartProductId}>
                  <SelectTrigger aria-label="Pilih produk untuk grafik" className="h-10">
                    <SelectValue placeholder="Pilih produk" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} Â· {p.unitSize}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-neutral-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand-red" /> Penjualan (unit)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-brand-ink" /> Sisa stok (unit)
              </span>
              {chartProduct ? (
                <span className="ml-auto inline-flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{chartProduct.sku}</Badge>
                  {(() => {
                    const st = productStats.get(chartProduct.id);
                    return st ? (
                      <>
                        <Badge variant={TONE_BADGE[st.tone]}>{TONE_LABEL[st.tone]}</Badge>
                        <span className="text-neutral-400">stok terkini {formatNumber(st.stock)} unit Â· rata-rata {st.avg7.toFixed(1)}/hari</span>
                      </>
                    ) : null;
                  })()}
                </span>
              ) : null}
            </div>

            <div className="mt-3">
              <ProductHistoryChart data={chartData} />
            </div>
          </section>

          <section className="surface-card overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-5 pb-3 sm:px-6 sm:pt-6">
              <div>
                <h2 className="section-title">Riwayat Pencatatan Terbaru</h2>
                <p className="mt-1 text-xs text-neutral-400">
                  {chartProduct ? `${chartProduct.name} ${chartProduct.unitSize}` : "Pilih produk"} Â· 10 catatan terakhir
                </p>
              </div>
              <Badge variant="outline">{recentRows.length} baris</Badge>
            </div>
            {recentRows.length === 0 ? (
              <div className="px-6 pb-8 pt-2 text-center text-sm text-neutral-400">Belum ada catatan untuk produk ini. Gunakan formulir di samping untuk mulai mencatat.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5 sm:pl-6">Tanggal</TableHead>
                    <TableHead className="text-right">Penjualan</TableHead>
                    <TableHead className="text-right">Sisa Stok</TableHead>
                    <TableHead>Status Ketersediaan</TableHead>
                    <TableHead className="pr-5 sm:pr-6">Promo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentRows.map((l) => {
                    const tone = computeTone(l.stockEnd, chartAvg7);
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap pl-5 font-medium text-brand-ink sm:pl-6">{formatDateId(l.date, { withDay: true })}</TableCell>
                        <TableCell className="text-right font-semibold text-brand-ink">{formatNumber(l.qtySold)} unit</TableCell>
                        <TableCell className="text-right">{formatNumber(l.stockEnd)} unit</TableCell>
                        <TableCell>
                          <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5", TONE_BOX[tone.tone])}>
                            <span className={cn("h-1.5 w-1.5 rounded-full", TONE_DOT[tone.tone])} />
                            {tone.label}
                          </span>
                        </TableCell>
                        <TableCell className="pr-5 sm:pr-6">{l.promoFlag ? <Badge variant="warning">Promo</Badge> : <span className="text-xs text-neutral-400">-</span>}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
