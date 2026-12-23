"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Info,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ProductVisual, productBackdrop } from "@/components/product/product-visual";
import { ErrorState } from "@/components/shared/error-state";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfidenceBadge, SourceBadge, StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApi } from "@/lib/hooks";
import { AI_PURPOSE_TEXT } from "@/lib/ai-copy";
import { claimUndoNotice, clearUndoOrderSnapshot, peekUndoOrderSnapshot, saveUndoOrderSnapshot } from "@/lib/undo-order";
import { addDays, formatDateId, todayWIB } from "@/lib/date";
import { CATEGORY_LABEL, MAX_QTY_PER_ITEM, PRODUCT_CATEGORIES, type ProductCategory } from "@/lib/constants";
import { formatKrat, formatNumber, formatPercent, formatRupiah } from "@/lib/format";
import { stockTone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OrderDTO } from "@/types";

interface CatalogProduct {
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
  description: string;
  stock: number;
  stockUpdatedAt: string;
  recommendation: {
    predictedDemand7d: number;
    safetyStock: number;
    recommendedQty: number;
    cases: number;
    confidence: number;
    confidenceLabel: string;
    reason: string;
    source: string;
    modelVersion: string;
  };
}

interface CatalogResponse {
  meta: {
    source: string;
    modelVersion: string;
    latencyMs: number;
    fallback: boolean;
    fallbackReason: string | null;
    asOfDate: string;
    productCount: number;
  };
  products: CatalogProduct[];
}

const EDITABLE_STATUSES = ["Draft", "Diajukan", "Dijadwal Ulang"];

type CategoryFilter = "all" | ProductCategory;

function CatalogSkeleton() {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <Skeleton className="h-20 w-full rounded-2xl" />
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-11 flex-1 rounded-xl" />
          <Skeleton className="h-11 w-40 rounded-xl" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-black/[0.04] bg-white p-4 shadow-card">
              <Skeleton className="h-[150px] w-full rounded-xl" />
              <Skeleton className="mt-4 h-4 w-40" />
              <Skeleton className="mt-2 h-3 w-28" />
              <Skeleton className="mt-4 h-24 w-full rounded-xl" />
              <Skeleton className="mt-3 h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <Skeleton className="h-[420px] w-full rounded-2xl" />
      </div>
    </div>
  );
}

/** Penjelasan sederhana berbasis stok: kenapa AI menyarankan (atau tidak menyarankan) produk ini. */
function stockFact(product: CatalogProduct, qty: number): string {
  const rec = product.recommendation;
  const perDay = rec.predictedDemand7d / 7;
  const daysCover = perDay > 0 ? Math.max(0, Math.floor(product.stock / perDay)) : 0;
  const stockText = product.stock <= 0 ? "Stok sedang habis (0 unit)" : `Stok tersisa ${formatNumber(product.stock)} unit (cukup sekitar ${daysCover} hari)`;
  const needText = `prediksi kebutuhan 7 hari ${formatNumber(rec.predictedDemand7d, 1)} unit`;
  const adjustText = qty !== rec.recommendedQty ? ` Jumlah di daftar pesanan ini Anda ubah menjadi ${formatNumber(qty)} unit.` : "";
  if (rec.recommendedQty > 0) {
    return `${stockText}, sedangkan ${needText} ditambah stok pengaman ${formatNumber(rec.safetyStock, 1)} unit. Karena itu AI menyarankan ${formatNumber(rec.recommendedQty)} unit agar stok tidak habis.${adjustText}`;
  }
  return `${stockText} dan masih cukup untuk ${needText}. AI belum menyarankan pesanan tambahan untuk produk ini.${adjustText}`;
}

