"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock,
  MapPin,
  PackageCheck,
  ShoppingCart,
  Sparkles,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { WeeklySalesChart } from "@/components/charts";
import { ProductVisual, productBackdrop } from "@/components/product/product-visual";
import { ErrorState } from "@/components/shared/error-state";
import { EmptyState } from "@/components/shared/empty-state";
import { SourceBadge, StatusBadge, ConfidenceBadge } from "@/components/shared/status-badge";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonCard, SkeletonChart } from "@/components/ui/skeleton";
import { useApi } from "@/lib/hooks";
import { formatDateId, formatDateTimeId, todayWIB } from "@/lib/date";
import { formatKrat, formatNumber, formatPercentValue, formatRupiah, greetingByHour, retailerTypeLabel } from "@/lib/format";
import { WaveDivider, Bubbles } from "@/components/brand/logo";
import type { OrderDTO } from "@/types";

interface RecItem {
  productId: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  packaging: string;
  unitSize: string;
  accent: string;
  price: number;
  unitsPerCase: number;
  stock: number;
  avgDaily: number;
  daysCover: number;
  tone: "safe" | "low" | "critical";
  predictedDemand7d: number;
  recommendedQty: number;
  cases: number;
  confidence: number;
  confidenceLabel: string;
  reason: string;
  source: string;
}

interface DashboardResponse {
  retailer: { id: string; code: string; name: string; type: string; city: string; area: string };
  stats: {
    totalStock: number;
    activeOrders: number;
    riskCount: number;
    criticalRiskCount: number;
    aiRecommendedProducts: number;
    aiRecommendedUnits: number;
    weeklyTotal: number;
    weeklyChangePct: number | null;
  };
  weeklySales: Array<{ date: string; label: string; qty: number }>;
  riskProducts: Array<{
    productId: string;
    sku: string;
    name: string;
    brand: string;
    category: string;
    packaging: string;
    unitSize: string;
    accent: string;
    stock: number;
    avgDaily: number;
    daysCover: number;
    tone: "low" | "critical";
    label: string;
  }>;
  recommendations: {
    source: string;
    modelVersion: string;
    fallback: boolean;
    fallbackReason: string | null;
    latencyMs: number;
    items: RecItem[];
  };
  needToOrder: RecItem[];
  nextDelivery: {
    orderId: string;
    orderNo: string;
    status: string;
    date: string;
    requestedDate: string;
    totalItems: number;
    totalQty: number;
    total: number;
  } | null;
  activeOrders: OrderDTO[];
  asOfDate: string;
}

const HERO_PRODUCTS = [
  { uid: "hero-cc", sku: "CC-ORG-390B", name: "Coca-Cola Original", brand: "Coca-Cola", category: "cola", packaging: "botol", unitSize: "390 ml", accent: "#F40009" },
  { uid: "hero-spr", sku: "SPR-250K", name: "Sprite", brand: "Sprite", category: "sprite", packaging: "kaleng", unitSize: "250 ml", accent: "#0E9F6E" },
  { uid: "hero-fanta", sku: "FAN-ORG-390B", name: "Fanta Orange", brand: "Fanta", category: "fanta", packaging: "botol", unitSize: "390 ml", accent: "#F97316" },
];

function wibHour(): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(new Date())
  );
}

function toneBadge(tone: string) {
  if (tone === "critical") return <Badge variant="danger">Risiko kehabisan stok</Badge>;
  if (tone === "low") return <Badge variant="warning">Stok menipis</Badge>;
  return <Badge variant="success">Stok aman</Badge>;
}

function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-2 h-4 w-full max-w-96" />
      <Skeleton className="mt-6 h-64 w-full rounded-3xl" />
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <SkeletonChart className="xl:col-span-2" />
        <SkeletonChart />
      </div>
    </div>
  );
}

