import { CATEGORY_LABEL, RETAILER_TYPE_LABEL, STATUS_META, type OrderStatus, type ProductCategory, type RetailerType } from "./constants";
import { formatDateId } from "./date";

/** Format Rupiah tanpa spasi: 12500 → "Rp12.500". */
export function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "Rp0";
  const rounded = Math.round(Number(value));
  const sign = rounded < 0 ? "-" : "";
  return `${sign}Rp${new Intl.NumberFormat("id-ID").format(Math.abs(rounded))}`;
}

/** Format angka ribuan: 175200 → "175.200". */
export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "0";
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

/** Format ringkas: 175200 → "175,2 rb". */
export function formatCompact(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  if (Math.abs(n) >= 1_000_000) return `${formatNumber(n / 1_000_000, 1)} jt`;
  if (Math.abs(n) >= 1_000) return `${formatNumber(n / 1_000, 1)} rb`;
  return formatNumber(n);
}

/** Rasio (0.123) → "12,3%". */
export function formatPercent(ratio: number | null | undefined, digits = 1): string {
  const n = Number(ratio ?? 0);
  return `${formatNumber(n * 100, digits)}%`;
}

/** Nilai yang sudah dalam satuan persen (12.3) → "12,3%". */
export function formatPercentValue(points: number | null | undefined, digits = 1): string {
  const n = Number(points ?? 0);
  return `${formatNumber(n, digits)}%`;
}

/** 1.250 unit → "1.250 unit"; kaleng/botol tidak dibedakan. */
export function formatUnits(value: number | null | undefined, unit = "unit"): string {
  return `${formatNumber(value ?? 0)} ${unit}`;
}

export function formatKrat(qty: number, unitsPerCase: number): string {
  const cases = unitsPerCase > 0 ? qty / unitsPerCase : 0;
  const rounded = Number.isInteger(cases) ? cases : Number(cases.toFixed(1));
  return `${formatNumber(rounded, Number.isInteger(rounded) ? 0 : 1)} krat`;
}

export function statusLabel(status: string): string {
  return STATUS_META[status as OrderStatus]?.label ?? status;
}

export function retailerTypeLabel(type: string): string {
  return RETAILER_TYPE_LABEL[type as RetailerType] ?? type;
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category as ProductCategory] ?? category;
}

/** Sapaan berdasarkan jam WIB. */
export function greetingByHour(hourWIB: number): string {
  if (hourWIB < 11) return "Selamat pagi";
  if (hourWIB < 15) return "Selamat siang";
  if (hourWIB < 18) return "Selamat sore";
  return "Selamat malam";
}

/** Inisial nama untuk avatar: "Raka Adiputra" → "RA". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w.length > 0 && !["i", "ni"].includes(w.toLowerCase()));
  const source = words.length > 0 ? words : name.trim().split(/\s+/);
  return source
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** Waktu relatif singkat dalam Bahasa Indonesia: "Baru saja", "5 mnt lalu", "3 jam lalu". */
export function relativeTimeId(input: string | Date | null | undefined): string {
  if (!input) return "-";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "-";
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return "Baru saja";
  if (diffSec < 3600) return `${Math.max(1, Math.round(diffSec / 60))} mnt lalu`;
  if (diffSec < 86400) return `${Math.round(diffSec / 3600)} jam lalu`;
  if (diffSec < 7 * 86400) return `${Math.round(diffSec / 86400)} hari lalu`;
  return formatDateId(date.toISOString().slice(0, 10));
}

/** Warna availabilitas stok: hijau / kuning / merah. */
export function stockTone(stock: number, avgDaily: number): { label: string; tone: "safe" | "low" | "critical"; days: number } {
  const days = avgDaily > 0 ? stock / avgDaily : stock > 0 ? 30 : 0;
  if (stock <= 0 || days < 1.5) return { label: "Risiko kehabisan stok", tone: "critical", days };
  if (days < 4) return { label: "Stok menipis", tone: "low", days };
  return { label: "Stok aman", tone: "safe", days };
}
