"use client";

import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Package,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { AdminVolumeChart, StatusDonutChart } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonCard, SkeletonChart } from "@/components/ui/skeleton";
import { formatDateId, formatDateTimeId } from "@/lib/date";
import { formatNumber, formatRupiah, retailerTypeLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { relativeTimeId } from "@/lib/format";
import type { OrderDTO } from "@/types";

interface AdminDashboardResponse {
  stats: {
    totalOrders: number;
    pending: number;
    newQueue: number;
    rescheduled: number;
    approved: number;
    shipping: number;
    completed: number;
    rejected: number;
    cancelled: number;
    draft: number;
    activeRetailers: number;
    activeProducts: number;
    needsAction: number;
  };
  weeklyVolume: Array<{ weekStart: string; label: string; orders: number; units: number; value: number }>;
  statusDistribution: Array<{ status: string; count: number }>;
  queuePreview: OrderDTO[];
  today: string;
}

function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-2 h-4 w-full max-w-96" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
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

export default function AdminDashboardPage() {
  const { data, error, loading, refetch } = useApi<AdminDashboardResponse>("/api/admin/dashboard");

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  const s = data.stats;

  return (
    <div>
      <PageHeader
        title="Dashboard Admin Distributor"
        description="Pantau antrean pesanan, proses persetujuan, dan pengiriman ke seluruh retailer mitra."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/admin/products">
                <Package className="h-4 w-4" /> Kelola Produk
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/orders">
                <ClipboardList className="h-4 w-4" /> Antrean Pesanan
                {s.pending > 0 ? <span className="ml-1 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold leading-none">{s.pending}</span> : null}
              </Link>
            </Button>
          </>
        }
      />

      {/* Statistik utama */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Total Pesanan" value={formatNumber(s.totalOrders)} hint="Seluruh pesanan sepanjang waktu" icon={ClipboardList} tone="neutral" />
        <StatCard
          label="Menunggu Persetujuan"
          value={formatNumber(s.pending)}
          hint={`${s.newQueue} diajukan Â· ${s.rescheduled} dijadwal ulang`}
          icon={Clock}
          tone="amber"
          badge={s.pending > 0 ? <Badge variant="warning">Perlu ditinjau</Badge> : <Badge variant="success">Bersih</Badge>}
        />
        <StatCard label="Disetujui" value={formatNumber(s.approved)} hint="Siap disiapkan untuk pengiriman" icon={ClipboardCheck} tone="sky" />
        <StatCard label="Dalam Pengiriman" value={formatNumber(s.shipping)} hint="Sedang dalam perjalanan ke retailer" icon={Truck} tone="violet" />
        <StatCard label="Pesanan Selesai" value={formatNumber(s.completed)} hint="Sudah dikonfirmasi diterima retailer" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Retailer Aktif" value={formatNumber(s.activeRetailers)} hint={`${s.activeProducts} produk aktif di katalog`} icon={Store} tone="red" />
      </section>

      {/* Grafik */}
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="surface-card p-5 sm:p-6 xl:col-span-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="section-title">Volume Pesanan per Minggu</h2>
              <p className="mt-1 text-xs text-neutral-400">8 minggu terakhir Â· jumlah pesanan (batang) dan total unit (garis)</p>
            </div>
            <Badge variant="secondary">
              {formatNumber(data.weeklyVolume.reduce((acc, w) => acc + w.orders, 0))} pesanan Â· {formatNumber(data.weeklyVolume.reduce((acc, w) => acc + w.units, 0))} unit
            </Badge>
          </div>
          <div className="mt-4">
            <AdminVolumeChart data={data.weeklyVolume.map((w) => ({ label: w.label, orders: w.orders, units: w.units }))} />
          </div>
        </div>

        <div className="surface-card p-5 sm:p-6">
          <div>
            <h2 className="section-title">Distribusi Status Pesanan</h2>
            <p className="mt-1 text-xs text-neutral-400">Seluruh pesanan yang tercatat di sistem</p>
          </div>
          <div className="mt-5">
            <StatusDonutChart data={data.statusDistribution} />
          </div>
        </div>
      </section>

      {/* Antrean terbaru + status lain */}
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="surface-card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between gap-3 p-5 pb-3 sm:px-6 sm:pt-6">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="section-title">Antrean Persetujuan Terbaru</h2>
                {s.pending > 0 ? <Badge variant="warning">{s.pending} menunggu</Badge> : null}
              </div>
              <p className="mt-1 text-xs text-neutral-400">Pesanan yang paling lama menunggu ditampilkan lebih dulu</p>
            </div>
            <Button variant="ghost" size="sm" asChild className="shrink-0 text-brand-red hover:bg-brand-red/5">
              <Link href="/admin/orders">
                Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          {data.queuePreview.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Tidak ada pesanan yang menunggu" description="Semua pesanan sudah ditinjau. Antrean baru akan muncul di sini saat retailer mengajukan pesanan." />
          ) : (
            <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
              {data.queuePreview.map((o) => (
                <li key={o.id} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-neutral-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-sm font-semibold text-brand-ink">{o.orderNo}</p>
                      <StatusBadge status={o.status} />
                      <span className="text-[11px] text-neutral-400">{relativeTimeId(o.submittedAt ?? o.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      <span className="font-medium text-neutral-700">{o.retailerName}</span> Â· {retailerTypeLabel(o.retailerType)} Â· {o.retailerArea}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {o.items.length} produk Â· {formatNumber(o.totalQty)} unit Â· minta kirim {formatDateId(o.approvedDate ?? o.requestedDate)} Â· diajukan {formatDateTimeId(o.submittedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                    <p className="font-heading text-sm font-bold text-brand-ink">{formatRupiah(o.total)}</p>
                    <Button size="sm" asChild>
                      <Link href={`/admin/orders?order=${o.id}`}>Tinjau</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-5">
          <div className="surface-card p-5 sm:p-6">
            <h2 className="section-title">Status Lainnya</h2>
            <p className="mt-1 text-xs text-neutral-400">Ringkasan pesanan di luar antrean utama</p>
            <dl className="mt-4 space-y-3">
              {[
                { label: "Draft (belum diajukan)", value: s.draft, tone: "bg-neutral-400", href: "/admin/orders?tab=Draft" },
                { label: "Ditolak", value: s.rejected, tone: "bg-rose-500", href: "/admin/orders?tab=Ditolak" },
                { label: "Dibatalkan retailer", value: s.cancelled, tone: "bg-stone-400", href: "/admin/orders?tab=Dibatalkan" },
                { label: "Disetujui (siap kirim)", value: s.approved, tone: "bg-emerald-500", href: "/admin/shipping" },
              ].map((row) => (
                <li key={row.label} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[13px] text-neutral-600">
                    <span className={`h-2 w-2 rounded-full ${row.tone}`} /> {row.label}
                  </span>
                  <Link href={row.href} className="font-heading text-sm font-bold text-brand-ink transition-colors hover:text-brand-red">
                    {formatNumber(row.value)}
                  </Link>
                </li>
              ))}
            </dl>
          </div>

          <div className="bg-brand-radial relative overflow-hidden rounded-2xl p-5 text-white shadow-lift sm:p-6">
            <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-10 -right-8 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
            <div className="relative">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                <XCircle className="h-5 w-5" />
              </span>
              <h3 className="mt-3 font-heading text-base font-semibold">Pesanan perlu tindakan</h3>
              <p className="mt-1 text-xs leading-relaxed text-white/80">
                {s.needsAction > 0
                  ? `${s.pending} pesanan menunggu persetujuan dan ${s.approved} pesanan siap dikirim. Selesaikan dari antrean agar retailer segera mendapat kabar.`
                  : "Tidak ada pesanan yang menunggu tindakan Anda saat ini."}
              </p>
              <Button variant="white" size="sm" asChild className="mt-4">
                <Link href={s.pending > 0 ? "/admin/orders" : "/admin/shipping"}>
                  {s.pending > 0 ? "Buka Antrean" : "Buka Pengiriman"} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