export default function RetailerDashboardPage() {
  const { data, error, loading, refetch } = useApi<DashboardResponse>("/api/retailer/dashboard");
  const today = todayWIB();

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  const { retailer, stats, recommendations, nextDelivery } = data;
  const firstName = retailer.name.split(" ").slice(0, 2).join(" ");
  const greeting = greetingByHour(wibHour());
  const rec = recommendations;

  const deliveryDate = nextDelivery?.date;
  const deliveryDay = deliveryDate ? deliveryDate.slice(8, 10) : null;

  return (
    <div className="space-y-6">
      {/* Sapaan */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{retailerTypeLabel(retailer.type)}</Badge>
            <span className="inline-flex items-center gap-1 text-xs text-neutral-400">
              <MapPin className="h-3 w-3" /> {retailer.area} Â· {retailer.code}
            </span>
          </div>
          <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-brand-ink sm:text-[28px]">
            {greeting}, {firstName}!
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Ringkasan toko <span className="font-medium text-neutral-700">{retailer.name}</span> Â· {formatDateId(today, { withDay: true, long: true })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/retailer/stock">
              Catat Stok Hari Ini
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/retailer/order">
              <ShoppingCart className="h-3.5 w-3.5" />
              Buat Pesanan
            </Link>
          </Button>
        </div>
      </div>

      {/* Banner utama */}
      <section className="bg-brand-radial relative overflow-hidden rounded-3xl px-6 pb-24 pt-7 text-white shadow-lift sm:px-9 sm:pb-20 sm:pt-9">
        <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/10 bg-white/[0.07]" aria-hidden="true" />
        <div className="pointer-events-none absolute right-40 top-10 h-24 w-24 rounded-full border border-white/10 bg-white/[0.05]" aria-hidden="true" />
        <Bubbles count={12} />
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              {rec.fallback ? "Mode Estimasi Sederhana aktif" : `Rekomendasi AI siap Â· ${rec.modelVersion}`}
            </span>
            <h2 className="mt-4 font-heading text-[30px] font-bold leading-[1.1] tracking-tight sm:text-[38px]">
              Stok Terjaga,
              <br className="hidden sm:block" /> Bisnis Lebih Segar.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/80">
              Prediksi permintaan 7 hari ke depan sudah dihitung dari histori penjualan dan stok toko Anda. Tinjau rekomendasinya, lalu ajukan pesanan dalam hitungan menit.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button variant="white" size="lg" asChild className="group">
                <Link href="/retailer/order">
                  Buat Pesanan Sekarang
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/80">
                <span>
                  <strong className="font-heading text-base font-bold text-white">{stats.aiRecommendedProducts}</strong> produk disarankan
                </span>
                <span>
                  <strong className="font-heading text-base font-bold text-white">{formatNumber(stats.aiRecommendedUnits)}</strong> unit direkomendasikan
                </span>
              </div>
            </div>
          </div>
          <div className="relative hidden h-[210px] w-[330px] shrink-0 items-end justify-center gap-0 md:flex">
            <div className="pointer-events-none absolute bottom-2 left-1/2 h-32 w-72 -translate-x-1/2 rounded-[100%] bg-white/15 blur-2xl" aria-hidden="true" />
            {HERO_PRODUCTS.map((p, i) => (
              <div
                key={p.uid}
                className={
                  i === 0
                    ? "relative z-10 h-[196px] -rotate-6 drop-shadow-[0_18px_24px_rgba(0,0,0,0.28)]"
                    : i === 1
                      ? "relative z-20 -ml-3 h-[168px] rotate-3 drop-shadow-[0_18px_24px_rgba(0,0,0,0.28)]"
                      : "relative z-10 -ml-3 h-[184px] -rotate-3 drop-shadow-[0_18px_24px_rgba(0,0,0,0.28)]"
                }
              >
                <ProductVisual product={p} uid={p.uid} className="h-full" />
              </div>
            ))}
          </div>
        </div>
        <WaveDivider className="h-14 sm:h-16" />
      </section>

      {/* Kartu statistik */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Stok Produk"
          value={
            <>
              {formatNumber(stats.totalStock)} <span className="font-sans text-sm font-medium text-neutral-400">unit</span>
            </>
          }
          hint={`Tersebar di ${data.weeklySales.length ? "seluruh produk aktif" : "produk"} Â· per ${formatDateId(data.asOfDate)}`}
          icon={Boxes}
          tone="sky"
        />
        <StatCard
          label="Pesanan Aktif"
          value={formatNumber(stats.activeOrders)}
          hint="Diajukan, disetujui, dijadwal ulang, atau dikirim"
          icon={ClipboardList}
          tone="violet"
          badge={stats.activeOrders > 0 ? <Badge variant="violet">Sedang diproses</Badge> : <Badge variant="secondary">Kosong</Badge>}
        />
        <StatCard
          label="Risiko Kehabisan Stok"
          value={formatNumber(stats.riskCount)}
          hint={
            stats.riskCount > 0
              ? `${stats.criticalRiskCount} produk kritis Â· ${stats.riskCount - stats.criticalRiskCount} menipis`
              : "Tidak ada produk yang kritis saat ini"
          }
          icon={stats.riskCount > 0 ? TriangleAlert : PackageCheck}
          tone={stats.riskCount > 0 ? "amber" : "emerald"}
          badge={
            stats.riskCount > 0 ? (
              <Badge variant="warning">{stats.criticalRiskCount > 0 ? "Perlu perhatian" : "Pantau"}</Badge>
            ) : (
              <Badge variant="success">Aman</Badge>
            )
          }
        />
        <StatCard
          label="Rekomendasi AI"
          value={
            <>
              {formatNumber(stats.aiRecommendedProducts)} <span className="font-sans text-sm font-medium text-neutral-400">produk</span>
            </>
          }
          hint={`${formatNumber(stats.aiRecommendedUnits)} unit disarankan untuk 7 hari ke depan`}
          icon={Sparkles}
          tone="red"
          badge={<SourceBadge source={rec.source} />}
        />
      </section>

      {/* Grafik penjualan + jadwal pengiriman */}
      <section className="grid gap-5 xl:grid-cols-3">
        <div className="surface-card p-5 sm:p-6 xl:col-span-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="section-title">Grafik Penjualan Mingguan</h2>
              <p className="mt-1 text-xs text-neutral-400">Total unit terjual seluruh produk, 7 hari terakhir</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="font-heading text-xl font-bold leading-none text-brand-ink">{formatNumber(stats.weeklyTotal)}</p>
                <p className="mt-1 text-[11px] text-neutral-400">unit minggu ini</p>
              </div>
              {stats.weeklyChangePct !== null ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    stats.weeklyChangePct >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {stats.weeklyChangePct >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                  {stats.weeklyChangePct >= 0 ? "+" : ""}
                  {formatPercentValue(stats.weeklyChangePct, 1)}
                </span>
              ) : null}
            </div>
          </div>
          <div className="mt-4">
            <WeeklySalesChart data={data.weeklySales} />
          </div>
        </div>

        <div className="surface-card flex flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Jadwal Pengiriman Berikutnya</h2>
              <p className="mt-1 text-xs text-neutral-400">Pesanan terdekat yang dijadwalkan datang</p>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <CalendarDays className="h-5 w-5" />
            </span>
          </div>
          {nextDelivery ? (
            <div className="mt-5 flex flex-1 flex-col">
              <div className="flex items-center gap-4 rounded-2xl border border-brand-red/10 bg-brand-cream p-3.5">
                <div className="flex h-[64px] w-[60px] shrink-0 flex-col items-center justify-center rounded-xl bg-white shadow-sm">
                  <span className="font-heading text-[24px] font-bold leading-none text-brand-red">{deliveryDay}</span>
                  <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                    {formatDateId(nextDelivery.date, { long: true }).split(" ")[1]?.slice(0, 3)}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-heading text-sm font-semibold text-brand-ink">{nextDelivery.orderNo}</p>
                    <StatusBadge status={nextDelivery.status} />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                    {formatDateId(nextDelivery.date, { withDay: true })}
                    <br />
                    {nextDelivery.totalItems} produk Â· {formatNumber(nextDelivery.totalQty)} unit Â· {formatRupiah(nextDelivery.total)}
                  </p>
                </div>
              </div>
              {nextDelivery.date !== nextDelivery.requestedDate && nextDelivery.status === "Dijadwal Ulang" ? (
                <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-700">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Dijadwalkan ulang dari permintaan awal {formatDateId(nextDelivery.requestedDate)}.
                </p>
              ) : null}
              <div className="mt-auto flex items-center justify-between pt-4">
                <Link href={`/retailer/orders?order=${nextDelivery.orderId}`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-red hover:underline">
                  Lihat detail pesanan <ChevronRight className="h-3.5 w-3.5" />
                </Link>
                <Link href="/retailer/orders" className="text-xs text-neutral-400 transition-colors hover:text-brand-red">
                  Semua pesanan
                </Link>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="Belum ada jadwal pengiriman"
              description="Ajukan pesanan dan pilih tanggal kirim. Jadwal yang disetujui admin akan tampil di sini."
              action={
                <Button size="sm" asChild>
                  <Link href="/retailer/order">
                    <ShoppingCart className="h-3.5 w-3.5" /> Buat Pesanan
                  </Link>
                </Button>
              }
              className="flex-1 py-6"
            />
          )}
        </div>
      </section>

      {/* Rekomendasi AI + produk perlu dipesan */}
      <section className="grid gap-5 xl:grid-cols-5">
        <div className="surface-card p-5 sm:p-6 xl:col-span-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="section-title">Rekomendasi AI untuk Anda</h2>
                <SourceBadge source={rec.source} />
              </div>
              <p className="mt-1 text-xs text-neutral-400">
                Prediksi kebutuhan 7 hari + stok pengaman 15% âˆ’ stok saat ini Â· {rec.modelVersion} Â· {rec.latencyMs} ms
              </p>
            </div>
            <Button variant="ghost" size="sm" asChild className="self-start text-brand-red hover:bg-brand-red/5 hover:text-brand-deep">
              <Link href="/retailer/order">
                Buka Katalog <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>

          {rec.fallback ? (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Layanan AI sedang tidak dapat dihubungi{rec.fallbackReason ? ` (${rec.fallbackReason})` : ""}. Rekomendasi di bawah memakai baseline Moving Average 4 minggu dan diberi label <strong>Estimasi Sederhana</strong>.
              </span>
            </div>
          ) : null}

          {rec.items.length > 0 ? (
            <ul className="mt-4 divide-y divide-neutral-100">
              {rec.items.map((item) => (
                <li key={item.productId} className="flex flex-col gap-3 py-4 first:pt-2 last:pb-0 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div className="flex h-[70px] w-[58px] shrink-0 items-center justify-center rounded-2xl" style={{ background: productBackdrop(item) }}>
                      <ProductVisual product={item} uid={`rec-${item.sku}`} className="h-[62px]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-heading text-sm font-semibold text-brand-ink">{item.name}</p>
                        <span className="text-[11px] text-neutral-400">
                          {item.unitSize} Â· {item.packaging}
                        </span>
                        <ConfidenceBadge label={item.confidenceLabel} source={item.source} />
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-neutral-500">{item.reason}</p>
                      <p className="mt-1.5 text-[11px] text-neutral-400">
                        Prediksi 7 hari <strong className="text-neutral-600">{formatNumber(item.predictedDemand7d, 1)} unit</strong> Â· stok {formatNumber(item.stock)} unit (Â±{item.daysCover} hari)
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 pl-[72px] sm:flex-col sm:items-end sm:gap-1.5 sm:pl-0">
                    <div className="text-left sm:text-right">
                      <p className="font-heading text-lg font-bold leading-none text-brand-red">{formatNumber(item.recommendedQty)} unit</p>
                      <p className="mt-1 text-[11px] text-neutral-400">{item.cases > 0 ? formatKrat(item.recommendedQty, item.unitsPerCase) : "tidak perlu order"}</p>
                    </div>
                    <Button size="sm" variant="outline" asChild className="border-brand-red/20 text-brand-red hover:bg-brand-red/5">
                      <Link href={`/retailer/order?product=${item.productId}`}>
                        Pesan <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="Belum ada rekomendasi pemesanan"
              description="Belum ada produk yang perlu dipesan saat ini — stok diperkirakan masih cukup, atau data penjualan belum tercatat. Catat penjualan & stok harian agar rekomendasi AI makin akurat."
              action={
                <Button size="sm" variant="outline" asChild>
                  <Link href="/retailer/order">Tetap buka katalog</Link>
                </Button>
              }
              className="py-8"
            />
          )}
        </div>

        <div className="surface-card p-5 sm:p-6 xl:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Produk yang Perlu Segera Dipesan</h2>
              <p className="mt-1 text-xs text-neutral-400">Diurutkan dari stok paling kritis</p>
            </div>
            <Badge variant={stats.riskCount > 0 ? "warning" : "success"}>{stats.riskCount > 0 ? `${stats.riskCount} perlu perhatian` : "Semua aman"}</Badge>
          </div>

          {data.needToOrder.length > 0 ? (
            <ul className="mt-4 space-y-2.5">
              {data.needToOrder.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 rounded-xl border border-neutral-100 bg-neutral-50/60 p-2.5 transition-colors hover:border-brand-red/15 hover:bg-white">
                  <div className="flex h-[52px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">
                    <ProductVisual product={item} uid={`need-${item.sku}`} className="h-[46px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-brand-ink">{item.name}</p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {item.unitSize} Â· stok {formatNumber(item.stock)} Â· Â±{item.daysCover} hari
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {toneBadge(item.tone)}
                      {item.recommendedQty > 0 ? (
                        <span className="text-[11px] font-semibold text-brand-red">+{formatNumber(item.recommendedQty)} unit</span>
                      ) : (
                        <span className="text-[11px] text-neutral-400">pantau stok</span>
                      )}
                    </div>
                  </div>
                  <Button size="iconSm" variant="outline" asChild className="shrink-0 border-brand-red/20 text-brand-red hover:bg-brand-red hover:text-white" aria-label={`Pesan ${item.name}`}>
                    <Link href={`/retailer/order?product=${item.productId}`}>
                      <ShoppingCart className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={PackageCheck} title="Semua stok dalam kondisi aman" description="Tidak ada produk yang berada di bawah ambang batas stok saat ini." className="py-8" />
          )}
        </div>
      </section>

      {/* Pesanan aktif */}
      {data.activeOrders.length > 0 ? (
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 p-5 pb-3 sm:px-6 sm:pt-6">
            <div>
              <h2 className="section-title">Pesanan Aktif Terbaru</h2>
              <p className="mt-1 text-xs text-neutral-400">Pantau status pesanan yang sedang diproses admin distributor</p>
            </div>
            <Button variant="ghost" size="sm" asChild className="shrink-0 text-brand-red hover:bg-brand-red/5">
              <Link href="/retailer/orders">
                Riwayat Lengkap <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
            {data.activeOrders.slice(0, 4).map((o) => (
              <li key={o.id} className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-neutral-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <p className="font-heading text-sm font-semibold text-brand-ink">{o.orderNo}</p>
                  <StatusBadge status={o.status} />
                  <span className="text-xs text-neutral-400">Diajukan {formatDateTimeId(o.submittedAt ?? o.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="text-right">
                    <p className="text-[13px] font-semibold text-brand-ink">{formatRupiah(o.total)}</p>
                    <p className="text-[11px] text-neutral-400">
                      {o.items.length} produk Â· {formatNumber(o.totalQty)} unit Â· minta kirim {formatDateId(o.approvedDate ?? o.requestedDate)}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/retailer/orders?order=${o.id}`}>Detail</Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}


