/**
 * Generator data simulasi ShelfReady.
 * Semua angka dihasilkan secara deterministik (PRNG ber-seed) dari pola:
 * level dasar toko & produk, efek akhir pekan, hari libur/Lebaran, promosi,
 * tren ringan, musiman akhir tahun, dan noise acak.
 */

import {
  HOLIDAY_MAP,
  RETAILERS,
  PRODUCTS,
  yearEndFactor,
  type RetailerType,
  type SeedProduct,
  type SeedRetailer,
} from "./seed-config";
import { addDays, dayOfWeekMon0, dateRange, startOfDayWIB } from "../src/lib/date";

// ────────────────────────────────────────────────────────────────────────────
// PRNG
// ────────────────────────────────────────────────────────────────────────────
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  // Box-Muller
  const u = Math.max(1e-9, rng());
  const v = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function roundToCase(qty: number, unitsPerCase: number): number {
  return Math.ceil(qty / unitsPerCase) * unitsPerCase;
}

// ────────────────────────────────────────────────────────────────────────────
// Kalender penjualan
// ────────────────────────────────────────────────────────────────────────────
const WEEKDAY_FACTORS: Record<RetailerType, number[]> = {
  // Senin ... Minggu
  warung: [0.96, 0.95, 0.97, 0.98, 1.12, 1.36, 1.24],
  minimarket: [0.94, 0.94, 0.96, 0.98, 1.15, 1.34, 1.26],
  restoran: [0.9, 0.9, 0.93, 0.96, 1.2, 1.45, 1.38],
};

/** Hari libur & jendela Lebaran. */
export function holidayMultiplier(dateKey: string): number {
  return HOLIDAY_MAP[dateKey]?.weight ?? 1;
}

/** Apakah tanggal berada di jendela Lebaran (nama mengandung "Lebaran" atau Idul). */
export function isLebaranDate(dateKey: string): boolean {
  const name = HOLIDAY_MAP[dateKey]?.name ?? "";
  return name.includes("Lebaran") || name.includes("Idul");
}

/**
 * Efek siklus gajian / akhir bulan (penanda "akhir bulan" pada PRD):
 *  - tanggal 25–31: belanja rumah tangga meningkat (warung & minimarket lebih kuat)
 *  - tanggal 14–15: gelombang belanja pertengahan bulan
 *  - tanggal 1–2: sisa belanja awal bulan
 * Cerminan fungsi `payday_factor` di ai-service/features.py.
 */
export function paydayFactor(dateKey: string, type: RetailerType): number {
  const day = Number(dateKey.slice(8, 10));
  if (day >= 25) {
    if (type === "warung") return 1.24;
    if (type === "minimarket") return 1.28;
    return 1.12;
  }
  if (day === 14 || day === 15) return 1.06;
  if (day <= 2) return 1.04;
  return 1;
}

// ────────────────────────────────────────────────────────────────────────────
// Promosi per retailer (store-wide)
// ────────────────────────────────────────────────────────────────────────────
export interface PromoCalendar {
  /** tanggal → boost (mis. 1.28) */
  boost: Map<string, number>;
}

export function buildPromoCalendar(retailerIndex: number, dates: string[]): PromoCalendar {
  const rng = mulberry32(7001 + retailerIndex * 97);
  const boost = new Map<string, number>();
  const n = dates.length;
  const windows = 7 + Math.floor(rng() * 4); // 7-10 periode promo per tahun
  for (let w = 0; w < windows; w++) {
    const startIdx = 10 + Math.floor(rng() * (n - 25));
    const len = 3 + Math.floor(rng() * 3); // 3-5 hari
    const power = 15 + rng() * 17; // 15%-32%
    for (let d = startIdx; d < Math.min(n, startIdx + len); d++) {
      boost.set(dates[d], 1 + power / 100);
    }
  }
  return { boost };
}

// ────────────────────────────────────────────────────────────────────────────
// Seri penjualan & stok
// ────────────────────────────────────────────────────────────────────────────
export interface SimulatedSeries {
  retailerIndex: number;
  productIndex: number;
  rows: Array<{ date: string; qtySold: number; stockEnd: number; promoFlag: boolean }>;
  stats: {
    stockoutDays: number;
    overstockDays: number;
    totalDays: number;
    avgDaily: number;
    totalSold: number;
  };
}

export interface SeriesParams {
  retailer: SeedRetailer;
  retailerIndex: number;
  product: SeedProduct;
  productIndex: number;
  dates: string[];
  promo: PromoCalendar;
}

