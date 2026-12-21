"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  Store,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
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
import { AREAS, RETAILER_TYPES, type RetailerType } from "@/lib/constants";
import { formatDateId } from "@/lib/date";
import { formatNumber, retailerTypeLabel } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";

interface RetailerRow {
  id: string;
  code: string;
  name: string;
  type: string;
  city: string;
  area: string;
  addressLabel: string;
  isActive: boolean;
  createdAt: string;
  ordersCount: number;
  salesLogsCount: number;
  accounts: Array<{ id: string; name: string; email: string; isActive: boolean }>;
}

interface RetailersResponse {
  retailers: RetailerRow[];
}

interface FormState {
  name: string;
  type: RetailerType;
  city: string;
  area: string;
  addressLabel: string;
  accountName: string;
  accountEmail: string;
  accountPassword: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  type: "warung",
  city: "",
  area: "Denpasar",
  addressLabel: "",
  accountName: "",
  accountEmail: "",
  accountPassword: "",
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AdminRetailersPage() {
  const { data, error, loading, refetch } = useApi<RetailersResponse>("/api/admin/retailers");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [areaFilter, setAreaFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RetailerRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<RetailerRow | null>(null);

  const retailers = useMemo(() => data?.retailers ?? [], [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return retailers.filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (areaFilter !== "all" && r.area !== areaFilter) return false;
      if (statusFilter === "active" && !r.isActive) return false;
      if (statusFilter === "inactive" && r.isActive) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.addressLabel.toLowerCase().includes(q) ||
        r.accounts.some((a) => `${a.name} ${a.email}`.toLowerCase().includes(q))
      );
    });
  }, [retailers, search, typeFilter, areaFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      total: retailers.length,
      active: retailers.filter((r) => r.isActive).length,
      inactive: retailers.filter((r) => !r.isActive).length,
      accounts: retailers.reduce((s, r) => s + r.accounts.length, 0),
    }),
    [retailers]
  );

  const hasFilter = Boolean(search.trim() || typeFilter !== "all" || areaFilter !== "all" || statusFilter !== "all");

  function resetFilters() {
    setSearch("");
    setTypeFilter("all");
    setAreaFilter("all");
    setStatusFilter("all");
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormOpen(true);
  }

  function openEdit(r: RetailerRow) {
    setEditing(r);
    setForm({
      name: r.name,
      type: (RETAILER_TYPES as readonly string[]).includes(r.type) ? (r.type as RetailerType) : "warung",
      city: r.city,
      area: r.area,
      addressLabel: r.addressLabel,
      accountName: "",
      accountEmail: "",
      accountPassword: "",
    });
    setFormErrors({});
    setFormOpen(true);
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    if (form.name.trim().length < 3) errors.name = "Nama retailer minimal 3 karakter.";
    if (form.city.trim().length < 2) errors.city = "Nama kota minimal 2 karakter.";
    if (form.addressLabel.trim().length < 3) errors.addressLabel = "Label alamat minimal 3 karakter.";
    if (!editing) {
      const wantsAccount = Boolean(form.accountName.trim() || form.accountEmail.trim() || form.accountPassword);
      if (wantsAccount) {
        if (form.accountName.trim().length < 2) errors.accountName = "Nama pemilik akun minimal 2 karakter.";
        if (!emailRegex.test(form.accountEmail.trim())) errors.accountEmail = "Format email akun tidak valid.";
        if (form.accountPassword.length < 8) errors.accountPassword = "Password akun minimal 8 karakter.";
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!validateForm()) return;
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/admin/retailers/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: form.name.trim(),
            type: form.type,
            city: form.city.trim(),
            area: form.area,
            addressLabel: form.addressLabel.trim(),
          }),
        });
        toast.success(`Data retailer ${form.name.trim()} berhasil diperbarui.`);
      } else {
        const payload: Record<string, unknown> = {
          name: form.name.trim(),
          type: form.type,
          city: form.city.trim(),
          area: form.area,
          addressLabel: form.addressLabel.trim(),
        };
        if (form.accountEmail.trim()) {
          payload.accountName = form.accountName.trim();
          payload.accountEmail = form.accountEmail.trim().toLowerCase();
          payload.accountPassword = form.accountPassword;
        }
        const res = await apiRequest<{ retailer: RetailerRow }>("/api/admin/retailers", { method: "POST", body: JSON.stringify(payload) });
        toast.success(
          form.accountEmail.trim()
            ? `Retailer ${res.retailer.name} (${res.retailer.code}) dibuat beserta akun login ${form.accountEmail.trim().toLowerCase()}.`
            : `Retailer ${res.retailer.name} (${res.retailer.code}) berhasil ditambahkan.`
        );
      }
      setFormOpen(false);
      await refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan retailer.";
      setFormErrors({ _form: message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle() {
    if (!toggleTarget) return;
    const r = toggleTarget;
    if (r.isActive) {
      await apiRequest(`/api/admin/retailers/${r.id}`, { method: "DELETE" });
      toast.success(`${r.name} dinonaktifkan. Akun login retailer ikut dinonaktifkan; riwayat tetap tersimpan.`);
    } else {
      await apiRequest(`/api/admin/retailers/${r.id}`, { method: "PATCH", body: JSON.stringify({ isActive: true }) });
      toast.success(`${r.name} diaktifkan kembali.`);
    }
    setToggleTarget(null);
    await refetch();
  }

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Kelola Retailer" description="Tambah, ubah, dan nonaktifkan data retailer mitra distribusi." />
        <SkeletonTable rows={8} cols={6} />
      </div>
    );
  }
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;

  return (
    <div>
      <PageHeader
        title="Kelola Retailer"
        description="Tambah retailer baru, perbarui data master, atau nonaktifkan retailer tanpa menghapus riwayat pesanan dan penjualannya."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Tambah Retailer
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Retailer" value={formatNumber(stats.total)} hint="Seluruh retailer terdaftar" icon={Store} tone="red" />
        <StatCard label="Retailer Aktif" value={formatNumber(stats.active)} hint="Dapat memesan & mengakses portal" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Retailer Nonaktif" value={formatNumber(stats.inactive)} hint="Tidak dapat login, data tetap tersimpan" icon={Power} tone="neutral" />
        <StatCard label="Akun Login Retailer" value={formatNumber(stats.accounts)} hint="Akun yang terhubung ke data toko" icon={Users} tone="sky" />
      </section>

      <div className="surface-card mt-5 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, kode, kota, atau email akun…" className="pl-10" aria-label="Cari retailer" />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger aria-label="Filter tipe">
              <SelectValue placeholder="Semua tipe" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua tipe</SelectItem>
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
          Menampilkan <strong className="text-neutral-600">{filtered.length}</strong> dari {retailers.length} retailer.
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card mt-5">
          <EmptyState
            icon={Search}
            title="Tidak ada retailer yang cocok"
            description="Ubah kata kunci atau filter untuk menemukan retailer. Anda juga dapat menambahkan retailer baru."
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
                  <TableHead className="pl-5">Kode</TableHead>
                  <TableHead>Retailer</TableHead>
                  <TableHead>Tipe</TableHead>
                  <TableHead>Wilayah</TableHead>
                  <TableHead>Akun Login</TableHead>
                  <TableHead className="text-right">Pesanan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id} className={cn(!r.isActive && "bg-neutral-50/70")}>
                    <TableCell className="pl-5 font-heading text-xs font-bold text-brand-ink">{r.code}</TableCell>
                    <TableCell>
                      <p className={cn("text-[13px] font-semibold", r.isActive ? "text-brand-ink" : "text-neutral-400")}>{r.name}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-400">
                        <MapPin className="h-3 w-3 shrink-0" /> {r.addressLabel}, {r.city}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{retailerTypeLabel(r.type)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{r.area}</TableCell>
                    <TableCell>
                      {r.accounts.length > 0 ? (
                        r.accounts.map((a) => (
                          <p key={a.id} className="flex items-center gap-1 text-[11px] text-neutral-500">
                            <Mail className="h-3 w-3 shrink-0 text-neutral-400" /> {a.email}
                          </p>
                        ))
                      ) : (
                        <span className="text-[11px] text-neutral-400">Belum ada akun</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-brand-ink">{formatNumber(r.ordersCount)}</TableCell>
                    <TableCell>
                      <Badge variant={r.isActive ? "success" : "secondary"}>{r.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    </TableCell>
                    <TableCell className="pr-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button type="button" size="iconSm" variant="outline" onClick={() => openEdit(r)} aria-label={`Ubah ${r.name}`} title="Ubah data">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="iconSm"
                          variant="outline"
                          onClick={() => setToggleTarget(r)}
                          aria-label={r.isActive ? `Nonaktifkan ${r.name}` : `Aktifkan ${r.name}`}
                          title={r.isActive ? "Nonaktifkan" : "Aktifkan"}
                          className={r.isActive ? "border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"}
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
            {filtered.map((r) => (
              <li key={r.id} className={cn("rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card", !r.isActive && "bg-neutral-50/70")}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-heading text-sm font-bold text-brand-ink">{r.name}</p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {r.code} · {retailerTypeLabel(r.type)} · {r.area}
                    </p>
                  </div>
                  <Badge variant={r.isActive ? "success" : "secondary"}>{r.isActive ? "Aktif" : "Nonaktif"}</Badge>
                </div>
                <p className="mt-2.5 flex items-start gap-1.5 text-xs text-neutral-500">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" /> {r.addressLabel}, {r.city}
                </p>
                <div className="mt-2.5 rounded-lg bg-neutral-50 px-3 py-2 text-[11px] text-neutral-500">
                  {r.accounts.length > 0 ? r.accounts.map((a) => <p key={a.id}>{a.email}</p>) : "Belum ada akun login"}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-400">{formatNumber(r.ordersCount)} pesanan · terdaftar {formatDateId(r.createdAt.slice(0, 10))}</span>
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" variant="outline" onClick={() => openEdit(r)}>
                      <Pencil className="h-3.5 w-3.5" /> Ubah
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setToggleTarget(r)}
                      className={r.isActive ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"}
                    >
                      <Power className="h-3.5 w-3.5" /> {r.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Modal tambah / ubah */}
      <Dialog open={formOpen} onOpenChange={(open) => !saving && setFormOpen(open)}>
        <DialogContent className="max-w-[580px]">
          <DialogHeader>
            <DialogTitle>{editing ? `Ubah Retailer ${editing.code}` : "Tambah Retailer Baru"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Perbarui data master retailer. Perubahan berlaku untuk pesanan dan laporan berikutnya."
                : "Lengkapi data master retailer. Anda dapat sekaligus membuat akun login agar retailer bisa masuk ke portal."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4" noValidate>
            {formErrors._form ? (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {formErrors._form}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="r-name">Nama Retailer</Label>
              <Input id="r-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Contoh: Warung Segar Bersama" aria-invalid={Boolean(formErrors.name)} maxLength={90} />
              {formErrors.name ? <p className="text-[11px] font-medium text-rose-600">{formErrors.name}</p> : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="r-type">Tipe Retailer</Label>
                <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v as RetailerType }))}>
                  <SelectTrigger id="r-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RETAILER_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {retailerTypeLabel(t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-area">Wilayah Distribusi</Label>
                <Select value={form.area} onValueChange={(v) => setForm((f) => ({ ...f, area: v }))}>
                  <SelectTrigger id="r-area">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AREAS.map((a) => (
                      <SelectItem key={a} value={a}>
                        {a}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="r-city">Kota / Kabupaten</Label>
                <Input id="r-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder="Contoh: Kota Denpasar" aria-invalid={Boolean(formErrors.city)} maxLength={60} />
                {formErrors.city ? <p className="text-[11px] font-medium text-rose-600">{formErrors.city}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-address">Label Alamat (fiktif)</Label>
                <Input id="r-address" value={form.addressLabel} onChange={(e) => setForm((f) => ({ ...f, addressLabel: e.target.value }))} placeholder="Contoh: Blok A No. 12, Denpasar Selatan" aria-invalid={Boolean(formErrors.addressLabel)} maxLength={140} />
                {formErrors.addressLabel ? <p className="text-[11px] font-medium text-rose-600">{formErrors.addressLabel}</p> : null}
              </div>
            </div>

            {!editing ? (
              <div className="rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/60 p-4">
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-brand-red shadow-sm">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-brand-ink">Akun login retailer (opsional)</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-400">
                      Isi ketiga kolom untuk membuat akun yang dapat masuk ke portal. Kosongkan bila retailer belum membutuhkan akses login.
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="r-acc-name">Nama Pemilik / Pengelola</Label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      <Input id="r-acc-name" value={form.accountName} onChange={(e) => setForm((f) => ({ ...f, accountName: e.target.value }))} placeholder="Nama fiktif" className="pl-9" aria-invalid={Boolean(formErrors.accountName)} maxLength={80} />
                    </div>
                    {formErrors.accountName ? <p className="text-[11px] font-medium text-rose-600">{formErrors.accountName}</p> : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="r-acc-email">Email Login</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      <Input id="r-acc-email" type="email" value={form.accountEmail} onChange={(e) => setForm((f) => ({ ...f, accountEmail: e.target.value }))} placeholder="nama@demo.shelfready.id" className="pl-9" aria-invalid={Boolean(formErrors.accountEmail)} maxLength={120} />
                    </div>
                    {formErrors.accountEmail ? <p className="text-[11px] font-medium text-rose-600">{formErrors.accountEmail}</p> : null}
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="r-acc-pass">Password Awal</Label>
                    <Input id="r-acc-pass" type="password" value={form.accountPassword} onChange={(e) => setForm((f) => ({ ...f, accountPassword: e.target.value }))} placeholder="Minimal 8 karakter" aria-invalid={Boolean(formErrors.accountPassword)} autoComplete="new-password" maxLength={100} />
                    {formErrors.accountPassword ? <p className="text-[11px] font-medium text-rose-600">{formErrors.accountPassword}</p> : <p className="text-[11px] text-neutral-400">Password di-hash dengan bcrypt sebelum disimpan.</p>}
                  </div>
                </div>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {saving ? "Menyimpan…" : editing ? "Simpan Perubahan" : "Tambah Retailer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi aktif/nonaktif */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => !open && setToggleTarget(null)}
        title={toggleTarget?.isActive ? `Nonaktifkan ${toggleTarget?.name}?` : `Aktifkan kembali ${toggleTarget?.name}?`}
        description={
          toggleTarget?.isActive
            ? "Retailer tidak akan bisa login dan tidak muncul sebagai mitra aktif. Riwayat pesanan, penjualan, dan akun tetap tersimpan dan dapat diaktifkan kembali kapan saja."
            : "Retailer dan akun login terkait akan aktif kembali sehingga dapat mengakses portal dan memesan produk."
        }
        confirmLabel={toggleTarget?.isActive ? "Ya, Nonaktifkan" : "Ya, Aktifkan"}
        variant={toggleTarget?.isActive ? "destructive" : "success"}
        onConfirm={handleToggle}
      />

      <p className="mt-6 flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-400">
        {stats.inactive > 0 ? <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
        Penghapusan bersifat nonaktif (soft delete) agar integritas data historis pesanan, penjualan, dan evaluasi model tetap terjaga.
      </p>
    </div>
  );
}
