"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Loader2,
  MessageSquareText,
  PackageCheck,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Truck,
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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { AREAS, RETAILER_TYPES } from "@/lib/constants";
import { addDays, formatDateId, formatDateTimeId, todayWIB } from "@/lib/date";
import { formatNumber, formatRupiah, retailerTypeLabel } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { notifyNotificationsChanged } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { OrderDTO } from "@/types";

interface AdminOrdersResponse {
  orders: OrderDTO[];
  /** Jumlah pesanan sesuai filter yang dikirim ke API (tab aktif). */
  total: number;
  /** Jumlah seluruh pesanan tanpa filter status (badge tab "Semua"). */
  allTotal: number;
  counts: Record<string, number>;
  limit: number;
}

type ActionType = "approve" | "reject" | "reschedule" | "ship";

interface ActionState {
  action: ActionType;
  order: OrderDTO;
}

const TAB_KEYS = ["Antrean", "Semua", "Diajukan", "Dijadwal Ulang", "Disetujui", "Dikirim", "Diterima", "Ditolak", "Dibatalkan", "Draft"] as const;
type TabKey = (typeof TAB_KEYS)[number];

const QUICK_REJECT_REASONS = [
  "Stok distributor untuk jadwal tersebut belum tersedia.",
  "Jadwal pengiriman pada tanggal yang diminta sudah penuh.",
  "Jumlah pesanan melebihi kapasitas armada pada tanggal tersebut.",
];

function tabStatuses(tab: TabKey): string[] | null {
  if (tab === "Semua") return null;
  if (tab === "Antrean") return ["Diajukan", "Dijadwal Ulang"];
  return [tab];
}

function OrdersSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 h-4 w-full max-w-96" />
      <Skeleton className="mt-6 h-28 w-full rounded-2xl" />
      <div className="mt-5 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export function AdminOrdersClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderParam = searchParams.get("order");
  const tabParam = searchParams.get("tab");
  const today = todayWIB();
  const minReschedule = addDays(today, 1);

  const [tab, setTab] = useState<TabKey>(() => (TAB_KEYS.includes(tabParam as TabKey) ? (tabParam as TabKey) : "Antrean"));
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [areaFilter, setAreaFilter] = useState("all");
  const [detail, setDetail] = useState<OrderDTO | null>(null);
  const [actionState, setActionState] = useState<ActionState | null>(null);
  const [note, setNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [rescheduleDate, setRescheduleDate] = useState(addDays(today, 3));

  // Filter status dilakukan di server sesuai tab aktif, sehingga pesanan lama/baru
  // pada tab mana pun tetap muncul (tidak terpotong oleh batas limit tab lain).
  const statusParam = useMemo(() => {
    const statuses = tabStatuses(tab);
    return statuses ? statuses.join(",") : "";
  }, [tab]);
  const ordersUrl = statusParam
    ? `/api/admin/orders?limit=500&status=${encodeURIComponent(statusParam)}`
    : "/api/admin/orders?limit=500";
  const { data, error, loading, refetch, setData } = useApi<AdminOrdersResponse>(ordersUrl);

  // Segarkan otomatis agar pesanan baru dari retailer langsung muncul di admin
  // tanpa harus reload manual (polling tiap 10 dtk + saat jendela/tab kembali aktif).
  useEffect(() => {
    const refresh = () => {
      void refetch();
    };
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refetch]);

  // Sinkronkan tab dengan parameter URL saat navigasi dari dashboard
  useEffect(() => {
    if (tabParam && TAB_KEYS.includes(tabParam as TabKey)) setTab(tabParam as TabKey);
  }, [tabParam]);

  const orders = useMemo(() => data?.orders ?? [], [data]);

  useEffect(() => {
    if (!orderParam || !orders.length) return;
    const found = orders.find((o) => o.id === orderParam);
    if (found && detail?.id !== found.id) setDetail(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderParam, orders]);

  const counts = data?.counts ?? {};
  const tabs: Array<{ key: TabKey; label: string; count: number }> = TAB_KEYS.map((key) => {
    let count = 0;
    if (key === "Semua") count = data?.allTotal ?? 0;
    else if (key === "Antrean") count = (counts["Diajukan"] ?? 0) + (counts["Dijadwal Ulang"] ?? 0);
    else count = counts[key] ?? 0;
    return { key, label: key === "Antrean" ? "Antrean Persetujuan" : key, count };
  });

  const filtered = useMemo(() => {
    const statuses = tabStatuses(tab);
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statuses && !statuses.includes(o.status)) return false;
      if (typeFilter !== "all" && o.retailerType !== typeFilter) return false;
      if (areaFilter !== "all" && o.retailerArea !== areaFilter) return false;
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        o.retailerName.toLowerCase().includes(q) ||
        o.retailerCode.toLowerCase().includes(q) ||
        o.items.some((it) => `${it.productName} ${it.sku}`.toLowerCase().includes(q))
      );
    });
  }, [orders, tab, search, typeFilter, areaFilter]);

  const hasFilter = Boolean(search.trim() || typeFilter !== "all" || areaFilter !== "all" || tab !== "Antrean");

  function resetFilters() {
    setTab("Antrean");
    setSearch("");
    setTypeFilter("all");
    setAreaFilter("all");
    if (orderParam || tabParam) router.replace("/admin/orders");
  }

  function openDetail(o: OrderDTO) {
    setDetail(o);
  }

  function closeDetail(open: boolean) {
    if (open) return;
    setDetail(null);
    if (orderParam || tabParam) router.replace("/admin/orders");
  }

  function startAction(action: ActionType) {
    if (!detail) return;
    setActionState({ action, order: detail });
    setNote("");
    setRejectReason("");
    setRescheduleDate(detail.approvedDate && detail.approvedDate >= minReschedule ? detail.approvedDate : addDays(today, 3));
  }

  async function submitAction() {
    if (!actionState) return;
    const { action, order } = actionState;
    let body: Record<string, unknown> = { action };
    if (action === "approve") body = { action, note: note.trim() || undefined };
    if (action === "reject") {
      if (rejectReason.trim().length < 4) throw new Error("Alasan penolakan wajib diisi (minimal 4 karakter).");
      body = { action, rejectReason: rejectReason.trim() };
    }
    if (action === "reschedule") {
      if (!rescheduleDate || rescheduleDate < minReschedule) throw new Error(`Tanggal jadwal ulang minimal ${formatDateId(minReschedule, { long: true })}.`);
      body = { action, rescheduleDate, note: note.trim() || undefined };
    }
    if (action === "ship") body = { action, note: note.trim() || undefined };

    const res = await apiRequest<{ order: OrderDTO; notificationSent: boolean }>(`/api/admin/orders/${order.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    const updated = res.order;
    setDetail((prev) => (prev && prev.id === updated.id ? updated : prev));
    setData((prev) => (prev ? { ...prev, orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)) } : prev));
    notifyNotificationsChanged();
    if (!res.notificationSent) {
      toast.info("Catatan: retailer ini belum memiliki akun aktif, sehingga notifikasi in-app tidak terkirim.");
    }
    if (action === "approve") toast.success(`Pesanan ${updated.orderNo} disetujui. Retailer telah diberi notifikasi.`);
    if (action === "reject") toast.success(`Pesanan ${updated.orderNo} ditolak dengan alasan yang tercatat.`);
    if (action === "reschedule") toast.success(`Pesanan ${updated.orderNo} dijadwalkan ulang ke ${formatDateId(rescheduleDate)}.`);
    if (action === "ship") toast.success(`Pesanan ${updated.orderNo} ditandai dalam pengiriman.`);
    setActionState(null);
    await refetch();
  }

  if (loading && !data) return <OrdersSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;

  const totalFilteredValue = filtered.reduce((s, o) => s + o.total, 0);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Antrean Pesanan</h1>
          <p className="page-subtitle max-w-2xl">Tinjau detail pesanan retailer, lalu setujui, tolak dengan alasan, atau jadwalkan ulang pengiriman. Setiap keputusan mengirim notifikasi ke retailer.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="warning">{(counts["Diajukan"] ?? 0) + (counts["Dijadwal Ulang"] ?? 0)} menunggu</Badge>
          <Badge variant="success">{counts["Disetujui"] ?? 0} siap kirim</Badge>
        </div>
      </div>

      {/* Tab status + filter */}
      <div className="surface-card p-4 sm:p-5">
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                if (orderParam) router.replace("/admin/orders");
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                tab === t.key
                  ? "border-brand-red bg-brand-red text-white shadow-sm shadow-brand-red/20"
                  : "border-neutral-200 bg-white text-neutral-500 hover:border-brand-red/30 hover:text-brand-red"
              )}
            >
              {t.label}
              <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none", tab === t.key ? "bg-white/20 text-white" : "bg-neutral-100 text-neutral-500")}>{t.count}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari no. pesanan, retailer, atau produkâ€¦" className="pl-10" aria-label="Cari pesanan" />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger aria-label="Filter tipe retailer">
              <SelectValue placeholder="Semua tipe" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua tipe retailer</SelectItem>
              {RETAILER_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {retailerTypeLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={areaFilter} onValueChange={setAreaFilter}>
            <SelectTrigger aria-label="Filter wilayah">
              <SelectValue placeholder="Semua wilayah" />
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
          <Button type="button" variant="outline" onClick={resetFilters} disabled={!hasFilter && !search && typeFilter === "all" && areaFilter === "all"}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        </div>
        <p className="mt-2.5 text-[11px] text-neutral-400">
          Menampilkan <strong className="text-neutral-600">{filtered.length}</strong> pesanan Â· total nilai {formatRupiah(totalFilteredValue)}
          {data && data.total > orders.length ? ` Â· ${orders.length} pesanan terbaru dimuat dari ${data.total}` : ""}
        </p>
      </div>

      {/* Daftar pesanan */}
      {filtered.length === 0 ? (
        <div className="surface-card mt-5">
          <EmptyState
            icon={tab === "Antrean" ? CheckCircle2 : ClipboardList}
            title={tab === "Antrean" && !search ? "Antrean bersih!" : "Tidak ada pesanan yang cocok"}
            description={
              tab === "Antrean" && !search
                ? "Semua pesanan yang diajukan sudah ditinjau. Pesanan baru dari retailer akan muncul di sini."
                : "Coba ubah tab status, kata kunci pencarian, tipe retailer, atau wilayah."
            }
            action={
              tab === "Antrean" && !search ? (
                <Button variant="outline" size="sm" onClick={() => setTab("Semua")}>
                  Lihat Semua Pesanan
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reset filter
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Tabel desktop */}
          <div className="surface-card mt-5 hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">No. Pesanan</TableHead>
                  <TableHead>Retailer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Diminta</TableHead>
                  <TableHead>Jadwal / Estimasi</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow key={o.id} className={cn(o.status === "Diajukan" && "bg-amber-50/30")}>
                    <TableCell className="pl-5">
                      <p className="font-heading text-[13px] font-bold text-brand-ink">{o.orderNo}</p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">{formatDateTimeId(o.submittedAt ?? o.createdAt)}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-[13px] font-semibold text-brand-ink">{o.retailerName}</p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">
                        {o.retailerCode} Â· {retailerTypeLabel(o.retailerType)} Â· {o.retailerArea}
                      </p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatDateId(o.requestedDate)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {o.deliveredDate ? (
                        <span className="text-emerald-700">Diterima {formatDateId(o.deliveredDate)}</span>
                      ) : o.approvedDate ? (
                        <span>{formatDateId(o.approvedDate)}</span>
                      ) : (
                        <span className="text-neutral-400">Belum dijadwalkan</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <p className="font-semibold text-brand-ink">{formatRupiah(o.total)}</p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">{o.items.length} produk Â· {formatNumber(o.totalQty)} unit</p>
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button type="button" size="sm" variant={o.status === "Diajukan" || o.status === "Dijadwal Ulang" ? "default" : "outline"} onClick={() => openDetail(o)}>
                        Tinjau
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Kartu mobile */}
          <ul className="mt-5 space-y-3 md:hidden">
            {filtered.map((o) => (
              <li key={o.id} className="rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-heading text-sm font-bold text-brand-ink">{o.orderNo}</p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">{formatDateTimeId(o.submittedAt ?? o.createdAt)}</p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-2.5 text-[13px] font-semibold text-brand-ink">{o.retailerName}</p>
                <p className="text-[11px] text-neutral-400">
                  {o.retailerCode} Â· {retailerTypeLabel(o.retailerType)} Â· {o.retailerArea}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-neutral-50 px-2.5 py-2">
                    <p className="text-neutral-400">Diminta</p>
                    <p className="mt-0.5 font-semibold text-brand-ink">{formatDateId(o.requestedDate)}</p>
                  </div>
                  <div className="rounded-lg bg-neutral-50 px-2.5 py-2">
                    <p className="text-neutral-400">Estimasi</p>
                    <p className="mt-0.5 font-semibold text-brand-ink">{o.approvedDate ? formatDateId(o.approvedDate) : "-"}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-heading text-base font-bold text-brand-ink">{formatRupiah(o.total)}</p>
                    <p className="text-[11px] text-neutral-400">{o.items.length} produk Â· {formatNumber(o.totalQty)} unit</p>
                  </div>
                  <Button type="button" size="sm" onClick={() => openDetail(o)} variant={o.status === "Diajukan" || o.status === "Dijadwal Ulang" ? "default" : "outline"}>
                    <Eye className="h-3.5 w-3.5" /> Tinjau
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Dialog detail pesanan */}
      <Dialog open={Boolean(detail)} onOpenChange={closeDetail}>
        <DialogContent className="flex max-w-[900px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[900px]">
          {detail ? (
            <>
              <div className="shrink-0 border-b border-neutral-100 px-6 pb-5 pt-6">
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2.5 pr-8">
                    <DialogTitle className="text-xl">{detail.orderNo}</DialogTitle>
                    <StatusBadge status={detail.status} />
                    {detail.rescheduleCount > 0 ? <Badge variant="warning">Dijadwalkan ulang {detail.rescheduleCount}Ã—</Badge> : null}
                  </div>
                  <DialogDescription>
                    {detail.retailerName} ({detail.retailerCode}) Â· {retailerTypeLabel(detail.retailerType)} Â· {detail.retailerArea} Â· dipesan {formatDateTimeId(detail.createdAt)}
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="scrollbar-slim min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <section className="rounded-2xl border border-neutral-100 bg-neutral-50/50 p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="section-title text-sm">Lacak Status Pesanan</h3>
                    <span className="text-[11px] text-neutral-400">{detail.rescheduleCount > 0 && detail.status === "Dijadwal Ulang" ? "Menunggu persetujuan akhir admin" : "Diperbarui otomatis dari aksi admin & retailer"}</span>
                  </div>
                  <OrderTimeline order={detail} />
                </section>

                <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-neutral-100 bg-white p-3">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-400">Tanggal diminta</p>
                    <p className="mt-1 text-[13px] font-semibold text-brand-ink">{formatDateId(detail.requestedDate)}</p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 bg-white p-3">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-400">{detail.status === "Dijadwal Ulang" ? "Usulan jadwal baru" : "Jadwal disetujui"}</p>
                    <p className="mt-1 text-[13px] font-semibold text-brand-ink">{detail.approvedDate ? formatDateId(detail.approvedDate) : "-"}</p>
                  </div>
                  <div className="rounded-xl border border-neutral-100 bg-white p-3">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-400">Dikirim pada</p>
                    <p className="mt-1 text-[13px] font-semibold text-brand-ink">{detail.shippedAt ? formatDateTimeId(detail.shippedAt) : "-"}</p>
                  </div>
                  <div className="rounded-xl border border-brand-red/10 bg-brand-cream p-3">
                    <p className="text-[10px] uppercase tracking-wide text-brand-deep/70">Total harga</p>
                    <p className="mt-1 font-heading text-[15px] font-bold text-brand-red">{formatRupiah(detail.total)}</p>
                  </div>
                </section>

                {detail.adminNote ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3">
                    <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div>
                      <p className="text-xs font-semibold text-sky-800">Catatan admin / pengiriman</p>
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

                <section>
                  <h3 className="section-title mb-2.5 text-sm">Daftar Produk ({detail.items.length} produk Â· {formatNumber(detail.totalQty)} unit)</h3>
                  <div className="overflow-hidden rounded-xl border border-neutral-100">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="pl-4">Produk</TableHead>
                          <TableHead>Harga</TableHead>
                          <TableHead className="text-center">Jumlah Pesanan</TableHead>
                          <TableHead className="text-center">Rekomendasi AI</TableHead>
                          <TableHead className="pr-4 text-right">Subtotal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detail.items.map((it) => (
                          <TableRow key={it.id} className="hover:bg-transparent">
                            <TableCell className="min-w-[230px] pl-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-50">
                                  <ProductVisual product={{ name: it.productName, brand: it.brand, category: it.category, packaging: it.packaging, unitSize: it.unitSize, accent: it.accent }} uid={`adm-${it.id}`} className="h-10" />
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
                            <TableCell className="whitespace-nowrap text-center font-semibold text-brand-ink">{formatNumber(it.qtyOrdered)}</TableCell>
                            <TableCell className="whitespace-nowrap text-center" title={it.confidence ? `Tingkat keyakinan rekomendasi AI: ${Math.round(it.confidence * 100)}%` : undefined}>
                              <span className="text-xs font-medium text-neutral-600">{formatNumber(it.qtyRecommended)}</span>
                              <p className={cn("mt-0.5 text-[10px]", it.qtyOrdered === it.qtyRecommended ? "text-emerald-600" : "text-amber-600")}>
                                {it.qtyOrdered === it.qtyRecommended ? "sesuai" : it.qtyOrdered > it.qtyRecommended ? "di atas AI" : "di bawah AI"}
                                {it.confidence ? ` Â· ${Math.round(it.confidence * 100)}%` : ""}
                              </p>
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

              {/* Aksi admin */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-neutral-100 bg-neutral-50/70 px-6 py-4">
                <p className="text-[11px] text-neutral-400">
                  {detail.status === "Diajukan" || detail.status === "Dijadwal Ulang"
                    ? "Tinjau produk & tanggal, lalu pilih keputusan."
                    : detail.status === "Disetujui"
                      ? "Pesanan siap dikirim. Tandai dikirim saat barang berangkat."
                      : "Tidak ada aksi status untuk pesanan berstatus ini."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(detail.status === "Diajukan" || detail.status === "Dijadwal Ulang") && (
                    <>
                      <Button type="button" size="sm" variant="outline" className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => startAction("reject")}>
                        <XCircle className="h-3.5 w-3.5" /> Tolak
                      </Button>
                      {detail.status === "Diajukan" ? (
                        <Button type="button" size="sm" variant="outline" className="border-amber-200 text-amber-700 hover:bg-amber-50" onClick={() => startAction("reschedule")}>
                          <CalendarClock className="h-3.5 w-3.5" /> Jadwalkan Ulang
                        </Button>
                      ) : null}
                      <Button type="button" size="sm" variant="success" onClick={() => startAction("approve")}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> {detail.status === "Dijadwal Ulang" ? "Setujui Jadwal Baru" : "Setujui Pesanan"}
                      </Button>
                    </>
                  )}
                  {detail.status === "Disetujui" ? (
                    <Button type="button" size="sm" onClick={() => startAction("ship")}>
                      <Truck className="h-3.5 w-3.5" /> Kirim Pesanan
                    </Button>
                  ) : null}
                </div>
              </div>

              {/* Dialog konfirmasi aksi */}
              <ConfirmDialog
                open={actionState?.action === "approve"}
                onOpenChange={(open) => !open && setActionState(null)}
                title={`Setujui pesanan ${detail.orderNo}?`}
                description={
                  <>
                    Pesanan akan berstatus <strong>Disetujui</strong> dengan estimasi pengiriman{" "}
                    <strong>{formatDateId(detail.approvedDate ?? detail.requestedDate, { long: true })}</strong>. Retailer langsung menerima notifikasi.
                  </>
                }
                confirmLabel="Ya, Setujui"
                variant="success"
                onConfirm={submitAction}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="approve-note">Catatan untuk retailer (opsional)</Label>
                  <Textarea id="approve-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Barang disiapkan H-1 sebelum pengiriman." maxLength={600} />
                </div>
              </ConfirmDialog>

              <ConfirmDialog
                open={actionState?.action === "reject"}
                onOpenChange={(open) => !open && setActionState(null)}
                title={`Tolak pesanan ${detail.orderNo}?`}
                description="Pesanan akan berstatus Ditolak. Alasan penolakan wajib diisi dan akan dikirim ke retailer melalui notifikasi."
                confirmLabel="Ya, Tolak Pesanan"
                variant="destructive"
                onConfirm={submitAction}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REJECT_REASONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRejectReason(r)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-left text-[11px] font-medium transition-colors",
                          rejectReason === r ? "border-rose-300 bg-rose-50 text-rose-700" : "border-neutral-200 bg-white text-neutral-500 hover:border-rose-200 hover:text-rose-600"
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <Label htmlFor="reject-reason">Alasan penolakan</Label>
                  <Textarea id="reject-reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Tuliskan alasan yang jelas untuk retailerâ€¦" maxLength={600} aria-invalid={rejectReason.length > 0 && rejectReason.trim().length < 4} />
                  <p className="text-[11px] text-neutral-400">Minimal 4 karakter. Retailer dapat mengajukan pesanan baru setelah membaca alasan ini.</p>
                </div>
              </ConfirmDialog>

              <ConfirmDialog
                open={actionState?.action === "reschedule"}
                onOpenChange={(open) => !open && setActionState(null)}
                title={`Jadwalkan ulang ${detail.orderNo}?`}
                description="Retailer akan menerima notifikasi perubahan jadwal. Status berubah menjadi Dijadwal Ulang dan menunggu persetujuan akhir Anda."
                confirmLabel="Ya, Jadwalkan Ulang"
                variant="warning"
                onConfirm={submitAction}
              >
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="reschedule-date">Tanggal pengiriman baru</Label>
                    <Input id="reschedule-date" type="date" value={rescheduleDate} min={minReschedule} max={addDays(today, 90)} onChange={(e) => setRescheduleDate(e.target.value)} />
                    <p className="text-[11px] text-neutral-400">
                      Tanggal diminta retailer: {formatDateId(detail.requestedDate)} Â· minimal {formatDateId(minReschedule, { long: true })}.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reschedule-note">Catatan (opsional)</Label>
                    <Textarea id="reschedule-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Kapasitas armada pada tanggal yang diminta penuh." maxLength={600} />
                  </div>
                </div>
              </ConfirmDialog>

              <ConfirmDialog
                open={actionState?.action === "ship"}
                onOpenChange={(open) => !open && setActionState(null)}
                title={`Kirim pesanan ${detail.orderNo}?`}
                description={
                  <>
                    Status berubah menjadi <strong>Dikirim</strong> dan retailer menerima notifikasi bahwa barang sedang dalam perjalanan. Estimasi tiba{" "}
                    <strong>{formatDateId(detail.approvedDate ?? detail.requestedDate, { long: true })}</strong>.
                  </>
                }
                confirmLabel="Ya, Tandai Dikirim"
                variant="default"
                onConfirm={submitAction}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="ship-note">Catatan pengiriman (opsional)</Label>
                  <Textarea id="ship-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Barang sudah dimuat ke kendaraan pengiriman pagi ini." maxLength={600} />
                </div>
              </ConfirmDialog>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {loading && data ? (
        <div className="pointer-events-none fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-brand-ink px-3.5 py-2 text-xs font-medium text-white shadow-xl">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menyegarkanâ€¦
        </div>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-400">
        <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Zona waktu WIB</span>
        <span className="inline-flex items-center gap-1.5"><ShieldAlert className="h-3.5 w-3.5" /> Transisi status tidak valid ditolak backend (409)</span>
        <span className="inline-flex items-center gap-1.5"><PackageCheck className="h-3.5 w-3.5" /> Konfirmasi diterima dilakukan oleh retailer</span>
        <span className="inline-flex items-center gap-1.5"><Send className="h-3.5 w-3.5" /> Notifikasi otomatis ke retailer</span>
      </div>
    </div>
  );
}