export function simulateSeries({ retailer, retailerIndex, product, productIndex, dates, promo }: SeriesParams): SimulatedSeries {
  const rng = mulberry32(100_003 + retailerIndex * 1009 + productIndex * 31);
  const type = retailer.type;

  // Determinan per retailer-produk
  const affinity = 0.85 + rng() * 0.3;
  const weekly = WEEKDAY_FACTORS[type];
  // Noise harian dikalibrasi agar total 7 hari berada di kisaran error 3-5% (realistis untuk POS harian)
  const noiseSd = 0.075 + rng() * 0.035;
  // Sebagian toko tumbuh lebih cepat (mis. kawasan wisata/Perumahan baru) → baseline MA4 cenderung tertinggal
  const growthPerDay = 0.00012 + rng() * 0.00045;

  // Kebijakan persediaan toko (menentukan stockout & overstock)
  const coverRoll = rng();
  let targetCoverDays: number;
  if (coverRoll < 0.55) targetCoverDays = 7 + rng() * 3; // 7-10 hari
  else if (coverRoll < 0.8) targetCoverDays = 11 + rng() * 3; // 11-14 hari
  else targetCoverDays = 15 + rng() * 4; // 15-19 hari (cenderung overstock)
  const cycleDays = 5 + Math.floor(rng() * 4); // 5-8 hari
  const leadTime = 2; // hari
  const baseDaily = product.baseDemand[type] * retailer.sizeFactor * affinity;

  // Stok awal
  let stock = Math.max(product.unitsPerCase, roundToCase(baseDaily * targetCoverDays, product.unitsPerCase));
  const arrivals: Array<{ day: number; qty: number }> = [];
  const onOrderAt = (day: number) => arrivals.filter((a) => a.day > day).reduce((s, a) => s + a.qty, 0);

  const rows: SimulatedSeries["rows"] = [];
  let stockoutDays = 0;
  let overstockDays = 0;
  let totalSold = 0;
  const recentSales: number[] = [];

  for (let d = 0; d < dates.length; d++) {
    const date = dates[d];

    // Kedatangan barang
    for (let k = arrivals.length - 1; k >= 0; k--) {
      if (arrivals[k].day === d) {
        stock += arrivals[k].qty;
        arrivals.splice(k, 1);
      }
    }

    // Permintaan
    const dow = dayOfWeekMon0(date);
    const week = weekly[dow];
    const trend = 1 + growthPerDay * d;
    const festive = yearEndFactor(date);
    const holiday = holidayMultiplier(date);
    const payday = paydayFactor(date, type);
    const promoBoostRaw = promo.boost.get(date) ?? 1;
    const promoSensitivity = product.category === "water" ? 0.35 : 1;
    const promoSens = 1 + (promoBoostRaw - 1) * promoSensitivity;
    const fantaWeekend = product.category === "fanta" ? (dow >= 4 ? 1.07 : 1) : 1;
    const noise = Math.min(1.85, Math.max(0.45, 1 + noiseSd * gaussian(rng)));
    const spike = rng() < 0.009 ? 1.25 + rng() * 0.2 : 1;

    const demandRaw = baseDaily * week * trend * festive * holiday * payday * promoSens * fantaWeekend * noise * spike;
    const demand = Math.max(0, Math.round(demandRaw));

    const sold = Math.min(demand, stock);
    stock -= sold;
    totalSold += sold;

    // Rata-rata penjualan 14 hari untuk definisi overstock
    recentSales.push(sold);
    if (recentSales.length > 14) recentSales.shift();
    const avg14 = recentSales.reduce((s, v) => s + v, 0) / recentSales.length;

    if (stock === 0) stockoutDays += 1;
    if (avg14 > 0 && stock > 14 * avg14) overstockDays += 1;

    rows.push({ date, qtySold: sold, stockEnd: stock, promoFlag: promoBoostRaw > 1 });

    // Pemesanan ulang berkala (setelah penjualan hari ini)
    const isOrderDay = d > 0 && d % cycleDays === 0;
    if (isOrderDay && d + leadTime < dates.length) {
      const expectedDaily = baseDaily * week * trend * festive;
      const targetLevel = expectedDaily * targetCoverDays;
      const position = stock + onOrderAt(d);
      if (position < targetLevel * 1.05) {
        const qty = roundToCase(Math.max(0, targetLevel - position), product.unitsPerCase);
        if (qty > 0) arrivals.push({ day: d + leadTime, qty });
      }
    }
  }

  return {
    retailerIndex,
    productIndex,
    rows,
    stats: {
      stockoutDays,
      overstockDays,
      totalDays: dates.length,
      avgDaily: totalSold / dates.length,
      totalSold,
    },
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Order historis
// ────────────────────────────────────────────────────────────────────────────
export type OrderStatus =
  | "Draft"
  | "Diajukan"
  | "Disetujui"
  | "Ditolak"
  | "Dijadwal Ulang"
  | "Dikirim"
  | "Diterima"
  | "Dibatalkan";

export interface SeedOrderItem {
  productIndex: number;
  qtyOrdered: number;
  qtyRecommended: number;
  unitPrice: number;
  aiSource: "model" | "fallback";
  confidence: number;
  reason: string | null;
}

export interface SeedOrder {
  orderNo: string;
  retailerIndex: number;
  status: OrderStatus;
  requestedDate: string;
  approvedDate: string | null;
  deliveredDate: string | null;
  adminNote: string | null;
  rejectReason: string | null;
  rescheduleCount: number;
  submittedAt: Date | null;
  approvedAt: Date | null;
  shippedAt: Date | null;
  receivedAt: Date | null;
  createdAt: Date;
  items: SeedOrderItem[];
}

export interface OrderGenInput {
  today: string;
  totalOrders?: number;
  /** Indeks retailer yang memiliki akun demo (mendapat porsi order lebih besar). */
  demoRetailerIndexes: number[];
}

const REJECT_REASONS = [
  "Stok distributor untuk jadwal tersebut belum tersedia.",
  "Jadwal pengiriman pada tanggal yang diminta sudah penuh.",
  "Jumlah pesanan melebihi kapasitas armada pada tanggal tersebut.",
  "Alamat pengiriman belum terverifikasi oleh tim distribusi.",
];

const ADMIN_NOTES_APPROVED = [
  "Pesanan disetujui. Barang disiapkan H-1 sebelum pengiriman.",
  "Diverifikasi. Pengiriman sesuai jadwal yang diminta.",
  "Disetujui. Mohon pastikan ruang penyimpanan tersedia.",
];
const ADMIN_NOTES_RESCHEDULE = [
  "Kapasitas armada pada tanggal yang diminta penuh. Dijadwalkan ulang ke tanggal yang tertera.",
  "Rute distribusi wilayah Anda bergeser satu hari. Mohon konfirmasi jadwal baru.",
  "Gudang sedang melakukan stock opname. Pengiriman dijadwalkan ulang.",
];
const ADMIN_NOTES_SHIPPED = [
  "Pesanan sedang dalam perjalanan bersama armada distribusi wilayah.",
  "Barang sudah dimuat ke kendaraan pengiriman pagi ini.",
  "Pengiriman berangkat dari gudang distribusi. Estimasi tiba sesuai jadwal.",
];

function wibInstant(dateKey: string, hour: number, minute = 0): Date {
  return new Date(startOfDayWIB(dateKey).getTime() + hour * 3600_000 + minute * 60_000);
}

export function generateOrders({ today, totalOrders = 420, demoRetailerIndexes }: OrderGenInput): SeedOrder[] {
  const rng = mulberry32(424242);

  // Status plan: [status, count, minAgeDays, maxAgeDays]
  const plan: Array<[OrderStatus, number, number, number]> = [
    // Order aktif / baru (14 hari terakhir)
    ["Draft", 3, 0, 1],
    ["Diajukan", 9, 0, 5],
    ["Disetujui", 8, 1, 9],
    ["Dikirim", 6, 2, 10],
    ["Dijadwal Ulang", 5, 2, 12],
    ["Ditolak", 4, 3, 14],
    ["Dibatalkan", 3, 2, 14],
    // Order historis (lebih dari 14 hari lalu)
    ["Diterima", 326, 16, 360],
    ["Ditolak", 24, 16, 355],
    ["Dibatalkan", 16, 16, 355],
    ["Dikirim", 4, 5, 13],
    ["Disetujui", 4, 8, 14],
    ["Dijadwal Ulang", 4, 0, 12],
    ["Diterima", 4, 11, 14], // order selesai yang cukup baru
  ];
  // Total = 3+9+8+6+5+4+3 + 326+24+16+4+4+4+4 = 420
  void totalOrders;

  const statuses: Array<{ status: OrderStatus; age: number }> = [];
  for (const [status, count, minAge, maxAge] of plan) {
    for (let i = 0; i < count; i++) {
      const age = minAge + Math.floor(rng() * (maxAge - minAge + 1));
      statuses.push({ status, age });
    }
  }
  // Urutkan berdasarkan umur (terlama dulu) supaya nomor order berurutan kronologis
  statuses.sort((a, b) => b.age - a.age);

  const orders: SeedOrder[] = [];
  const yearCounters = new Map<number, number>();

  for (const { status, age } of statuses) {
    // Pilih retailer: 50% dari 5 akun demo, 50% dari seluruh 40 retailer
    const useDemo = rng() < 0.5;
    let retailerIndex: number;
    if (useDemo) {
      retailerIndex = demoRetailerIndexes[Math.floor(rng() * demoRetailerIndexes.length)];
    } else if (rng() < 0.28) {
      retailerIndex = demoRetailerIndexes[Math.floor(rng() * demoRetailerIndexes.length)];
    } else {
      retailerIndex = Math.floor(rng() * RETAILERS.length);
    }

    const orderDay = addDays(today, -age);
    const createdHour = 8 + Math.floor(rng() * 8);
    const createdMinute = Math.floor(rng() * 60);
    const createdAt = wibInstant(orderDay, Math.min(createdHour, 16), createdMinute);
    const submittedAt = status === "Draft" ? null : new Date(createdAt.getTime() + (2 + Math.floor(rng() * 3)) * 60_000);
    const year = Number(orderDay.slice(0, 4));
    const seq = (yearCounters.get(year) ?? 0) + 1;
    yearCounters.set(year, seq);
    const orderNo = `SR-${year}-${String(seq).padStart(4, "0")}`;

    // Tanggal kirim
    let requestedDate: string;
    let approvedDate: string | null = null;
    let deliveredDate: string | null = null;
    let rejectReason: string | null = null;
    let adminNote: string | null = null;
    let rescheduleCount = 0;
    let approvedAt: Date | null = null;
    let shippedAt: Date | null = null;
    let receivedAt: Date | null = null;

    const approvedOffsetFromToday = 1 + Math.floor(rng() * 4);
    const baseRequested = addDays(orderDay, 1 + Math.floor(rng() * 4));

    const addProcessing = () => {
      const base = 1.8 + rng() * 3.4; // rata-rata ~3.5 menit
      const tail = rng() < 0.1 ? 4 + rng() * 6 : 0; // 10% kasus lebih lama
      return Math.round(base + tail);
    };

    switch (status) {
      case "Draft": {
        requestedDate = addDays(today, 2 + Math.floor(rng() * 4));
        break;
      }
      case "Diajukan": {
        requestedDate = addDays(today, approvedOffsetFromToday);
        break;
      }
      case "Disetujui": {
        if (age > 14) {
          // order lama yang (secara simulasi) masih menunggu pengiriman
          requestedDate = addDays(today, 1 + Math.floor(rng() * 3));
        } else {
          requestedDate = addDays(today, approvedOffsetFromToday);
        }
        approvedDate = requestedDate;
        approvedAt = new Date((submittedAt as Date).getTime() + addProcessing() * 60_000);
        adminNote = ADMIN_NOTES_APPROVED[Math.floor(rng() * ADMIN_NOTES_APPROVED.length)];
        break;
      }
      case "Dijadwal Ulang": {
        requestedDate = addDays(today, 1 + Math.floor(rng() * 2));
        approvedDate = addDays(today, 4 + Math.floor(rng() * 4));
        adminNote = ADMIN_NOTES_RESCHEDULE[Math.floor(rng() * ADMIN_NOTES_RESCHEDULE.length)];
        rescheduleCount = 1;
        break;
      }
      case "Ditolak": {
        requestedDate = age <= 14 ? addDays(today, 1 + Math.floor(rng() * 3)) : baseRequested;
        rejectReason = REJECT_REASONS[Math.floor(rng() * REJECT_REASONS.length)];
        adminNote = "Mohon ajukan pesanan baru pada tanggal yang tersedia.";
        break;
      }
      case "Dibatalkan": {
        requestedDate = age <= 14 ? addDays(today, 1 + Math.floor(rng() * 3)) : baseRequested;
        adminNote = "Dibatalkan oleh retailer sebelum diproses.";
        break;
      }
      case "Dikirim": {
        requestedDate = age <= 14 ? addDays(today, -1 + Math.floor(rng() * 3)) : baseRequested;
        approvedDate = requestedDate;
        approvedAt = new Date((submittedAt as Date).getTime() + addProcessing() * 60_000);
        const shipDelayHours = 3 + Math.floor(rng() * 20);
        shippedAt = new Date((approvedAt as Date).getTime() + shipDelayHours * 3600_000);
        if (shippedAt.getTime() > Date.now()) shippedAt = new Date(Date.now() - 3600_000);
        adminNote = ADMIN_NOTES_SHIPPED[Math.floor(rng() * ADMIN_NOTES_SHIPPED.length)];
        break;
      }
      case "Diterima": {
        requestedDate = baseRequested;
        // Admin kadang menjadwalkan ulang sebelum disetujui
        if (rng() < 0.14) {
          rescheduleCount = 1;
          approvedDate = addDays(requestedDate, 1 + Math.floor(rng() * 2));
        } else {
          approvedDate = requestedDate;
        }
        approvedAt = new Date((submittedAt as Date).getTime() + addProcessing() * 60_000);

        // Ketepatan pengiriman: mayoritas tepat waktu / lebih awal, sebagian terlambat
        const delayRoll = rng();
        let delay: number;
        if (delayRoll < 0.12) delay = -1;
        else if (delayRoll < 0.84) delay = 0;
        else if (delayRoll < 0.95) delay = 1;
        else delay = 2;
        deliveredDate = addDays(approvedDate, delay);
        if (deliveredDate > today) deliveredDate = today;
        shippedAt = new Date((approvedAt as Date).getTime() + (4 + Math.floor(rng() * 16)) * 3600_000);
        receivedAt = new Date(startOfDayWIB(deliveredDate).getTime() + (9 + Math.floor(rng() * 7)) * 3600_000 + 15 * 60_000);
        if (receivedAt.getTime() <= shippedAt.getTime()) {
          receivedAt = new Date(shippedAt.getTime() + 2 * 3600_000);
        }
        if (receivedAt.getTime() > Date.now()) {
          receivedAt = new Date(Math.max(shippedAt.getTime() + 30 * 60_000, Date.now() - 30 * 60_000));
        }
        // Jangan sampai timestamp masa depan
        if (shippedAt.getTime() > Date.now()) shippedAt = new Date(Math.max((approvedAt as Date).getTime() + 60_000, Date.now() - 7200_000));
        adminNote = rng() < 0.5 ? ADMIN_NOTES_SHIPPED[Math.floor(rng() * ADMIN_NOTES_SHIPPED.length)] : null;
        break;
      }
      default: {
        requestedDate = baseRequested;
      }
    }

    // Item: 2-6 produk unik
    const itemCount = 2 + Math.floor(rng() * 5);
    const chosen = new Set<number>();
    while (chosen.size < itemCount) {
      chosen.add(Math.floor(rng() * PRODUCTS.length));
    }
    const items: SeedOrderItem[] = [];
    for (const pi of chosen) {
      const product = PRODUCTS[pi];
      const cases = 1 + Math.floor(rng() * (rng() < 0.7 ? 3 : 4));
      const qtyOrdered = cases * product.unitsPerCase;
      const followAi = rng() < 0.7;
      let qtyRecommended = qtyOrdered;
      if (!followAi) {
        const delta = (rng() < 0.55 ? 1 : -1) * product.unitsPerCase;
        qtyRecommended = Math.max(product.unitsPerCase, qtyOrdered + delta);
      }
      items.push({
        productIndex: pi,
        qtyOrdered,
        qtyRecommended,
        unitPrice: product.price,
        aiSource: rng() < 0.05 ? "fallback" : "model",
        confidence: Number((0.62 + rng() * 0.3).toFixed(2)),
        reason: null,
      });
    }
    items.sort((a, b) => a.productIndex - b.productIndex);

    orders.push({
      orderNo,
      retailerIndex,
      status,
      requestedDate,
      approvedDate,
      deliveredDate,
      adminNote,
      rejectReason,
      rescheduleCount,
      submittedAt,
      approvedAt,
      shippedAt,
      receivedAt,
      createdAt,
      items,
    });
  }

  // Urutkan order supaya orderNo tetap berurutan naik
  orders.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return orders;
}

/** Ringkasan hasil generate untuk log seed. */
export function summarizeSales(series: SimulatedSeries[]) {
  const totalDays = series.reduce((s, x) => s + x.stats.totalDays, 0);
  const stockoutDays = series.reduce((s, x) => s + x.stats.stockoutDays, 0);
  const overstockDays = series.reduce((s, x) => s + x.stats.overstockDays, 0);
  const totalSold = series.reduce((s, x) => s + x.stats.totalSold, 0);
  return {
    seriesCount: series.length,
    totalRows: totalDays,
    stockoutRate: stockoutDays / totalDays,
    overstockRate: overstockDays / totalDays,
    avgDaily: totalSold / totalDays,
  };
}

/** Daftar tanggal 365 hari yang berakhir di `today`. */
export function buildDates(today: string, days = 365): string[] {
  return dateRange(addDays(today, -(days - 1)), today);
}
