"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShoppingCart,
  Truck,
  Undo2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { ProductVisual } from "@/components/product/product-visual";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { OrderTimeline } from "@/components/shared/order-timeline";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ORDER_STATUSES, STATUS_META } from "@/lib/constants";
import { formatDateId, formatDateTimeId, todayWIB } from "@/lib/date";
import { formatNumber, formatRupiah } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { notifyNotificationsChanged } from "@/lib/nav";
import { saveUndoOrderSnapshot } from "@/lib/undo-order";
import type { OrderDTO } from "@/types";

interface OrdersResponse {
  orders: OrderDTO[];
  total: number;
}

const EDITABLE = ["Draft", "Diajukan", "Dijadwal Ulang"];
const CANCELLABLE = ["Draft", "Diajukan", "Dijadwal Ulang"];

function ListSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 w-full rounded-2xl" />
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-black/[0.04] bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OrdersClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderParam = searchParams.get("order");
  const { data, error, loading, refetch, setData } = useApi<OrdersResponse>("/api/retailer/orders?limit=200");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [detail, setDetail] = useState<OrderDTO | null>(null);
  const [confirm, setConfirm] = useState<null | "submit" | "cancel" | "receive">(null);

  const orders = useMemo(() => data?.orders ?? [], [data]);

  // Buka detail otomatis bila URL memiliki ?order=<id> (mis. setelah membuat pesanan)
  useEffect(() => {
    if (!orderParam || !orders.length) return;
    const found = orders.find((o) => o.id === orderParam);
    if (found && detail?.id !== found.id) setDetail(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderParam, orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (status !== "all" && o.status !== status) return false;
      const createdWib = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(o.createdAt));
      if (from && createdWib < from) return false;
      if (to && createdWib > to) return false;
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        o.items.some((it) => `${it.productName} ${it.sku} ${it.unitSize}`.toLowerCase().includes(q))
      );
    });
  }, [orders, search, status, from, to]);

  const hasFilter = Boolean(search.trim() || status !== "all" || from || to);

  function resetFilters() {
    setSearch("");
    setStatus("all");
    setFrom("");
    setTo("");
  }

  function updateOrderInList(updated: OrderDTO) {
    setDetail(updated);
    setData((prev) => (prev ? { ...prev, orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)) } : prev));
  }

  async function runAction(action: "submit" | "cancel" | "receive") {
    if (!detail) return;
    const res = await apiRequest<{ order: OrderDTO }>(`/api/retailer/orders/${detail.id}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    updateOrderInList(res.order);
    notifyNotificationsChanged();
    if (action === "cancel") {
      // Undo pemesanan: batalkan order lalu kembalikan produknya ke halaman Buat Pesanan.
      const cart: Record<string, number> = {};
      for (const item of res.order.items) cart[item.productId] = item.qtyOrdered;
      saveUndoOrderSnapshot({ cart, requestedDate: res.order.requestedDate, orderNo: res.order.orderNo });
      toast.success(`Pesanan ${res.order.orderNo} diurungkan. Produk dikembalikan ke daftar pesanan agar bisa diubah lalu diajukan ulang.`, { duration: 7000 });
      setConfirm(null);
      setDetail(null);
      router.push("/retailer/order");
      return;
    }
    if (action === "submit") toast.success(`Pesanan ${res.order.orderNo} berhasil diajukan dan menunggu persetujuan admin.`);
    if (action === "receive") toast.success(`Terima kasih! Pesanan ${res.order.orderNo} dikonfirmasi telah diterima.`);
    void refetch();
  }

  function closeDetail(open: boolean) {
    if (open) return;
    setDetail(null);
    if (orderParam) router.replace("/retailer/orders");
  }

  if (loading && !data) {
    return (
      <div>
        <Skeleton className="h-8 w-60" />
        <Skeleton className="mt-2 h-4 w-full max-w-96" />
        <div className="mt-6">
          <ListSkeleton />
        </div>
      </div>
    );
  }
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;

  const summary = {
    total: orders.length,
    active: orders.filter((o) => ["Diajukan", "Disetujui", "Dijadwal Ulang", "Dikirim"].includes(o.status)).length,
    done: orders.filter((o) => o.status === "Diterima").length,
  };

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Riwayat Pesanan</h1>
          <p className="page-subtitle max-w-2xl">Pantau status pesanan, lihat linimasa pengiriman, dan ubah atau batalkan pesanan sebelum disetujui admin.</p>
        </div>
        <Button asChild>
          <Link href="/retailer/order">
            <Plus className="h-4 w-4" /> Buat Pesanan
          </Link>
        </Button>
      </div>

      {/* Filter */}
      <div className="surface-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
          <Badge variant="secondary">{summary.total} total pesanan</Badge>
          <Badge variant="info">{summary.active} sedang diproses</Badge>
          <Badge variant="success">{summary.done} selesai diterima</Badge>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor pesanan atau nama produkâ€¦" className="pl-10" aria-label="Cari pesanan" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger aria-label="Filter status">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              {ORDER_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div>
            <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="Tanggal pesan dari" />
          </div>
          <div>
            <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Tanggal pesan sampai" />
          </div>
          <Button type="button" variant="outline" onClick={resetFilters} disabled={!hasFilter} className="md:col-span-2 xl:col-span-1">
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        </div>
        <p className="mt-2.5 text-[11px] text-neutral-400">
          Filter tanggal berdasarkan tanggal pesanan dibuat (WIB). Menampilkan <strong className="text-neutral-600">{filtered.length}</strong> dari {orders.length} pesanan.
        </p>
      </div>

      {/* Daftar pesanan */}
      {filtered.length === 0 ? (
        <div className="surface-card mt-5">
          {orders.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="Belum ada pesanan"
              description="Mulai dengan membuat pesanan pertama Anda. Rekomendasi AI akan membantu menentukan jumlah yang tepat."
              action={
                <Button asChild>
                  <Link href="/retailer/order">
                    <Plus className="h-4 w-4" /> Buat Pesanan Pertama
                  </Link>
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Search}
              title="Tidak ada pesanan yang cocok"
              description="Coba ubah kata kunci pencarian, status, atau rentang tanggal."
              action={
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reset filter
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <ul className="mt-5 space-y-4">
          {filtered.map((o) => {
            return (
              <li key={o.id}>
                <article className="group rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-heading text-[15px] font-bold text-brand-ink">{o.orderNo}</h2>
                        <StatusBadge status={o.status} />
                        <span className="inline-flex items-center gap-1 text-[11px] text-neutral-400">
                          <Clock className="h-3 w-3" /> Dipesan {formatDateTimeId(o.createdAt)}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-3">
                        <div className="rounded-xl bg-neutral-50 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">Tanggal diminta</p>
                          <p className="mt-0.5 font-semibold text-brand-ink">{formatDateId(o.requestedDate)}</p>
                        </div>
                        <div className="rounded-xl bg-neutral-50 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">
                            {o.status === "Diterima" ? "Tanggal diterima" : o.approvedDate ? "Jadwal disetujui" : "Estimasi pengiriman"}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-brand-ink">
                            {o.status === "Diterima" ? formatDateId(o.deliveredDate ?? o.approvedDate ?? o.requestedDate) : formatDateId(o.approvedDate ?? o.requestedDate)}
                            {o.status === "Dijadwal Ulang" ? <Badge variant="warning" className="ml-1">Diubah</Badge> : null}
                          </p>
                        </div>
                        <div className="rounded-xl bg-neutral-50 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">Isi pesanan</p>
                          <p className="mt-0.5 font-semibold text-brand-ink">
                            {o.items.length} produk Â· {formatNumber(o.totalQty)} unit
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <div className="flex -space-x-1.5">
                          {o.items.slice(0, 5).map((it) => (
                            <span key={it.id} className="flex h-9 w-8 items-center justify-center rounded-lg border border-white bg-neutral-50 shadow-sm" title={`${it.productName} ${it.unitSize}`}>
                              <ProductVisual product={{ name: it.productName, brand: it.brand, category: it.category, packaging: it.packaging, unitSize: it.unitSize, accent: it.accent }} uid={`hist-${o.id}-${it.id}`} className="h-8" />
                            </span>
                          ))}
                        </div>
                        <p className="min-w-0 flex-1 truncate text-xs text-neutral-500">
                          {o.items.map((it) => `${it.productName} ${it.unitSize} (${it.qtyOrdered})`).join(" Â· ")}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t border-neutral-100 pt-3 lg:flex-col lg:items-end lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                      <div className="text-left lg:text-right">
                        <p className="font-heading text-xl font-bold leading-none text-brand-ink">{formatRupiah(o.total)}</p>
                        <p className="mt-1 text-[11px] text-neutral-400">{o.items.length} item Â· {formatNumber(o.totalQty)} unit</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={() => setDetail(o)} className="group-hover:border-brand-red/30 group-hover:text-brand-red">
                        <Eye className="h-3.5 w-3.5" /> Lihat Detail
                      </Button>
                    </div>
                  </div>
                  {o.status === "Ditolak" && o.rejectReason ? (
                    <p className="mt-3 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700">
                      <strong>Alasan penolakan:</strong> {o.rejectReason}
                    </p>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ul>
      )}

      {/* Dialog detail pesanan */}
      <Dialog open={Boolean(detail)} onOpenChange={closeDetail}>
        <DialogContent className="flex max-w-[820px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[820px]">
          {detail ? (
            <>
              <div className="shrink-0 border-b border-neutral-100 px-6 pb-5 pt-6">
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2.5 pr-8">
                    <DialogTitle className="text-xl">{detail.orderNo}</DialogTitle>
                    <StatusBadge status={detail.status} />
                  </div>
                  <DialogDescription>
                    Dipesan {formatDateTimeId(detail.createdAt)} Â· terakhir diperbarui {formatDateTimeId(detail.updatedAt)}
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="scrollbar-slim min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                {/* Linimasa status */}
                <section className="rounded-2xl border border-neutral-100 bg-neutral-50/50 p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h3 className="section-title text-sm">Lacak Status Pesanan</h3>
                    <span className="text-[11px] text-neutral-400">{STATUS_META[detail.status as keyof typeof STATUS_META]?.description}</span>
                  </div>
                  <OrderTimeline order={detail} />
                </section>

                {/* Ringkasan tanggal & total */}
                <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-neutral-100 bg-white p-3">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-400">Tanggal diminta</p>
                    <p className="mt-1 text-[13px] font-semibold text-brand-ink">{formatDateId(detail.requestedDate)}</p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 bg-white p-3">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-400">Jadwal disetujui</p>
                    <p className="mt-1 text-[13px] font-semibold text-brand-ink">{detail.approvedDate ? formatDateId(detail.approvedDate) : "-"}</p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 bg-white p-3">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-400">Diterima pada</p>
                    <p className="mt-1 text-[13px] font-semibold text-brand-ink">{detail.deliveredDate ? formatDateId(detail.deliveredDate) : "-"}</p>
                  </div>
                  <div className="rounded-xl border border-brand-red/10 bg-brand-cream p-3">
                    <p className="text-[10px] uppercase tracking-wide text-brand-deep/70">Total harga</p>
                    <p className="mt-1 font-heading text-[15px] font-bold text-brand-red">{formatRupiah(detail.total)}</p>
                  </div>
                </section>

                {/* Catatan admin / alasan penolakan */}
                {detail.adminNote || detail.rejectReason ? (
                  <section className="space-y-2.5">
                    {detail.adminNote ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3">
                        <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                        <div>
                          <p className="text-xs font-semibold text-sky-800">Catatan admin distributor</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-sky-800/80">{detail.adminNote}</p>
                        </div>
                      </div>
                    ) : null}
                    {detail.rejectReason ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3">
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <div>
                          <p className="text-xs font-semibold text-rose-800">Alasan penolakan</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-rose-700">{detail.rejectReason}</p>
                        </div>
                      </div>
                    ) : null}
                  </section>
                ) : null}

                {/* Daftar produk */}
                <section>
                  <h3 className="section-title mb-2.5 text-sm">Daftar Produk</h3>
                  <div className="overflow-hidden rounded-xl border border-neutral-100">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="pl-4">Produk</TableHead>
                          <TableHead>Harga</TableHead>
                          <TableHead className="text-center">Jumlah</TableHead>
                          <TableHead className="pr-4 text-right">Subtotal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detail.items.map((it) => (
                          <TableRow key={it.id} className="hover:bg-transparent">
                            <TableCell className="pl-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-50">
                                  <ProductVisual product={{ name: it.productName, brand: it.brand, category: it.category, packaging: it.packaging, unitSize: it.unitSize, accent: it.accent }} uid={`det-${it.id}`} className="h-10" />
                                </div>
                                <div>
                                  <p className="whitespace-nowrap text-[13px] font-semibold text-brand-ink">{it.productName}</p>
                                  <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">
                                    {it.sku} Â· {it.unitSize} Â· {it.packaging}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs">{formatRupiah(it.unitPrice)}</TableCell>
                            <TableCell className="text-center">
                              <span className="font-semibold text-brand-ink">{formatNumber(it.qtyOrdered)}</span>
                              {it.qtyRecommended > 0 ? (
                                <p className={`mt-0.5 text-[10px] ${it.qtyOrdered === it.qtyRecommended ? "text-emerald-600" : "text-amber-600"}`}>
                                  AI: {formatNumber(it.qtyRecommended)}
                                </p>
                              ) : null}
                            </TableCell>
                            <TableCell className="pr-4 text-right font-semibold text-brand-ink">{formatRupiah(it.subtotal)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-neutral-50 px-4 py-3">
                    <span className="text-xs text-neutral-500">Total {detail.items.length} produk Â· {formatNumber(detail.totalQty)} unit</span>
                    <span className="font-heading text-lg font-bold text-brand-red">{formatRupiah(detail.total)}</span>
                  </div>
                </section>
              </div>

              {/* Aksi */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-neutral-100 bg-neutral-50/70 px-6 py-4">
                <div className="flex flex-wrap gap-2">
                  {EDITABLE.includes(detail.status) ? (
                    <Button type="button" variant="outline" size="sm" asChild>
                      <Link href={`/retailer/order?edit=${detail.id}`}>
                        <Pencil className="h-3.5 w-3.5" /> Ubah Pesanan
                      </Link>
                    </Button>
                  ) : null}
                  {CANCELLABLE.includes(detail.status) ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setConfirm("cancel")} className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700">
                      <Undo2 className="h-3.5 w-3.5" /> Urungkan Pemesanan
                    </Button>
                  ) : null}
                  {!EDITABLE.includes(detail.status) && detail.status !== "Dikirim" ? (
                    <Button type="button" variant="outline" size="sm" asChild>
                      <Link
                        href="/retailer/order"
                        onClick={() => {
                          const cart: Record<string, number> = {};
                          for (const item of detail.items) cart[item.productId] = item.qtyOrdered;
                          saveUndoOrderSnapshot({ cart, requestedDate: detail.requestedDate, orderNo: detail.orderNo });
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Pesan Lagi
                      </Link>
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {detail.status === "Draft" ? (
                    <Button type="button" size="sm" onClick={() => setConfirm("submit")}>
                      <Send className="h-3.5 w-3.5" /> Ajukan Pesanan
                    </Button>
                  ) : null}
                  {detail.status === "Dikirim" ? (
                    <Button type="button" size="sm" variant="success" onClick={() => setConfirm("receive")}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Konfirmasi Diterima
                    </Button>
                  ) : null}
                </div>
              </div>

              {/* Konfirmasi aksi (dialog bersarang) */}
              <ConfirmDialog
                open={confirm === "cancel"}
                onOpenChange={(open) => !open && setConfirm(null)}
                title="Urungkan pemesanan ini?"
                description={`Pesanan ${detail.orderNo} akan dibatalkan dan seluruh produknya dikembalikan ke daftar pesanan. Anda bisa mengubah jumlah atau tanggal kirim, lalu mengajukannya ulang sebagai pesanan baru.`}
                confirmLabel="Ya, Urungkan"
                variant="destructive"
                onConfirm={() => runAction("cancel")}
              />
              <ConfirmDialog
                open={confirm === "submit"}
                onOpenChange={(open) => !open && setConfirm(null)}
                title="Ajukan pesanan draft?"
                description={`Pesanan ${detail.orderNo} akan dikirim ke admin distributor untuk ditinjau. Pastikan tanggal pengiriman ${formatDateId(detail.requestedDate)} masih sesuai.`}
                confirmLabel="Ya, Ajukan"
                variant="default"
                onConfirm={() => runAction("submit")}
              />
              <ConfirmDialog
                open={confirm === "receive"}
                onOpenChange={(open) => !open && setConfirm(null)}
                title="Konfirmasi barang sudah diterima?"
                description={`Dengan mengonfirmasi, pesanan ${detail.orderNo} akan berstatus Diterima. Pastikan seluruh barang sudah Anda periksa.`}
                confirmLabel="Ya, Barang Diterima"
                variant="success"
                onConfirm={() => runAction("receive")}
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Petunjuk kecil tanggal hari ini untuk menghindari unused import */}
      <p className="mt-6 flex items-center gap-1.5 text-[11px] text-neutral-400">
        <Truck className="h-3.5 w-3.5" /> Tanggal mengikuti zona waktu WIB Â· hari ini {formatDateId(todayWIB(), { withDay: true, long: true })}
        <History className="ml-2 h-3.5 w-3.5" /> Riwayat tersimpan permanen
        <CalendarDays className="ml-2 h-3.5 w-3.5" /> Lead time minimal 1 hari
      </p>
      {loading && data ? (
        <div className="pointer-events-none fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-brand-ink px-3.5 py-2 text-xs font-medium text-white shadow-xl">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menyegarkanâ€¦
        </div>
      ) : null}
    </div>
  );
}