export function OrderClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const targetProduct = searchParams.get("product");
  const today = useMemo(() => todayWIB(), []);
  const minDate = addDays(today, 1);
  const maxDate = addDays(today, 60);

  const { data, error, loading, refetch } = useApi<CatalogResponse>("/api/retailer/recommendations");
  const editApi = useApi<{ order: OrderDTO }>(editId ? `/api/retailer/orders/${editId}` : null);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [date, setDate] = useState(addDays(today, 2));
  const [view, setView] = useState<"grid" | "table">("grid");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState<"submit" | "draft" | "edit" | "confirm" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const editInitialized = useRef(false);
  const highlightedRef = useRef<HTMLElement | null>(null);

  const products = useMemo(() => data?.products ?? [], [data]);
  const editOrder = editApi.data?.order ?? null;
  const isEditMode = Boolean(editId);
  const editLocked = isEditMode && editOrder !== null && !EDITABLE_STATUSES.includes(editOrder.status);

  // Inisialisasi keranjang dari pesanan yang akan diubah
  useEffect(() => {
    if (!isEditMode || !editOrder || editInitialized.current) return;
    editInitialized.current = true;
    const next: Record<string, number> = {};
    for (const item of editOrder.items) next[item.productId] = item.qtyOrdered;
    setCart(next);
    setDate(editOrder.requestedDate >= minDate ? editOrder.requestedDate : minDate);
  }, [isEditMode, editOrder, minDate]);

  // Pulihkan daftar pesanan setelah pengguna menekan "Urungkan" pada pesanan yang diajukan/dibatalkan.
  // Ditunggu sampai katalog produk siap; snapshot dipertahankan sebentar agar tahan terhadap mount ulang.
  useEffect(() => {
    if (isEditMode || products.length === 0) return;
    const snapshot = peekUndoOrderSnapshot();
    if (!snapshot) return;
    setCart((prev) => (Object.keys(prev).length === 0 ? snapshot.cart : prev));
    if (snapshot.requestedDate >= minDate && snapshot.requestedDate <= maxDate) {
      setDate((prev) => (prev === addDays(today, 2) ? snapshot.requestedDate : prev));
    }
    setFormError(null);
    setDateError(null);
    if (claimUndoNotice()) {
      toast.info(
        snapshot.orderNo
          ? `Pesanan ${snapshot.orderNo} telah diurungkan. Produk dikembalikan ke daftar pesanan — silakan tinjau lalu ajukan ulang.`
          : "Produk dikembalikan ke daftar pesanan — silakan tinjau lalu ajukan ulang."
      );
    }
    const timer = window.setTimeout(() => clearUndoOrderSnapshot(), 4000);
    return () => window.clearTimeout(timer);
  }, [isEditMode, products.length, minDate, maxDate, today]);

  // Sorot produk yang dipilih dari beranda
  useEffect(() => {
    if (!targetProduct || !products.length) return;
    const timer = window.setTimeout(() => {
      highlightedRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [targetProduct, products.length]);

  const selected = useMemo(
    () =>
      products
        .filter((p) => (cart[p.id] ?? 0) > 0)
        .map((p) => ({ product: p, qty: cart[p.id] })),
    [products, cart]
  );
  const totalUnits = selected.reduce((s, x) => s + x.qty, 0);
  const totalPrice = selected.reduce((s, x) => s + x.qty * x.product.price, 0);
  const recProducts = useMemo(() => products.filter((p) => p.recommendation.recommendedQty > 0), [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (CATEGORY_LABEL[p.category as ProductCategory] ?? "").toLowerCase().includes(q) ||
        p.unitSize.toLowerCase().includes(q)
      );
    });
  }, [products, search, category]);

  const adjustedCount = selected.filter((x) => x.qty !== x.product.recommendation.recommendedQty).length;
  const followedCount = selected.length - adjustedCount;

  function setQty(productId: string, raw: number) {
    if (!Number.isFinite(raw)) return;
    clearUndoOrderSnapshot();
    const qty = Math.min(MAX_QTY_PER_ITEM, Math.max(0, Math.trunc(raw)));
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[productId];
      else next[productId] = qty;
      return next;
    });
    setFormError(null);
  }

  function removeItem(productId: string) {
    clearUndoOrderSnapshot();
    setCart((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }

  function applyAllAi() {
    clearUndoOrderSnapshot();
    if (!recProducts.length) {
      toast.info("Tidak ada produk yang direkomendasikan untuk dipesan saat ini.");
      return;
    }
    const previousCart = { ...cart };
    const hadItems = Object.keys(previousCart).length > 0;
    const next: Record<string, number> = {};
    for (const p of recProducts) next[p.id] = p.recommendation.recommendedQty;
    setCart(next);
    setFormError(null);
    toast.success(`Rekomendasi AI diterapkan untuk ${recProducts.length} produk (${formatNumber(recProducts.reduce((s, p) => s + p.recommendation.recommendedQty, 0))} unit). Anda tetap dapat menyesuaikan jumlah.`, hadItems ? {
      action: {
        label: "Urungkan",
        onClick: () => {
          setCart(previousCart);
          toast.info("Daftar pesanan dikembalikan seperti sebelumnya.");
        },
      },
    } : undefined);
  }

  function validateBeforeSubmit(): boolean {
    if (selected.length === 0) {
      setFormError("Pilih minimal satu produk dan isi jumlah pesanan lebih dari 0.");
      toast.error("Keranjang masih kosong. Tambahkan jumlah produk terlebih dahulu.");
      return false;
    }
    if (!date || date < minDate) {
      setDateError(`Tanggal pengiriman minimal ${formatDateId(minDate, { long: true })} (H+1 dari hari ini).`);
      toast.error("Tanggal pengiriman belum valid.");
      return false;
    }
    if (date > maxDate) {
      setDateError(`Tanggal pengiriman maksimal ${formatDateId(maxDate, { long: true })}.`);
      toast.error("Tanggal pengiriman terlalu jauh.");
      return false;
    }
    setDateError(null);
    setFormError(null);
    return true;
  }

  function buildItemsPayload() {
    return selected.map(({ product, qty }) => ({
      productId: product.id,
      qtyOrdered: qty,
      qtyRecommended: product.recommendation.recommendedQty,
      aiSource: product.recommendation.source === "model" ? ("model" as const) : ("fallback" as const),
      confidence: product.recommendation.confidence,
      reason: product.recommendation.reason,
    }));
  }

  async function saveDraft() {
    if (submitting) return;
    if (!validateBeforeSubmit()) return;
    clearUndoOrderSnapshot();
    setSubmitting("draft");
    try {
      const res = await fetch("/api/retailer/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "draft", requestedDate: date, items: buildItemsPayload() }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error ?? "Gagal menyimpan draft pesanan.");
      toast.success(`Draft pesanan ${payload.order.orderNo} tersimpan. Anda dapat mengajukannya dari Riwayat Pesanan.`);
      router.push(`/retailer/orders?order=${payload.order.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan draft.";
      setFormError(message);
      toast.error(message);
      setSubmitting(null);
    }
  }

  async function openConfirmation() {
    if (submitting) return;
    if (!validateBeforeSubmit()) return;
    setConfirmOpen(true);
  }

  /** Batalkan pesanan yang baru diajukan lalu kembalikan produknya ke daftar pesanan (undo). */
  async function undoSubmitted(orderId: string, orderNo: string, snapshot: { cart: Record<string, number>; requestedDate: string }) {
    try {
      const response = await fetch(`/api/retailer/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error ?? "Gagal mengurungkan pesanan.");
      saveUndoOrderSnapshot({ cart: snapshot.cart, requestedDate: snapshot.requestedDate, orderNo });
      toast.success(`Pesanan ${orderNo} diurungkan. Produk dikembalikan ke daftar pesanan.`);
      router.push("/retailer/order");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengurungkan pesanan.");
    }
  }

  async function confirmSubmit() {
    if (submitting) return;
    clearUndoOrderSnapshot();
    setSubmitting("confirm");
    try {
      const snapshot = { cart: { ...cart }, requestedDate: date };
      const toastOptions = (orderId: string, orderNo: string) => ({
        duration: 10000,
        action: { label: "Urungkan", onClick: () => void undoSubmitted(orderId, orderNo, snapshot) },
      });
      if (isEditMode && editOrder) {
        // Draft yang diubah lalu diajukan: PATCH submit sekaligus menyimpan perubahan
        const response = await fetch(`/api/retailer/orders/${editOrder.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit", requestedDate: date, items: buildItemsPayload() }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error ?? "Gagal mengajukan pesanan.");
        toast.success(`Pesanan ${payload.order.orderNo} berhasil diajukan dan menunggu persetujuan admin.`, toastOptions(payload.order.id, payload.order.orderNo));
        router.push("/retailer/orders");
      } else {
        const response = await fetch("/api/retailer/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit", requestedDate: date, items: buildItemsPayload() }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error ?? "Gagal mengajukan pesanan.");
        toast.success(`Pesanan ${payload.order.orderNo} berhasil diajukan dan menunggu persetujuan admin.`, toastOptions(payload.order.id, payload.order.orderNo));
        router.push("/retailer/orders");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal mengajukan pesanan.";
      setFormError(message);
      toast.error(message);
      setConfirmOpen(false);
      setSubmitting(null);
    }
  }

  async function saveEditChanges(asDraft = false) {
    if (!editOrder || submitting) return;
    if (!validateBeforeSubmit()) return;
    setSubmitting(asDraft ? "draft" : "edit");
    try {
      const response = await fetch(`/api/retailer/orders/${editOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "edit", requestedDate: date, items: buildItemsPayload() }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error ?? "Gagal menyimpan perubahan pesanan.");
      toast.success(
        asDraft
          ? `Draft pesanan ${payload.order.orderNo} diperbarui.`
          : `Perubahan pesanan ${payload.order.orderNo} tersimpan${payload.order.status === "Draft" ? "" : " dan admin akan meninjau ulang"}.`
      );
      router.push(`/retailer/orders?order=${payload.order.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan perubahan.";
      setFormError(message);
      toast.error(message);
      setSubmitting(null);
    }
  }

  if (loading && !data) return <CatalogSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  if (isEditMode && editApi.loading && !editOrder) return <CatalogSkeleton />;
  if (isEditMode && editApi.error && !editOrder) {
    return <ErrorState message={editApi.error} onRetry={() => void editApi.refetch()} />;
  }
  if (isEditMode && editOrder && editLocked) {
    return (
      <div className="surface-card mx-auto max-w-xl p-8 text-center">
        <span className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <TriangleAlert className="h-6 w-6" />
        </span>
        <h1 className="font-heading text-xl font-bold text-brand-ink">Pesanan tidak dapat diubah</h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-500">
          Pesanan <strong>{editOrder.orderNo}</strong> berstatus <strong>{editOrder.status}</strong>. Pesanan hanya dapat diubah sebelum disetujui admin (Draft, Diajukan, atau Dijadwal Ulang).
        </p>
        <Button asChild className="mt-5">
          <Link href={`/retailer/orders?order=${editOrder.id}`}>
            <ArrowLeft className="h-4 w-4" /> Kembali ke Riwayat Pesanan
          </Link>
        </Button>
      </div>
    );
  }

  const meta = data.meta;
  const allFallback = meta.fallback || (products.length > 0 && products.every((p) => p.recommendation.source === "fallback"));
  const editIsDraft = isEditMode && editOrder?.status === "Draft";
  const primaryLabel = isEditMode
    ? editIsDraft
      ? "Ajukan Pesanan"
      : "Simpan Perubahan"
    : "Ajukan Pesanan";
  const primaryIcon = isEditMode && !editIsDraft ? <Pencil className="h-4 w-4" /> : <Send className="h-4 w-4" />;
  const primaryDisabled = submitting !== null || products.length === 0;

  return (
    <div className="pb-24 xl:pb-0">
      {/* Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">{isEditMode ? "Ubah Pesanan" : "Buat Pesanan"}</h1>
          {isEditMode ? (
            <p className="page-subtitle max-w-2xl">Sesuaikan jumlah produk atau tanggal pengiriman, lalu simpan perubahan.</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{products.length} produk aktif</Badge>
          <Badge variant="outline">Data per {formatDateId(meta.asOfDate)}</Badge>
        </div>
      </div>

      {/* Banner mode ubah */}
      {isEditMode && editOrder ? (
        <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Pencil className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="leading-relaxed">
              Mode ubah pesanan <strong>{editOrder.orderNo}</strong> · status saat ini <StatusBadge status={editOrder.status} className="ml-1 align-middle" />
              {editOrder.status === "Draft"
                ? ". Anda dapat menyimpan draft atau langsung mengajukannya."
                : ". Setelah disimpan, admin akan meninjau ulang pesanan."}
            </p>
          </div>
          <Button variant="ghost" size="sm" asChild className="shrink-0 self-start text-sky-700 hover:bg-sky-100 sm:self-auto">
            <Link href={`/retailer/orders?order=${editOrder.id}`}>
              <ArrowLeft className="h-3.5 w-3.5" /> Batal
            </Link>
          </Button>
        </div>
      ) : null}

      {/* Strip rekomendasi AI */}
      <div className={cn("relative mb-5 overflow-hidden rounded-2xl border p-4 sm:p-5", allFallback ? "border-amber-200 bg-amber-50/70" : "border-brand-red/10 bg-brand-cream")}>
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-brand-red/[0.05]" aria-hidden="true" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <span className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm", allFallback ? "bg-amber-100 text-amber-700" : "bg-white text-brand-red")}>
              {allFallback ? <TriangleAlert className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-heading text-sm font-semibold text-brand-ink">
                  {allFallback ? "Estimasi Sederhana (baseline Moving Average 4 minggu)" : "Rekomendasi AI siap digunakan"}
                </p>
                <SourceBadge source={allFallback ? "fallback" : "model"} />
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-500">{AI_PURPOSE_TEXT}</p>
              {allFallback ? (
                <p className="mt-1.5 max-w-2xl text-[11px] leading-relaxed text-amber-700/90">
                  Saat ini layanan AI belum bisa dihubungi
                  {meta.fallbackReason ? ` (${meta.fallbackReason})` : ""}, jadi angka di bawah memakai perkiraan sederhana dari rata-rata penjualan 4
                  minggu terakhir. Anda tetap bisa mengubah jumlahnya.
                </p>
              ) : null}
            </div>
          </div>
          <Button type="button" onClick={applyAllAi} className="shrink-0" disabled={products.length === 0 || submitting !== null}>
            <Sparkles className="h-4 w-4" />
            Gunakan Rekomendasi AI
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ── Katalog ─────────────────────────────────────────────────── */}
        <div className="min-w-0">
          {/* Toolbar */}
          <div className="surface-card flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama produk, SKU, merek, atau ukuran…"
                  className="pl-10"
                  aria-label="Cari produk"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-neutral-400 lg:hidden">{filtered.length} produk ditampilkan</p>
                <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-1">
                  <button
                    type="button"
                    onClick={() => setView("grid")}
                    aria-pressed={view === "grid"}
                    className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all", view === "grid" ? "bg-white text-brand-red shadow-sm" : "text-neutral-500 hover:text-neutral-700")}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Kartu
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("table")}
                    aria-pressed={view === "table"}
                    className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all", view === "table" ? "bg-white text-brand-red shadow-sm" : "text-neutral-500 hover:text-neutral-700")}
                  >
                    <List className="h-3.5 w-3.5" /> Tabel
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategory("all")}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                  category === "all" ? "border-brand-red bg-brand-red text-white shadow-sm shadow-brand-red/20" : "border-neutral-200 bg-white text-neutral-500 hover:border-brand-red/30 hover:text-brand-red"
                )}
              >
                Semua ({products.length})
              </button>
              {PRODUCT_CATEGORIES.map((cat) => {
                const count = products.filter((p) => p.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                      category === cat ? "border-brand-red bg-brand-red text-white shadow-sm shadow-brand-red/20" : "border-neutral-200 bg-white text-neutral-500 hover:border-brand-red/30 hover:text-brand-red"
                    )}
                  >
                    {CATEGORY_LABEL[cat]} ({count})
                  </button>
                );
              })}
              <span className="ml-auto hidden text-xs text-neutral-400 sm:block">{filtered.length} produk ditampilkan</span>
            </div>
          </div>

          {/* Daftar produk */}
          {filtered.length === 0 ? (
            <div className="surface-card mt-4">
              <EmptyState
                icon={Search}
                title="Produk tidak ditemukan"
                description="Coba kata kunci lain atau hapus filter kategori untuk melihat seluruh katalog."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setCategory("all");
                    }}
                  >
                    Hapus filter
                  </Button>
                }
              />
            </div>
          ) : view === "grid" ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {filtered.map((product) => {
                const qty = cart[product.id] ?? 0;
                const rec = product.recommendation;
                const tone = stockTone(product.stock, Math.max(rec.predictedDemand7d / 7, 0.01));
                const stockBadgeVariant = product.stock <= 0 ? "danger" : tone.tone === "low" ? "warning" : "success";
                const stockLabel = product.stock <= 0 ? "Stok habis" : tone.tone === "low" ? `Stok menipis · ${product.stock}` : `Stok ${product.stock}`;
                const isTarget = targetProduct === product.id;
                const reasonOpen = Boolean(expanded[product.id]);
                return (
                  <article
                    key={product.id}
                    id={`product-${product.id}`}
                    ref={isTarget ? highlightedRef : undefined}
                    className={cn(
                      "group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift",
                      qty > 0 ? "border-brand-red/35 ring-2 ring-brand-red/10" : "border-black/[0.05]",
                      isTarget && "ring-4 ring-brand-red/20"
                    )}
                  >
                    {/* Visual produk */}
                    <div className="relative flex h-[176px] items-center justify-center overflow-hidden" style={{ background: productBackdrop(product) }}>
                      <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/50" aria-hidden="true" />
                      <div className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-white/40" aria-hidden="true" />
                      <span className="absolute left-3 top-3 rounded-full border border-white/70 bg-white/80 px-2.5 py-0.5 text-[10px] font-semibold text-neutral-600 backdrop-blur">
                        {CATEGORY_LABEL[product.category as ProductCategory] ?? product.category}
                      </span>
                      <span className="absolute right-3 top-3">
                        <Badge variant={stockBadgeVariant}>{stockLabel}</Badge>
                      </span>
                      <div className="relative h-[152px] pt-3 transition-transform duration-500 group-hover:scale-[1.04]">
                        <ProductVisual product={product} uid={`catalog-${product.sku}`} className="h-full" />
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-heading text-[15px] font-semibold leading-snug text-brand-ink">{product.name}</h3>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {product.sku} · {product.unitSize} · {product.packaging}
                          </p>
                        </div>
                        <Badge variant="outline" className="shrink-0">Isi {product.unitsPerCase}/krat</Badge>
                      </div>

                      <div className="mt-2.5 flex items-baseline gap-1.5">
                        <span className="font-heading text-lg font-bold text-brand-ink">{formatRupiah(product.price)}</span>
                        <span className="text-[11px] text-neutral-400">/ unit</span>
                      </div>

                      {/* Kotak rekomendasi AI */}
                      <div className="mt-3 rounded-xl border border-brand-red/10 bg-brand-cream/70 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-brand-deep">
                              <Sparkles className="h-3.5 w-3.5" /> Rekomendasi AI
                            </span>
                            <ConfidenceBadge label={rec.confidenceLabel} source={rec.source} />
                          </div>
                          <div className="text-right">
                            <p className={cn("font-heading text-xl font-bold leading-none", rec.recommendedQty > 0 ? "text-brand-red" : "text-neutral-400")}>
                              {formatNumber(rec.recommendedQty)}
                            </p>
                            <p className="mt-0.5 text-[10px] text-neutral-400">unit{rec.cases > 0 ? ` · ${rec.cases} krat` : ""}</p>
                          </div>
                        </div>
                        <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-white/70 px-2.5 py-2 text-center">
                          <div>
                            <p className="text-[10px] text-neutral-400">Prediksi 7 hari</p>
                            <p className="mt-0.5 text-xs font-bold text-brand-ink">{formatNumber(rec.predictedDemand7d, 1)}</p>
                          </div>
                          <div className="border-x border-neutral-100">
                            <p className="text-[10px] text-neutral-400">Stok saat ini</p>
                            <p className="mt-0.5 text-xs font-bold text-brand-ink">{formatNumber(product.stock)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-neutral-400">Keyakinan</p>
                            <p className="mt-0.5 text-xs font-bold text-brand-ink">{rec.source === "fallback" ? "-" : formatPercent(rec.confidence, 0)}</p>
                          </div>
                        </div>
                        <p className={cn("mt-2 text-[11px] leading-relaxed text-neutral-500", reasonOpen ? "" : "line-clamp-2")}>{rec.reason}</p>
                        <button
                          type="button"
                          onClick={() => setExpanded((prev) => ({ ...prev, [product.id]: !prev[product.id] }))}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-deep hover:underline"
                          aria-expanded={reasonOpen}
                        >
                          {reasonOpen ? "Sembunyikan alasan" : "Lihat alasan lengkap"}
                          {reasonOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                      </div>

                      {/* Kontrol jumlah */}
                      <div className="mt-auto pt-3.5">
                        <div className="flex items-center gap-2">
                          <div className="flex flex-1 items-center rounded-xl border border-neutral-200 bg-white p-1 shadow-sm">
                            <button
                              type="button"
                              onClick={() => setQty(product.id, qty - 1)}
                              disabled={qty <= 0}
                              aria-label={`Kurangi jumlah ${product.name}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={MAX_QTY_PER_ITEM}
                              value={qty === 0 ? "" : qty}
                              placeholder="0"
                              onChange={(e) => {
                                const raw = e.target.value === "" ? 0 : Number(e.target.value);
                                setQty(product.id, Number.isFinite(raw) ? raw : 0);
                              }}
                              aria-label={`Jumlah pesanan ${product.name}`}
                              className="h-8 w-full min-w-0 border-0 bg-transparent px-1 text-center font-heading text-sm font-bold shadow-none focus-visible:ring-0"
                            />
                            <button
                              type="button"
                              onClick={() => setQty(product.id, qty + 1)}
                              disabled={qty >= MAX_QTY_PER_ITEM}
                              aria-label={`Tambah jumlah ${product.name}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={qty === rec.recommendedQty && rec.recommendedQty > 0 ? "secondary" : "outline"}
                            className="h-10 shrink-0 border-brand-red/20 px-3 text-brand-red hover:bg-brand-red/5"
                            onClick={() => setQty(product.id, rec.recommendedQty)}
                            disabled={rec.recommendedQty <= 0}
                            title="Isi jumlah sesuai rekomendasi AI"
                          >
                            Pakai AI
                          </Button>
                        </div>
                        {qty > 0 ? (
                          <div className="mt-2 flex items-center justify-between text-[11px]">
                            <span className="text-neutral-400">
                              {formatKrat(qty, product.unitsPerCase)} · {qty !== rec.recommendedQty ? "disesuaikan dari AI" : "sesuai rekomendasi AI"}
                            </span>
                            <span className="font-semibold text-brand-ink">Subtotal {formatRupiah(qty * product.price)}</span>
                          </div>
                        ) : (
                          <p className="mt-2 text-[11px] text-neutral-400">{product.description}</p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="surface-card mt-4 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Produk</TableHead>
                    <TableHead>Harga</TableHead>
                    <TableHead>Stok</TableHead>
                    <TableHead>Prediksi 7 Hari</TableHead>
                    <TableHead>Rekomendasi AI</TableHead>
                    <TableHead className="min-w-[220px]">Alasan Rekomendasi</TableHead>
                    <TableHead className="pr-4 text-right">Jumlah</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((product) => {
                    const qty = cart[product.id] ?? 0;
                    const rec = product.recommendation;
                    const isTarget = targetProduct === product.id;
                    return (
                      <TableRow
                        key={product.id}
                        id={`product-${product.id}`}
                        ref={
                          isTarget
                            ? (el) => {
                                highlightedRef.current = el;
                              }
                            : undefined
                        }
                        className={cn(qty > 0 && "bg-brand-red/[0.025]", isTarget && "bg-brand-red/[0.05]")}
                      >
                        <TableCell className="pl-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg" style={{ background: productBackdrop(product) }}>
                              <ProductVisual product={product} uid={`table-${product.sku}`} className="h-11" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-heading text-[13px] font-semibold text-brand-ink">{product.name}</p>
                              <p className="mt-0.5 whitespace-nowrap text-[11px] text-neutral-400">
                                {product.sku} · {product.unitSize} · {product.packaging} · isi {product.unitsPerCase}/krat
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-semibold text-brand-ink">{formatRupiah(product.price)}</TableCell>
                        <TableCell>
                          <span className={cn("font-semibold", product.stock <= 0 ? "text-rose-600" : "text-neutral-700")}>{formatNumber(product.stock)}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{formatNumber(rec.predictedDemand7d, 1)} unit</TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <span className={cn("font-heading text-sm font-bold", rec.recommendedQty > 0 ? "text-brand-red" : "text-neutral-400")}>
                              {formatNumber(rec.recommendedQty)} unit {rec.cases > 0 ? `(${rec.cases} krat)` : ""}
                            </span>
                            <ConfidenceBadge label={rec.confidenceLabel} source={rec.source} className="w-fit" />
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[280px]">
                          <p className="line-clamp-3 text-xs leading-relaxed text-neutral-500" title={rec.reason}>
                            {rec.reason}
                          </p>
                        </TableCell>
                        <TableCell className="pr-4">
                          <div className="flex items-center justify-end gap-2">
                            <div className="flex items-center rounded-xl border border-neutral-200 bg-white p-1 shadow-sm">
                              <button
                                type="button"
                                onClick={() => setQty(product.id, qty - 1)}
                                disabled={qty <= 0}
                                aria-label={`Kurangi jumlah ${product.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <Input
                                type="number"
                                min={0}
                                max={MAX_QTY_PER_ITEM}
                                value={qty === 0 ? "" : qty}
                                placeholder="0"
                                onChange={(e) => setQty(product.id, e.target.value === "" ? 0 : Number(e.target.value))}
                                aria-label={`Jumlah pesanan ${product.name}`}
                                className="h-7 w-14 border-0 bg-transparent px-1 text-center font-heading text-sm font-bold shadow-none focus-visible:ring-0"
                              />
                              <button
                                type="button"
                                onClick={() => setQty(product.id, qty + 1)}
                                disabled={qty >= MAX_QTY_PER_ITEM}
                                aria-label={`Tambah jumlah ${product.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <Button type="button" size="sm" variant="outline" className="h-9 border-brand-red/20 px-2.5 text-[11px] text-brand-red hover:bg-brand-red/5" disabled={rec.recommendedQty <= 0} onClick={() => setQty(product.id, rec.recommendedQty)}>
                              Pakai AI
                            </Button>
                          </div>
                          {qty > 0 ? <p className="mt-1.5 text-right text-[11px] font-semibold text-brand-ink">{formatRupiah(qty * product.price)}</p> : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* ── Ringkasan pesanan ─────────────────────────────────────── */}
        <aside id="ringkasan-pesanan" className="scroll-mt-24 xl:sticky xl:top-[84px] xl:self-start">
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/60 px-5 py-4">
              <div>
                <h2 className="section-title">Ringkasan Pesanan</h2>
                <p className="mt-0.5 text-[11px] text-neutral-400">{isEditMode && editOrder ? `Mengubah ${editOrder.orderNo}` : "Belum diajukan sampai Anda menekan tombol"}</p>
              </div>
              <Badge variant={selected.length > 0 ? "default" : "secondary"}>{selected.length} produk</Badge>
            </div>

            <div className="p-5">
              {selected.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="Belum ada produk dipilih"
                  description="Klik “Gunakan Rekomendasi AI” untuk mengisi jumlah yang disarankan, atau tambahkan jumlah manual pada katalog."
                  className="px-2 py-6"
                  action={
                    recProducts.length > 0 ? (
                      <Button type="button" size="sm" variant="outline" onClick={applyAllAi} className="border-brand-red/20 text-brand-red hover:bg-brand-red/5">
                        <Sparkles className="h-3.5 w-3.5" /> Gunakan Rekomendasi AI
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <ul className="scrollbar-slim -mx-1 max-h-[360px] space-y-1 overflow-y-auto px-1">
                  {selected.map(({ product, qty }) => (
                    <li key={product.id} className="rounded-xl px-1.5 py-2 transition-colors hover:bg-neutral-50">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: productBackdrop(product) }}>
                          <ProductVisual product={product} uid={`sum-${product.sku}`} className="h-10" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-brand-ink">{product.name}</p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {qty} × {formatRupiah(product.price)}
                            {qty !== product.recommendation.recommendedQty ? <span className="text-amber-600"> · disesuaikan</span> : <span className="text-emerald-600"> · sesuai AI</span>}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-bold text-brand-ink">{formatRupiah(qty * product.price)}</p>
                          <button type="button" onClick={() => removeItem(product.id)} aria-label={`Hapus ${product.name} dari pesanan`} className="ml-auto mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-neutral-400 transition-colors hover:text-rose-600">
                            <Trash2 className="h-3 w-3" /> Hapus
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 ml-[46px] rounded-lg border border-brand-red/10 bg-brand-cream/60 px-2.5 py-2">
                        <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-neutral-600">
                          <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-brand-red" />
                          <span>
                            <strong className="font-semibold text-brand-deep">Kenapa AI menyarankan ini?</strong> {stockFact(product, qty)}
                          </span>
                        </p>
                        <p className="mt-1 pl-[18px] text-[10.5px] leading-relaxed text-neutral-500 line-clamp-2" title={product.recommendation.reason}>
                          {product.recommendation.reason}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-4 space-y-2 border-t border-dashed border-neutral-200 pt-4 text-sm">
                <div className="flex items-center justify-between text-neutral-500">
                  <span>Total unit</span>
                  <span className="font-semibold text-brand-ink">{formatNumber(totalUnits)} unit</span>
                </div>
                <div className="flex items-end justify-between">
                  <span className="font-medium text-neutral-600">Total harga</span>
                  <span className="font-heading text-[24px] font-bold leading-none text-brand-red">{formatRupiah(totalPrice)}</span>
                </div>
                {selected.length > 0 ? (
                  <p className="rounded-lg bg-neutral-50 px-2.5 py-2 text-[11px] leading-relaxed text-neutral-500">
                    <strong className="text-neutral-700">{followedCount}</strong> item sesuai rekomendasi AI, <strong className="text-amber-700">{adjustedCount}</strong> item disesuaikan.
                  </p>
                ) : null}
              </div>

              {/* Tanggal pengiriman */}
              <div className="mt-4 rounded-xl border border-neutral-200 bg-white p-3.5">
                <Label htmlFor="delivery-date" className="flex items-center gap-1.5 text-[13px]">
                  <CalendarDays className="h-4 w-4 text-brand-red" /> Tanggal Pengiriman
                </Label>
                <Input
                  id="delivery-date"
                  type="date"
                  value={date}
                  min={minDate}
                  max={maxDate}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setDateError(null);
                    setFormError(null);
                  }}
                  aria-invalid={Boolean(dateError)}
                  className="mt-2"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    { value: addDays(today, 1), label: "Besok" },
                    { value: addDays(today, 2), label: "+2 hari" },
                    { value: addDays(today, 3), label: "+3 hari" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setDate(opt.value);
                        setDateError(null);
                      }}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        date === opt.value ? "border-brand-red bg-brand-red text-white" : "border-neutral-200 bg-white text-neutral-500 hover:border-brand-red/30 hover:text-brand-red"
                      )}
                    >
                      {opt.label} · {formatDateId(opt.value).split(" ").slice(0, 2).join(" ")}
                    </button>
                  ))}
                </div>
                {date && date >= minDate && date <= maxDate ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
                    Dikirim <strong className="text-neutral-700">{formatDateId(date, { withDay: true, long: true })}</strong>
                  </p>
                ) : null}
                <p className="mt-1 text-[10px] leading-relaxed text-neutral-400">
                  Minimal H+1 dari hari ini ({formatDateId(minDate, { long: true })}) sesuai lead time distribusi.
                </p>
                {dateError ? (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium text-rose-600">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {dateError}
                  </p>
                ) : null}
              </div>

              {formError ? (
                <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {formError}
                </div>
              ) : null}

              {/* Tombol aksi */}
              <div className="mt-4 space-y-2">
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    if (isEditMode && !editIsDraft) void saveEditChanges();
                    else void openConfirmation();
                  }}
                  disabled={primaryDisabled || editLocked}
                >
                  {submitting === "edit" || submitting === "confirm" ? <Loader2 className="h-4 w-4 animate-spin" /> : primaryIcon}
                  {submitting === "edit" || submitting === "confirm" ? "Memproses…" : primaryLabel}
                </Button>
                {!isEditMode || editIsDraft ? (
                  <Button type="button" size="lg" variant="outline" className="w-full" onClick={() => void saveDraft()} disabled={primaryDisabled || editLocked}>
                    {submitting === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
                    {submitting === "draft" ? "Menyimpan…" : "Simpan Draft"}
                  </Button>
                ) : (
                  <Button type="button" size="lg" variant="outline" className="w-full" asChild>
                    <Link href={`/retailer/orders?order=${editOrder?.id ?? ""}`}>
                      <ArrowLeft className="h-4 w-4" /> Batal & Kembali
                    </Link>
                  </Button>
                )}
              </div>

              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Rekomendasi AI bersifat saran. Anda dapat mengubah jumlah sebelum mengajukan pesanan; perubahan tercatat untuk analisis adopsi AI.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Bilah ringkas untuk mobile/tablet */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/5 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.15)] backdrop-blur-xl xl:hidden">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-neutral-400">{selected.length} produk · {formatNumber(totalUnits)} unit</p>
            <p className="truncate font-heading text-lg font-bold leading-tight text-brand-red">{formatRupiah(totalPrice)}</p>
          </div>
          <Button type="button" size="sm" asChild className="shrink-0">
            <a href="#ringkasan-pesanan">
              Lihat Ringkasan <ChevronUp className="h-3.5 w-3.5" />
            </a>
          </Button>
        </div>
      </div>

      {/* Modal konfirmasi pengajuan */}
      <Dialog open={confirmOpen} onOpenChange={(open) => !submitting && setConfirmOpen(open)}>
        <DialogContent className="max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Konfirmasi Pengajuan Pesanan</DialogTitle>
            <DialogDescription>
              Periksa kembali produk, jumlah, dan tanggal pengiriman. Pesanan yang sudah diajukan akan ditinjau oleh admin distributor.
            </DialogDescription>
          </DialogHeader>

          <div className="scrollbar-slim max-h-[280px] overflow-y-auto rounded-xl border border-neutral-100">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Produk</TableHead>
                  <TableHead className="text-center">Jumlah</TableHead>
                  <TableHead className="pr-4 text-right">Subtotal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selected.map(({ product, qty }) => (
                  <TableRow key={product.id} className="hover:bg-transparent">
                    <TableCell className="pl-4">
                      <p className="text-[13px] font-semibold text-brand-ink">{product.name}</p>
                      <p className="text-[11px] text-neutral-400">
                        {product.unitSize} · {formatRupiah(product.price)}/unit
                        {qty !== product.recommendation.recommendedQty ? <span className="text-amber-600"> · AI: {product.recommendation.recommendedQty}</span> : <span className="text-emerald-600"> · sesuai AI</span>}
                      </p>
                      <p className="mt-1.5 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-neutral-500">
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-brand-red" />
                        <span>{stockFact(product, qty)}</span>
                      </p>
                    </TableCell>
                    <TableCell className="text-center font-semibold">{formatNumber(qty)}</TableCell>
                    <TableCell className="pr-4 text-right font-semibold text-brand-ink">{formatRupiah(qty * product.price)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-3 rounded-xl bg-neutral-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[11px] text-neutral-400">Tanggal pengiriman diminta</p>
              <p className="mt-0.5 font-semibold text-brand-ink">{formatDateId(date, { withDay: true, long: true })}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] text-neutral-400">Total ({selected.length} produk · {formatNumber(totalUnits)} unit)</p>
              <p className="mt-0.5 font-heading text-xl font-bold text-brand-red">{formatRupiah(totalPrice)}</p>
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-200 pt-3 text-[11px] text-neutral-500">
              <span>
                <strong className="text-emerald-700">{followedCount}</strong> item sesuai rekomendasi AI
              </span>
              <span>
                <strong className="text-amber-700">{adjustedCount}</strong> item disesuaikan
              </span>
              <SourceBadge source={allFallback ? "fallback" : "model"} className="ml-auto" />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting === "confirm"}>
              Periksa Kembali
            </Button>
            <Button type="button" onClick={() => void confirmSubmit()} disabled={submitting === "confirm"}>
              {submitting === "confirm" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting === "confirm" ? "Mengajukan…" : "Ya, Ajukan Pesanan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
