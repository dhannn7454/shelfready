"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  MapPin,
  MessageSquareText,
  PackageCheck,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { ProductVisual } from "@/components/product/product-visual";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDateId, formatDateTimeId, todayWIB } from "@/lib/date";
import { formatNumber, formatRupiah, retailerTypeLabel } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { notifyNotificationsChanged } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { OrderDTO } from "@/types";

interface ShipResponse {
  orders: OrderDTO[];
  total: number;
  counts: Record<string, number>;
}

function ShippingSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-2 h-4 w-full max-w-96" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
      <div className="mt-5 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export default function AdminShippingPage() {
  const { data, error, loading, refetch, setData } = useApi<ShipResponse>("/api/admin/orders?status=Disetujui,Dikirim&limit=300");
  const [tab, setTab] = useState<"ready" | "shipping">("ready");
  const [shipOrder, setShipOrder] = useState<OrderDTO | null>(null);
  const [note, setNote] = useState("");
  const today = todayWIB();

  const orders = useMemo(() => data?.orders ?? [], [data]);
  const ready = useMemo(() => orders.filter((o) => o.status === "Disetujui").sort((a, b) => (a.approvedDate ?? a.requestedDate).localeCompare(b.approvedDate ?? b.requestedDate)), [orders]);
  const shipping = useMemo(() => orders.filter((o) => o.status === "Dikirim").sort((a, b) => (b.shippedAt ?? b.updatedAt).localeCompare(a.shippedAt ?? a.updatedAt)), [orders]);
  const list = tab === "ready" ? ready : shipping;
  const counts = data?.counts ?? {};

  async function confirmShip() {
    if (!shipOrder) return;
    const res = await apiRequest<{ order: OrderDTO; notificationSent: boolean }>(`/api/admin/orders/${shipOrder.id}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "ship", note: note.trim() || undefined }),
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            orders: prev.orders.map((o) => (o.id === res.order.id ? res.order : o)),
            counts: { ...prev.counts, Disetujui: Math.max(0, (prev.counts["Disetujui"] ?? 1) - 1), Dikirim: (prev.counts["Dikirim"] ?? 0) + 1 },
          }
        : prev
    );
    notifyNotificationsChanged();
    toast.success(`Pesanan ${res.order.orderNo} ditandai dalam pengiriman.${res.notificationSent ? " Retailer telah menerima notifikasi." : ""}`);
    if (!res.notificationSent) toast.info("Retailer ini belum memiliki akun aktif, notifikasi in-app tidak terkirim.");
    setShipOrder(null);
    setNote("");
    await refetch();
  }

  if (loading && !data) return <ShippingSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;

  return (
    <div>
      <PageHeader
        title="Pengiriman"
        description="Tandai pesanan yang sudah disetujui sebagai dikirim dan tambahkan catatan pengiriman. Retailer akan mengonfirmasi penerimaan barang dari akunnya."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/orders">
              <ClipboardCheck className="h-4 w-4" /> Buka Antrean Pesanan
            </Link>
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Siap Dikirim" value={formatNumber(counts["Disetujui"] ?? ready.length)} hint="Sudah disetujui, menunggu keberangkatan" icon={ClipboardCheck} tone="amber" badge={<Badge variant="warning">Perlu tindakan</Badge>} />
        <StatCard label="Dalam Pengiriman" value={formatNumber(counts["Dikirim"] ?? shipping.length)} hint="Sedang dalam perjalanan ke retailer" icon={Truck} tone="violet" badge={<Badge variant="violet">Di jalan</Badge>} />
        <StatCard label="Total Diterima" value={formatNumber(counts["Diterima"] ?? 0)} hint="Pesanan yang sudah dikonfirmasi retailer" icon={PackageCheck} tone="emerald" badge={<Badge variant="success">Selesai</Badge>} />
      </section>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-xl bg-neutral-100 p-1">
          <button
            type="button"
            onClick={() => setTab("ready")}
            className={cn("inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all", tab === "ready" ? "bg-white text-brand-ink shadow-sm" : "text-neutral-500 hover:text-neutral-700")}
          >
            Siap Dikirim <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none", tab === "ready" ? "bg-amber-100 text-amber-700" : "bg-white text-neutral-500")}>{ready.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("shipping")}
            className={cn("inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all", tab === "shipping" ? "bg-white text-brand-ink shadow-sm" : "text-neutral-500 hover:text-neutral-700")}
          >
            Dalam Pengiriman <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none", tab === "shipping" ? "bg-indigo-100 text-indigo-700" : "bg-white text-neutral-500")}>{shipping.length}</span>
          </button>
        </div>
        <p className="text-[11px] text-neutral-400">Hari ini {formatDateId(today, { withDay: true, long: true })} Â· urutan berdasarkan tanggal kirim terdekat</p>
      </div>

      {list.length === 0 ? (
        <div className="surface-card mt-4">
          <EmptyState
            icon={tab === "ready" ? ClipboardCheck : Truck}
            title={tab === "ready" ? "Tidak ada pesanan yang siap dikirim" : "Tidak ada pengiriman yang sedang berjalan"}
            description={
              tab === "ready"
                ? "Setujui pesanan di Antrean Pesanan terlebih dahulu. Pesanan yang disetujui akan muncul di sini untuk ditandai dikirim."
                : "Tandai pesanan sebagai dikirim dari tab Siap Dikirim. Status pengiriman akan tampil di sini sampai retailer mengonfirmasi penerimaan."
            }
            action={
              tab === "ready" ? (
                <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/orders">Ke Antrean Pesanan</Link>
                </Button>
              ) : ready.length > 0 ? (
                <Button size="sm" variant="outline" onClick={() => setTab("ready")}>
                  Lihat Siap Dikirim ({ready.length})
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {list.map((o) => {
            const deliveryDate = o.approvedDate ?? o.requestedDate;
            const overdue = deliveryDate < today;
            return (
              <li key={o.id} className="rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card transition-all duration-300 hover:shadow-lift sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-heading text-[15px] font-bold text-brand-ink">{o.orderNo}</h2>
                      <StatusBadge status={o.status} />
                      {tab === "ready" && overdue ? <Badge variant="danger">Melewati jadwal</Badge> : null}
                      {tab === "ready" && !overdue && deliveryDate === today ? <Badge variant="warning">Jadwal hari ini</Badge> : null}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                      <span className="font-semibold text-neutral-700">{o.retailerName}</span>
                      <span className="inline-flex items-center gap-1 text-neutral-400">
                        <MapPin className="h-3 w-3" /> {o.retailerArea} Â· {retailerTypeLabel(o.retailerType)}
                      </span>
                      <span className="text-neutral-400">Dipesan {formatDateTimeId(o.createdAt)}</span>
                    </div>

                    <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-3">
                      <div className="rounded-xl bg-neutral-50 px-3 py-2">
                        <p className="text-[10px] uppercase tracking-wide text-neutral-400">Diminta retailer</p>
                        <p className="mt-0.5 font-semibold text-brand-ink">{formatDateId(o.requestedDate)}</p>
                      </div>
                      <div className="rounded-xl bg-neutral-50 px-3 py-2">
                        <p className="text-[10px] uppercase tracking-wide text-neutral-400">Jadwal disetujui</p>
                        <p className={cn("mt-0.5 flex items-center gap-1.5 font-semibold", overdue && tab === "ready" ? "text-rose-600" : "text-brand-ink")}>
                          <CalendarDays className="h-3.5 w-3.5" /> {formatDateId(deliveryDate)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-neutral-50 px-3 py-2">
                        <p className="text-[10px] uppercase tracking-wide text-neutral-400">{o.shippedAt ? "Dikirim pada" : "Disetujui pada"}</p>
                        <p className="mt-0.5 font-semibold text-brand-ink">{formatDateTimeId(o.shippedAt ?? o.approvedAt)}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="flex -space-x-1.5">
                        {o.items.slice(0, 6).map((it) => (
                          <span key={it.id} className="flex h-9 w-8 items-center justify-center rounded-lg border border-white bg-neutral-50 shadow-sm" title={`${it.productName} ${it.unitSize}`}>
                            <ProductVisual product={{ name: it.productName, brand: it.brand, category: it.category, packaging: it.packaging, unitSize: it.unitSize, accent: it.accent }} uid={`ship-${o.id}-${it.id}`} className="h-8" />
                          </span>
                        ))}
                      </div>
                      <p className="min-w-0 flex-1 truncate text-xs text-neutral-500">
                        {o.items.map((it) => `${it.productName} ${it.unitSize} (${it.qtyOrdered})`).join(" Â· ")}
                      </p>
                    </div>

                    {o.adminNote ? (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-sky-800">
                        <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          <strong className="font-semibold">Catatan pengiriman:</strong> {o.adminNote}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-neutral-100 pt-3 lg:flex-col lg:items-end lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                    <div className="text-left lg:text-right">
                      <p className="font-heading text-xl font-bold leading-none text-brand-ink">{formatRupiah(o.total)}</p>
                      <p className="mt-1 text-[11px] text-neutral-400">{o.items.length} produk Â· {formatNumber(o.totalQty)} unit</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" asChild>
                        <Link href={`/admin/orders?order=${o.id}`}>
                          <Eye className="h-3.5 w-3.5" /> Detail
                        </Link>
                      </Button>
                      {tab === "ready" ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setShipOrder(o);
                            setNote("");
                          }}
                        >
                          <Truck className="h-3.5 w-3.5" /> Kirim Pesanan
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
                          <Truck className="h-3.5 w-3.5" /> Menunggu konfirmasi retailer
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(shipOrder)}
        onOpenChange={(open) => !open && setShipOrder(null)}
        title={shipOrder ? `Kirim pesanan ${shipOrder.orderNo}?` : "Kirim pesanan?"}
        description={
          shipOrder ? (
            <>
              Status berubah menjadi <strong>Dikirim</strong> dan {shipOrder.retailerName} menerima notifikasi. Estimasi tiba{" "}
              <strong>{formatDateId(shipOrder.approvedDate ?? shipOrder.requestedDate, { long: true })}</strong>. Konfirmasi penerimaan dilakukan retailer.
            </>
          ) : undefined
        }
        confirmLabel="Ya, Tandai Dikirim"
        variant="default"
        onConfirm={confirmShip}
      >
        <div className="space-y-1.5">
          <Label htmlFor="ship-note-page">Catatan pengiriman (opsional)</Label>
          <Textarea id="ship-note-page" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Barang sudah dimuat ke kendaraan pengiriman pagi ini." maxLength={600} />
          <p className="text-[11px] text-neutral-400">Catatan tersimpan di pesanan dan terlihat oleh retailer pada Riwayat Pesanan.</p>
        </div>
      </ConfirmDialog>

      <p className="mt-6 flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Pesanan berstatus Dikirim tidak dapat ditandai Diterima oleh admin â€” retailer mengonfirmasi penerimaan dari akunnya agar status selesai mencerminkan barang benar-benar tiba.
      </p>
    </div>
  );
}
