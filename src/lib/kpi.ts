/**
 * Fungsi perhitungan KPI murni (tanpa dependensi database) — mudah diuji dengan Vitest.
 * Semua definisi mengikuti docs/IMPLEMENTATION_PLAN.md bagian 9.
 */

import { addDays, dayOfWeekMon0, monthKeyLabel, shortDateLabel, toDateKey } from "./date";

/** Angka acuan dari PRD (estimasi awal sebelum ShelfReady & target bisnis). */
export const KPI_REFERENCE = {
  stockout: { baseline: 0.12, target: 0.05 },
  overstock: { baseline: 0.2, target: 0.1 },
  schedule: { baseline: 0.6, target: 0.85 },
  processing: { baselineMinutes: 15, targetMinutes: 5 },
  mape: { baselinePct: 35, targetLowPct: 15, targetHighPct: 20 },
} as const;

/** Status pesanan yang dihitung sebagai volume pesanan (tidak termasuk Draft, Dibatalkan, Ditolak). */
export const COUNTED_STATUSES = ["Diajukan", "Disetujui", "Dijadwal Ulang", "Dikirim", "Diterima"] as const;

export function isCountedOrder(status: string): boolean {
  return (COUNTED_STATUSES as readonly string[]).includes(status);
}

export interface KpiItemLike {
  qtyOrdered: number;
  qtyRecommended: number;
  unitPrice: number;
}

export interface KpiOrderLike {
  status: string;
  createdAt: string | Date;
  submittedAt?: string | Date | null;
  approvedAt?: string | Date | null;
  requestedDate: string;
  approvedDate?: string | null;
  deliveredDate?: string | null;
  items: KpiItemLike[];
}

function toMs(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  const t = d.getTime();
  return Number.isNaN(t) ? null : t;
}

/** Total volume (unit & nilai) dari pesanan yang dihitung. */
export function computeOrderVolume(orders: KpiOrderLike[]): { orders: number; units: number; value: number } {
  let count = 0;
  let units = 0;
  let value = 0;
  for (const order of orders) {
    if (!isCountedOrder(order.status)) continue;
    count += 1;
    for (const item of order.items) {
      units += item.qtyOrdered;
      value += item.qtyOrdered * item.unitPrice;
    }
  }
  return { orders: count, units, value };
}

/**
 * Ketepatan jadwal pengiriman: pesanan Diterima yang tiba pada atau sebelum tanggal yang diminta retailer
 * dibagi seluruh pesanan Diterima yang memiliki tanggal aktual.
 */
export function computeOnTimeRate(orders: KpiOrderLike[]): { total: number; onTime: number; rate: number | null } {
  let total = 0;
  let onTime = 0;
  for (const order of orders) {
    if (order.status !== "Diterima" || !order.deliveredDate) continue;
    total += 1;
    if (order.deliveredDate <= order.requestedDate) onTime += 1;
  }
  return { total, onTime, rate: total > 0 ? onTime / total : null };
}

/**
 * Rata-rata waktu pemrosesan admin (menit): dari pesanan diajukan (submittedAt) sampai disetujui (approvedAt).
 * Hanya pesanan yang memiliki kedua timestamp yang dihitung.
 */
export function computeAvgProcessingMinutes(orders: KpiOrderLike[]): { count: number; avgMinutes: number | null } {
  const durations: number[] = [];
  for (const order of orders) {
    const start = toMs(order.submittedAt);
    const end = toMs(order.approvedAt);
    if (start === null || end === null || end < start) continue;
    durations.push((end - start) / 60000);
  }
  if (!durations.length) return { count: 0, avgMinutes: null };
  const avg = durations.reduce((s, v) => s + v, 0) / durations.length;
  return { count: durations.length, avgMinutes: avg };
}

