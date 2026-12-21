"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { ProductVisual, productBackdrop } from "@/components/product/product-visual";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SkeletonTable } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_LABEL, PRODUCT_CATEGORIES, type ProductCategory } from "@/lib/constants";
import { formatNumber, formatRupiah } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";

interface ProductRow {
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
  isActive: boolean;
  createdAt: string;
  orderItemsCount: number;
  salesLogsCount: number;
}

interface ProductsResponse {
  products: ProductRow[];
}

interface FormState {
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  packaging: "botol" | "kaleng";
  unitSize: string;
  unitsPerCase: string;
  price: string;
  accent: string;
  description: string;
}

const EMPTY_FORM: FormState = {
  sku: "",
  name: "",
  brand: "Coca-Cola",
  category: "cola",
  packaging: "botol",
  unitSize: "390 ml",
  unitsPerCase: "24",
  price: "5500",
  accent: "#F40009",
  description: "",
};

const ACCENT_PRESETS = ["#F40009", "#171717", "#0E9F6E", "#E11D48", "#F97316", "#0EA5E9"];

export default function AdminProductsPage() {
  const { data, error, loading, refetch } = useApi<ProductsResponse>("/api/admin/products");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<ProductRow | null>(null);

  const products = useMemo(() => data?.products ?? [], [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (statusFilter === "active" && !p.isActive) return false;
      if (statusFilter === "inactive" && p.isActive) return false;
      if (!q) return true;
      return `${p.name} ${p.sku} ${p.brand} ${p.unitSize}`.toLowerCase().includes(q);
    });
  }, [products, search, categoryFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      total: products.length,
      active: products.filter((p) => p.isActive).length,
      inactive: products.filter((p) => !p.isActive).length,
      categories: new Set(products.map((p) => p.category)).size,
    }),
    [products]
  );

  const hasFilter = Boolean(search.trim() || categoryFilter !== "all" || statusFilter !== "all");
  function resetFilters() {
    setSearch("");
    setCategoryFilter("all");
    setStatusFilter("all");
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormOpen(true);
  }

  function openEdit(p: ProductRow) {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      category: (PRODUCT_CATEGORIES as readonly string[]).includes(p.category) ? (p.category as ProductCategory) : "cola",
      packaging: p.packaging === "kaleng" ? "kaleng" : "botol",
      unitSize: p.unitSize,
      unitsPerCase: String(p.unitsPerCase),
      price: String(p.price),
      accent: p.accent,
      description: p.description,
    });
    setFormErrors({});
    setFormOpen(true);
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    const sku = form.sku.trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,24}$/.test(sku)) errors.sku = "SKU 3–24 karakter, hanya huruf, angka, dan tanda hubung.";
    if (form.name.trim().length < 2) errors.name = "Nama produk minimal 2 karakter.";
    if (form.brand.trim().length < 2) errors.brand = "Nama merek minimal 2 karakter.";
    if (form.unitSize.trim().length < 2) errors.unitSize = "Ukuran kemasan minimal 2 karakter.";
    const upc = Number(form.unitsPerCase);
    if (!Number.isInteger(upc) || upc < 1 || upc > 120) errors.unitsPerCase = "Isi per krat harus bilangan bulat 1–120.";
    const price = Number(form.price);
    if (!Number.isInteger(price) || price < 500 || price > 10_000_000) errors.price = "Harga harus bilangan bulat Rp500 – Rp10.000.000.";
    if (!/^#[0-9A-Fa-f]{6}$/.test(form.accent)) errors.accent = "Warna aksen harus berformat hex (#RRGGBB).";
    if (form.description.length > 200) errors.description = "Deskripsi maksimal 200 karakter.";
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !validateForm()) return;
    setSaving(true);
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        brand: form.brand.trim(),
        category: form.category,
        packaging: form.packaging,
        unitSize: form.unitSize.trim(),
        unitsPerCase: Number(form.unitsPerCase),
        price: Number(form.price),
        accent: form.accent.toUpperCase(),
        description: form.description.trim(),
      };
      if (editing) {
        await apiRequest(`/api/admin/products/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast.success(`Produk ${payload.name} (${payload.sku}) berhasil diperbarui.`);
      } else {
        const res = await apiRequest<{ product: ProductRow }>("/api/admin/products", { method: "POST", body: JSON.stringify(payload) });
        toast.success(`Produk ${res.product.name} (${res.product.sku}) ditambahkan ke katalog.`);
      }
      setFormOpen(false);
      await refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan produk.";
      setFormErrors({ _form: message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle() {
    if (!toggleTarget) return;
    const p = toggleTarget;
    if (p.isActive) {
      await apiRequest(`/api/admin/products/${p.id}`, { method: "DELETE" });
      toast.success(`${p.name} (${p.sku}) dinonaktifkan dari katalog. Histori penjualan & pesanan tetap tersimpan.`);
    } else {
      await apiRequest(`/api/admin/products/${p.id}`, { method: "PATCH", body: JSON.stringify({ isActive: true }) });
      toast.success(`${p.name} (${p.sku}) aktif kembali di katalog retailer.`);
    }
    setToggleTarget(null);
    await refetch();
  }

  const previewProduct = {
    sku: form.sku || "PREVIEW",
    name: form.name || "Nama Produk",
    brand: form.brand || "Merek",
    category: form.category,
    packaging: form.packaging,
    unitSize: form.unitSize || "390 ml",
    accent: /^#[0-9A-Fa-f]{6}$/.test(form.accent) ? form.accent : "#F40009",
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Kelola Produk" description="Tambah, ubah, dan nonaktifkan SKU produk yang tersedia bagi retailer." />
        <SkeletonTable rows={8} cols={6} />
      </div>
    );
  }
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;

  return (
    <div>
      <PageHeader
        title="Kelola Produk"
        description="Kelola 12 SKU (dan produk baru) yang tampil di katalog retailer: harga, ukuran kemasan, isi per krat, dan status aktif."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Tambah Produk
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total SKU" value={formatNumber(stats.total)} hint="Seluruh produk terdaftar" icon={Boxes} tone="red" />
        <StatCard label="Produk Aktif" value={formatNumber(stats.active)} hint="Tampil di katalog & rekomendasi AI" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Produk Nonaktif" value={formatNumber(stats.inactive)} hint="Tidak dapat dipesan, histori tetap ada" icon={Power} tone="neutral" />
        <StatCard label="Kategori Produk" value={formatNumber(stats.categories)} hint="Cola, Sprite, Fanta, Air Mineral" icon={Layers} tone="sky" />
      </section>

      <div className="surface-card mt-5 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama produk, SKU, merek, atau ukuran…" className="pl-10" aria-label="Cari produk" />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger aria-label="Filter kategori">
              <SelectValue placeholder="Semua kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua kategori</SelectItem>
              {PRODUCT_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Filter status">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="active">Aktif</SelectItem>
              <SelectItem value="inactive">Nonaktif</SelectItem>
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" onClick={resetFilters} disabled={!hasFilter}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        </div>
        <p className="mt-2.5 text-[11px] text-neutral-400">
          Menampilkan <strong className="text-neutral-600">{filtered.length}</strong> dari {products.length} produk.
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card mt-5">
          <EmptyState
            icon={Tag}
            title="Tidak ada produk yang cocok"
            description="Ubah kata kunci atau filter, atau tambahkan produk baru ke katalog."
            action={
              <Button size="sm" variant="outline" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset filter
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="surface-card mt-5 hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Produk</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Kemasan</TableHead>
                  <TableHead className="text-right">Isi / Krat</TableHead>
                  <TableHead className="text-right">Harga</TableHead>
                  <TableHead className="text-right">Dipakai</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow key={p.id} className={cn(!p.isActive && "bg-neutral-50/70")}>
                    <TableCell className="pl-5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg" style={{ background: productBackdrop(p) }}>
                          <ProductVisual product={p} uid={`ap-${p.sku}`} className="h-11" />
                        </div>
                        <div>
                          <p className={cn("text-[13px] font-semibold", p.isActive ? "text-brand-ink" : "text-neutral-400")}>{p.name}</p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {p.sku} · {p.brand}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{CATEGORY_LABEL[p.category as ProductCategory] ?? p.category}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs capitalize">
                      {p.packaging} · {p.unitSize}
                    </TableCell>
                    <TableCell className="text-right text-xs">{p.unitsPerCase} unit</TableCell>
                    <TableCell className="whitespace-nowrap text-right text-[13px] font-semibold text-brand-ink">{formatRupiah(p.price)}</TableCell>
                    <TableCell className="text-right text-[11px] text-neutral-500">
                      {formatNumber(p.orderItemsCount)} item pesanan
                      <br />
                      {formatNumber(p.salesLogsCount)} log penjualan
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? "success" : "secondary"}>{p.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    </TableCell>
                    <TableCell className="pr-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button type="button" size="iconSm" variant="outline" onClick={() => openEdit(p)} aria-label={`Ubah ${p.name}`} title="Ubah produk">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="iconSm"
                          variant="outline"
                          onClick={() => setToggleTarget(p)}
                          aria-label={p.isActive ? `Nonaktifkan ${p.name}` : `Aktifkan ${p.name}`}
                          title={p.isActive ? "Nonaktifkan" : "Aktifkan"}
                          className={p.isActive ? "border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="mt-5 space-y-3 md:hidden">
            {filtered.map((p) => (
              <li key={p.id} className={cn("rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card", !p.isActive && "bg-neutral-50/70")}>
                <div className="flex items-start gap-3">
                  <div className="flex h-14 w-12 shrink-0 items-center justify-center rounded-xl" style={{ background: productBackdrop(p) }}>
                    <ProductVisual product={p} uid={`apm-${p.sku}`} className="h-[52px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn("text-[13px] font-semibold", p.isActive ? "text-brand-ink" : "text-neutral-400")}>{p.name}</p>
                      <Badge variant={p.isActive ? "success" : "secondary"}>{p.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {p.sku} · {p.brand} · {CATEGORY_LABEL[p.category as ProductCategory] ?? p.category}
                    </p>
                    <p className="mt-1.5 text-xs text-neutral-500">
                      {p.packaging} {p.unitSize} · isi {p.unitsPerCase}/krat
                    </p>
                    <p className="mt-1 font-heading text-sm font-bold text-brand-ink">{formatRupiah(p.price)}</p>
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-1.5">
                  <Button type="button" size="sm" variant="outline" onClick={() => openEdit(p)}>
                    <Pencil className="h-3.5 w-3.5" /> Ubah
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setToggleTarget(p)} className={p.isActive ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"}>
                    <Power className="h-3.5 w-3.5" /> {p.isActive ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Modal tambah / ubah produk */}
      <Dialog open={formOpen} onOpenChange={(open) => !saving && setFormOpen(open)}>
        <DialogContent className="max-w-[700px] sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle>{editing ? `Ubah Produk ${editing.sku}` : "Tambah Produk Baru"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Perubahan harga dan isi per kemasan langsung dipakai pada pesanan & rekomendasi berikutnya."
                : "Produk baru langsung tampil di katalog retailer. Pelatihan ulang model disarankan setelah menambah SKU baru."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4" noValidate>
            {formErrors._form ? (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {formErrors._form}
              </p>
            ) : null}

            <div className="flex flex-col gap-4 sm:flex-row">
              {/* Pratinjau visual produk */}
              <div className="flex w-full shrink-0 flex-col items-center justify-center rounded-2xl border border-neutral-100 p-3 sm:w-[150px]" style={{ background: productBackdrop(previewProduct) }}>
                <div className="h-[150px]">
                  <ProductVisual product={previewProduct} uid="product-form-preview" className="h-full" />
                </div>
                <p className="mt-2 text-center text-[10px] text-neutral-400">Pratinjau tampilan katalog</p>
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-sku">SKU</Label>
                    <Input id="p-sku" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))} placeholder="CC-ORG-390B" aria-invalid={Boolean(formErrors.sku)} maxLength={24} />
                    {formErrors.sku ? <p className="text-[11px] font-medium text-rose-600">{formErrors.sku}</p> : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-brand">Merek</Label>
                    <Input id="p-brand" value={form.brand} onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} placeholder="Coca-Cola" aria-invalid={Boolean(formErrors.brand)} maxLength={60} />
                    {formErrors.brand ? <p className="text-[11px] font-medium text-rose-600">{formErrors.brand}</p> : null}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="p-name">Nama Produk</Label>
                  <Input id="p-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Coca-Cola Original" aria-invalid={Boolean(formErrors.name)} maxLength={80} />
                  {formErrors.name ? <p className="text-[11px] font-medium text-rose-600">{formErrors.name}</p> : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-category">Kategori</Label>
                    <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v as ProductCategory }))}>
                      <SelectTrigger id="p-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRODUCT_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {CATEGORY_LABEL[c]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-packaging">Kemasan</Label>
                    <Select value={form.packaging} onValueChange={(v) => setForm((f) => ({ ...f, packaging: v as "botol" | "kaleng" }))}>
                      <SelectTrigger id="p-packaging">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="botol">Botol</SelectItem>
                        <SelectItem value="kaleng">Kaleng</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="p-size">Ukuran Kemasan</Label>
                <Input id="p-size" value={form.unitSize} onChange={(e) => setForm((f) => ({ ...f, unitSize: e.target.value }))} placeholder="390 ml" aria-invalid={Boolean(formErrors.unitSize)} maxLength={20} />
                {formErrors.unitSize ? <p className="text-[11px] font-medium text-rose-600">{formErrors.unitSize}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-upc">Isi per Krat</Label>
                <Input id="p-upc" type="number" min={1} max={120} step={1} value={form.unitsPerCase} onChange={(e) => setForm((f) => ({ ...f, unitsPerCase: e.target.value }))} aria-invalid={Boolean(formErrors.unitsPerCase)} />
                {formErrors.unitsPerCase ? <p className="text-[11px] font-medium text-rose-600">{formErrors.unitsPerCase}</p> : null}
              </div>
              <div className="space-y-1.5 sm:col-span-2 xl:col-span-2">
                <Label htmlFor="p-price">Harga per Unit (Rp)</Label>
                <Input id="p-price" type="number" min={500} max={10000000} step={100} value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} aria-invalid={Boolean(formErrors.price)} />
                {formErrors.price ? <p className="text-[11px] font-medium text-rose-600">{formErrors.price}</p> : <p className="text-[11px] text-neutral-400">{Number.isFinite(Number(form.price)) ? formatRupiah(Number(form.price)) : "Masukkan harga dalam Rupiah."}</p>}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
              <div className="space-y-1.5">
                <Label htmlFor="p-accent">Warna Aksen</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="p-accent"
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(form.accent) ? form.accent : "#F40009"}
                    onChange={(e) => setForm((f) => ({ ...f, accent: e.target.value.toUpperCase() }))}
                    className="h-11 w-12 cursor-pointer rounded-xl border border-neutral-200 bg-white p-1"
                    aria-label="Pilih warna aksen"
                  />
                  <Input value={form.accent} onChange={(e) => setForm((f) => ({ ...f, accent: e.target.value.toUpperCase() }))} className="w-[104px] font-mono text-xs uppercase" maxLength={7} aria-label="Kode warna hex" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, accent: c }))}
                      aria-label={`Pilih warna ${c}`}
                      className={cn("h-5 w-5 rounded-full border-2 transition-transform hover:scale-110", form.accent.toUpperCase() === c ? "border-neutral-900" : "border-white shadow")}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-desc">Deskripsi Singkat</Label>
                <Textarea id="p-desc" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Deskripsi singkat produk (maks. 200 karakter)" maxLength={200} className="min-h-[84px]" />
                <p className="text-[11px] text-neutral-400">{form.description.length}/200 karakter · {formErrors.accent ? <span className="font-medium text-rose-600">{formErrors.accent}</span> : "Tampil di kartu produk katalog."}</p>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {saving ? "Menyimpan…" : editing ? "Simpan Perubahan" : "Tambah Produk"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => !open && setToggleTarget(null)}
        title={toggleTarget?.isActive ? `Nonaktifkan ${toggleTarget?.name} (${toggleTarget?.sku})?` : `Aktifkan kembali ${toggleTarget?.name}?`}
        description={
          toggleTarget?.isActive
            ? "Produk hilang dari katalog dan rekomendasi AI retailer. Pesanan lama, histori penjualan, dan data pelatihan model tetap tersimpan."
            : "Produk akan kembali tampil di katalog retailer dan dapat dipesan. Rekomendasi AI untuk produk ini dihitung dari histori yang ada."
        }
        confirmLabel={toggleTarget?.isActive ? "Ya, Nonaktifkan" : "Ya, Aktifkan"}
        variant={toggleTarget?.isActive ? "destructive" : "success"}
        onConfirm={handleToggle}
      />
    </div>
  );
}