/** Tingkat adopsi rekomendasi AI: item yang jumlah pesanannya sama dengan rekomendasi / item yang punya rekomendasi > 0. */
export function computeAdoption(orders: KpiOrderLike[]): {
  itemsWithRecommendation: number;
  followed: number;
  adjusted: number;
  adoptionRate: number | null;
  avgCloseness: number | null;
} {
  let items = 0;
  let followed = 0;
  let closenessSum = 0;
  for (const order of orders) {
    if (!isCountedOrder(order.status)) continue;
    for (const item of order.items) {
      if (item.qtyRecommended <= 0) continue;
      items += 1;
      if (item.qtyOrdered === item.qtyRecommended) followed += 1;
      const closeness = 1 - Math.min(1, Math.abs(item.qtyOrdered - item.qtyRecommended) / item.qtyRecommended);
      closenessSum += closeness;
    }
  }
  return {
    itemsWithRecommendation: items,
    followed,
    adjusted: items - followed,
    adoptionRate: items > 0 ? followed / items : null,
    avgCloseness: items > 0 ? closenessSum / items : null,
  };
}

export function computeStatusDistribution(orders: Array<{ status: string }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const o of orders) counts[o.status] = (counts[o.status] ?? 0) + 1;
  return counts;
}

export interface OrderTrendPoint {
  key: string;
  label: string;
  orders: number;
  units: number;
  value: number;
}

/** Tren pesanan per minggu (Senin) atau per bulan; bucket kosong tetap ditampilkan bernilai nol. */
export function buildOrderTrend(
  orders: KpiOrderLike[],
  startDate: string,
  endDate: string,
  granularity: "week" | "month"
): OrderTrendPoint[] {
  const buckets = new Map<string, OrderTrendPoint>();
  if (granularity === "week") {
    let cur = addDays(startDate, -dayOfWeekMon0(startDate));
    let guard = 0;
    while (cur <= endDate && guard < 120) {
      buckets.set(cur, { key: cur, label: shortDateLabel(cur), orders: 0, units: 0, value: 0 });
      cur = addDays(cur, 7);
      guard += 1;
    }
  } else {
    let [y, m] = startDate.slice(0, 7).split("-").map(Number);
    const [ey, em] = endDate.slice(0, 7).split("-").map(Number);
    let guard = 0;
    while ((y < ey || (y === ey && m <= em)) && guard < 60) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      buckets.set(key, { key, label: monthKeyLabel(`${key}-01`), orders: 0, units: 0, value: 0 });
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      guard += 1;
    }
  }

  for (const order of orders) {
    if (!isCountedOrder(order.status)) continue;
    const dateKey = toDateKey(typeof order.createdAt === "string" ? new Date(order.createdAt) : order.createdAt);
    const key = granularity === "week" ? addDays(dateKey, -dayOfWeekMon0(dateKey)) : dateKey.slice(0, 7);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    for (const item of order.items) {
      bucket.units += item.qtyOrdered;
      bucket.value += item.qtyOrdered * item.unitPrice;
    }
  }

  return Array.from(buckets.values());
}

export interface StockRowLike {
  totalDays: number;
  stockoutDays: number;
  overstockDays: number;
}

export function computeStockRates(rows: StockRowLike[]): {
  totalDays: number;
  stockoutDays: number;
  overstockDays: number;
  stockoutRate: number | null;
  overstockRate: number | null;
} {
  const totalDays = rows.reduce((s, r) => s + r.totalDays, 0);
  const stockoutDays = rows.reduce((s, r) => s + r.stockoutDays, 0);
  const overstockDays = rows.reduce((s, r) => s + r.overstockDays, 0);
  return {
    totalDays,
    stockoutDays,
    overstockDays,
    stockoutRate: totalDays > 0 ? stockoutDays / totalDays : null,
    overstockRate: totalDays > 0 ? overstockDays / totalDays : null,
  };
}

/** Kepadatan stok (hari): stok / rata-rata penjualan harian. */
export function daysOfCover(stock: number, avgDaily: number): number {
  if (avgDaily > 0) return stock / avgDaily;
  return stock > 0 ? 99 : 0;
}

/** Pemeriksaan target: lowerIsBetter untuk stockout/overstock/waktu proses/MAPE. */
export function meetsTarget(actual: number | null, target: number, lowerIsBetter = true): boolean | null {
  if (actual === null) return null;
  return lowerIsBetter ? actual <= target : actual >= target;
}

// ─────────────────────────────────────────────────────────────────────────────
// Util CSV
// ─────────────────────────────────────────────────────────────────────────────
/** Escape nilai sel CSV + cegah formula injection (sel diawali =, +, -, @). */
export function csvEscape(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines: string[] = headers.length > 0 ? [headers.map(csvEscape).join(",")] : [];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
