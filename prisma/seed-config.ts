/**
 * Data master & kalender untuk seeding ShelfReady.
 * SELURUH data di sini adalah fiktif/simulasi untuk keperluan akademik.
 */

export type RetailerType = "warung" | "minimarket" | "restoran";
export type ProductCategory = "cola" | "sprite" | "fanta" | "water";

export interface SeedProduct {
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  packaging: "botol" | "kaleng";
  unitSize: string;
  unitsPerCase: number;
  price: number;
  accent: string;
  description: string;
  /** Rata-rata permintaan harian dasar per tipe retailer (unit/hari). */
  baseDemand: Record<RetailerType, number>;
}

export interface SeedRetailer {
  code: string;
  name: string;
  type: RetailerType;
  city: string;
  area: string;
  addressLabel: string;
  /** Skala ukuran toko (0.65 - 1.45). */
  sizeFactor: number;
  /** Indeks akun demo (0-4) atau null. */
  demoAccount?: { index: number; ownerName: string; email: string };
}

export const RETAILER_TYPES: RetailerType[] = ["warung", "minimarket", "restoran"];
export const CATEGORIES: ProductCategory[] = ["cola", "sprite", "fanta", "water"];
export const AREAS = ["Denpasar", "Badung", "Gianyar", "Tabanan"] as const;

export const PRODUCTS: SeedProduct[] = [
  {
    sku: "CC-ORG-390B",
    name: "Coca-Cola Original",
    brand: "Coca-Cola",
    category: "cola",
    packaging: "botol",
    unitSize: "390 ml",
    unitsPerCase: 24,
    price: 5500,
    accent: "#F40009",
    description: "Klasik, segar, dan tak tergantikan.",
    baseDemand: { warung: 7.2, minimarket: 11.5, restoran: 4.2 },
  },
  {
    sku: "CC-ORG-250K",
    name: "Coca-Cola Original",
    brand: "Coca-Cola",
    category: "cola",
    packaging: "kaleng",
    unitSize: "250 ml",
    unitsPerCase: 24,
    price: 6500,
    accent: "#F40009",
    description: "Praktis, dingin, siap dinikmati.",
    baseDemand: { warung: 4.6, minimarket: 7.4, restoran: 3.2 },
  },
  {
    sku: "CC-ZRO-390B",
    name: "Coca-Cola Zero Sugar",
    brand: "Coca-Cola",
    category: "cola",
    packaging: "botol",
    unitSize: "390 ml",
    unitsPerCase: 24,
    price: 6000,
    accent: "#171717",
    description: "Rasa Coca-Cola tanpa gula.",
    baseDemand: { warung: 2.6, minimarket: 5.2, restoran: 2.4 },
  },
  {
    sku: "CC-ZRO-250K",
    name: "Coca-Cola Zero Sugar",
    brand: "Coca-Cola",
    category: "cola",
    packaging: "kaleng",
    unitSize: "250 ml",
    unitsPerCase: 24,
    price: 7000,
    accent: "#171717",
    description: "Zero sugar dalam kemasan kaleng.",
    baseDemand: { warung: 1.7, minimarket: 3.6, restoran: 1.8 },
  },
  {
    sku: "SPR-250K",
    name: "Sprite",
    brand: "Sprite",
    category: "sprite",
    packaging: "kaleng",
    unitSize: "250 ml",
    unitsPerCase: 24,
    price: 6000,
    accent: "#0E9F6E",
    description: "Segar, berkilau, tanpa henti.",
    baseDemand: { warung: 5.4, minimarket: 9.2, restoran: 4.1 },
  },
  {
    sku: "SPR-390B",
    name: "Sprite",
    brand: "Sprite",
    category: "sprite",
    packaging: "botol",
    unitSize: "390 ml",
    unitsPerCase: 24,
    price: 5000,
    accent: "#0E9F6E",
    description: "Kesegaran maksimal di setiap tegukan.",
    baseDemand: { warung: 5.8, minimarket: 8.6, restoran: 3.6 },
  },
  {
    sku: "FAN-STR-250K",
    name: "Fanta Strawberry",
    brand: "Fanta",
    category: "fanta",
    packaging: "kaleng",
    unitSize: "250 ml",
    unitsPerCase: 24,
    price: 6000,
    accent: "#E11D48",
    description: "Manis, segar, penuh warna.",
    baseDemand: { warung: 3.8, minimarket: 6.2, restoran: 3.0 },
  },
  {
    sku: "FAN-STR-390B",
    name: "Fanta Strawberry",
    brand: "Fanta",
    category: "fanta",
    packaging: "botol",
    unitSize: "390 ml",
    unitsPerCase: 24,
    price: 5000,
    accent: "#E11D48",
    description: "Stroberi ceria untuk setiap suasana.",
    baseDemand: { warung: 3.4, minimarket: 5.4, restoran: 2.6 },
  },
  {
    sku: "FAN-ORG-250K",
    name: "Fanta Orange",
    brand: "Fanta",
    category: "fanta",
    packaging: "kaleng",
    unitSize: "250 ml",
    unitsPerCase: 24,
    price: 6000,
    accent: "#F97316",
    description: "Jeruk menyegarkan, favorit sejuta orang.",
    baseDemand: { warung: 4.2, minimarket: 6.8, restoran: 3.2 },
  },
  {
    sku: "FAN-ORG-390B",
    name: "Fanta Orange",
    brand: "Fanta",
    category: "fanta",
    packaging: "botol",
    unitSize: "390 ml",
    unitsPerCase: 24,
    price: 5000,
    accent: "#F97316",
    description: "Ledakan rasa jeruk di setiap botol.",
    baseDemand: { warung: 3.8, minimarket: 6.4, restoran: 2.8 },
  },
  {
    sku: "AQU-600B",
    name: "Air Mineral",
    brand: "ShelfReady Water",
    category: "water",
    packaging: "botol",
    unitSize: "600 ml",
    unitsPerCase: 24,
    price: 3500,
    accent: "#0EA5E9",
    description: "Air mineral murni, teman setia setiap hari.",
    baseDemand: { warung: 8.4, minimarket: 14.5, restoran: 6.8 },
  },
  {
    sku: "AQU-1500B",
    name: "Air Mineral",
    brand: "ShelfReady Water",
    category: "water",
    packaging: "botol",
    unitSize: "1.5 L",
    unitsPerCase: 12,
    price: 6500,
    accent: "#0EA5E9",
    description: "Ukuran keluarga untuk hidangan bersama.",
    baseDemand: { warung: 3.2, minimarket: 6.4, restoran: 4.8 },
  },
];

export const RETAILER_NAMES_BY_AREA: Array<{
  name: string;
  type: RetailerType;
  area: string;
  city: string;
  addressLabel: string;
  demoAccount?: { index: number; ownerName: string; email: string };
}> = [
  // ── Denpasar (12) ──────────────────────────────────────────────
  { name: "Warung Segar Mekar", type: "warung", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok A No. 12, Denpasar Selatan", demoAccount: { index: 0, ownerName: "Ni Kadek Ari Wulandari", email: "retailer1@demo.shelfready.id" } },
  { name: "Minimarket Cahaya Pagi", type: "minimarket", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok B No. 4, Denpasar Barat", demoAccount: { index: 1, ownerName: "I Putu Adi Mahendra", email: "retailer2@demo.shelfready.id" } },
  { name: "Warung Surya Kencana", type: "warung", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok C No. 21, Denpasar Timur" },
  { name: "Warung Bumi Asri", type: "warung", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok D No. 7, Denpasar Utara" },
  { name: "Toko Sinar Harapan", type: "minimarket", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok E No. 18, Denpasar Selatan" },
  { name: "Warung Taman Sari", type: "warung", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok F No. 3, Denpasar Barat" },
  { name: "Minimarket Bintang Timur", type: "minimarket", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok G No. 9, Denpasar Timur" },
  { name: "Warung Sari Rasa", type: "warung", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok H No. 15, Denpasar Utara" },
  { name: "Warung Cendana Wangi", type: "warung", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok I No. 2, Denpasar Selatan" },
  { name: "Toko Kembar Jaya", type: "minimarket", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok J No. 11, Denpasar Barat" },
  { name: "Rumah Makan Dapur Pagi", type: "restoran", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok K No. 6, Denpasar Timur" },
  { name: "Kedai Kopi Sudut Kota", type: "restoran", area: "Denpasar", city: "Kota Denpasar", addressLabel: "Blok L No. 8, Denpasar Selatan" },

  // ── Badung (10) ────────────────────────────────────────────────
  { name: "Rumah Makan Rasa Alam", type: "restoran", area: "Badung", city: "Mangupura", addressLabel: "Blok M No. 5, Kuta Utara", demoAccount: { index: 2, ownerName: "I Gede Surya Darma", email: "retailer3@demo.shelfready.id" } },
  { name: "Warung Pantai Sari", type: "warung", area: "Badung", city: "Mangupura", addressLabel: "Blok N No. 14, Kuta" },
  { name: "Minimarket Samudra Mart", type: "minimarket", area: "Badung", city: "Mangupura", addressLabel: "Blok O No. 2, Kuta Selatan" },
  { name: "Warung Jingga Bahari", type: "warung", area: "Badung", city: "Mangupura", addressLabel: "Blok P No. 19, Mengwi" },
  { name: "Toko Matahari Terbit", type: "minimarket", area: "Badung", city: "Mangupura", addressLabel: "Blok Q No. 7, Abiansemal" },
  { name: "Warung Bumi Lestari", type: "warung", area: "Badung", city: "Mangupura", addressLabel: "Blok R No. 10, Petang" },
  { name: "Resto Tepi Sawah", type: "restoran", area: "Badung", city: "Mangupura", addressLabel: "Blok S No. 1, Mengwi" },
  { name: "Warung Segar Mandiri", type: "warung", area: "Badung", city: "Mangupura", addressLabel: "Blok T No. 16, Kuta Utara" },
  { name: "Kafe Senja Ubud", type: "restoran", area: "Badung", city: "Mangupura", addressLabel: "Blok U No. 3, Kuta Selatan" },
  { name: "Toko Anugerah Pagi", type: "minimarket", area: "Badung", city: "Mangupura", addressLabel: "Blok V No. 12, Mengwi" },

  // ── Gianyar (9) ────────────────────────────────────────────────
  { name: "Warung Dapur Lestari", type: "warung", area: "Gianyar", city: "Gianyar", addressLabel: "Blok W No. 9, Gianyar", demoAccount: { index: 3, ownerName: "Ni Luh Putu Ratna Sari", email: "retailer4@demo.shelfready.id" } },
  { name: "Warung Sawah Hijau", type: "warung", area: "Gianyar", city: "Gianyar", addressLabel: "Blok X No. 4, Sukawati" },
  { name: "Minimarket Puri Asri", type: "minimarket", area: "Gianyar", city: "Gianyar", addressLabel: "Blok Y No. 21, Ubud" },
  { name: "Warung Ukir Sari", type: "warung", area: "Gianyar", city: "Gianyar", addressLabel: "Blok Z No. 6, Tampaksiring" },
  { name: "Rumah Makan Gunung Sari", type: "restoran", area: "Gianyar", city: "Gianyar", addressLabel: "Blok AA No. 2, Tegallalang" },
  { name: "Toko Pelangi Timur", type: "minimarket", area: "Gianyar", city: "Gianyar", addressLabel: "Blok AB No. 13, Blahbatuh" },
  { name: "Warung Anyelir Putih", type: "warung", area: "Gianyar", city: "Gianyar", addressLabel: "Blok AC No. 8, Sukawati" },
  { name: "Kafe Taman Ukir", type: "restoran", area: "Gianyar", city: "Gianyar", addressLabel: "Blok AD No. 5, Ubud" },
  { name: "Warung Melati Ayu", type: "warung", area: "Gianyar", city: "Gianyar", addressLabel: "Blok AE No. 17, Gianyar" },

  // ── Tabanan (9) ────────────────────────────────────────────────
  { name: "Toko Pelita Asri", type: "minimarket", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AF No. 10, Tabanan", demoAccount: { index: 4, ownerName: "I Made Bayu Saputra", email: "retailer5@demo.shelfready.id" } },
  { name: "Warung Padi Menguning", type: "warung", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AG No. 3, Kediri" },
  { name: "Warung Bukit Hijau", type: "warung", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AH No. 15, Penebel" },
  { name: "Minimarket Sari Wangi", type: "minimarket", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AI No. 7, Marga" },
  { name: "Warung Embun Pagi", type: "warung", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AJ No. 12, Baturiti" },
  { name: "Rumah Makan Padi Wangi", type: "restoran", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AK No. 4, Tabanan" },
  { name: "Toko Sumber Rezeki", type: "minimarket", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AL No. 19, Kerambitan" },
  { name: "Warung Sejuk Asri", type: "warung", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AM No. 6, Selemadeg" },
  { name: "Kafe Lereng Sawah", type: "restoran", area: "Tabanan", city: "Tabanan", addressLabel: "Blok AN No. 1, Baturiti" },
];

/** Ukuran toko deterministik per indeks (0.7 - 1.4) + sedikit variasi. */
export const RETAILER_SIZE_FACTORS: number[] = [
  0.95, 1.35, 1.15, 0.8, 1.25, 0.85, 0.9, 1.3, 0.75, 0.95, 1.05, 1.2, 1.4, 0.8, 1.3, 0.9, 1.2, 0.75, 1.05, 0.85, 1.1, 1.25, 0.9, 0.8, 1.3, 0.85, 1.0, 1.15, 0.7, 1.2, 0.95, 1.35, 1.2, 0.8, 0.9, 1.25, 1.1, 0.85, 1.0, 1.15,
];

export const RETAILERS: SeedRetailer[] = RETAILER_NAMES_BY_AREA.map((r, i) => ({
  ...r,
  code: `RTL-${String(i + 1).padStart(3, "0")}`,
  sizeFactor: RETAILER_SIZE_FACTORS[i] ?? 0.9,
}));

// ────────────────────────────────────────────────────────────────────────────
// Kalender hari libur & Lebaran (dipakai generator TS dan dicerminkan di train.py)
// ────────────────────────────────────────────────────────────────────────────

interface LebaranWindow {
  start: string;
  peakStart: string;
  peakEnd: string;
  end: string;
}

export const LEBARAN_WINDOWS: LebaranWindow[] = [
  // Idul Fitri 1447 H (20-21 Maret 2026)
  { start: "2026-03-14", peakStart: "2026-03-20", peakEnd: "2026-03-21", end: "2026-03-29" },
  // Idul Adha 1447 H (27 Mei 2026)
  { start: "2026-05-23", peakStart: "2026-05-27", peakEnd: "2026-05-27", end: "2026-06-03" },
  // Idul Fitri 1448 H (10-11 Maret 2027)
  { start: "2027-03-04", peakStart: "2027-03-10", peakEnd: "2027-03-11", end: "2027-03-19" },
  // Idul Adha 1448 H (17 Mei 2027)
  { start: "2027-05-13", peakStart: "2027-05-17", peakEnd: "2027-05-17", end: "2027-05-24" },
];

const GENERIC_HOLIDAYS: Record<string, { name: string; weight: number }> = {
  // Akhir 2025
  "2025-12-24": { name: "Malam Natal", weight: 1.15 },
  "2025-12-25": { name: "Hari Raya Natal", weight: 1.28 },
  "2025-12-26": { name: "Cuti Bersama Natal", weight: 1.12 },
  "2025-12-31": { name: "Malam Tahun Baru", weight: 1.2 },
  // 2026
  "2026-01-01": { name: "Tahun Baru 2026", weight: 1.32 },
  "2026-01-16": { name: "Isra Mikraj Nabi Muhammad", weight: 1.08 },
  "2026-02-17": { name: "Tahun Baru Imlek 2577", weight: 1.22 },
  "2026-03-19": { name: "Hari Suci Nyepi", weight: 1.05 },
  "2026-04-03": { name: "Wafat Isa Al-Masih", weight: 1.2 },
  "2026-05-01": { name: "Hari Buruh Internasional", weight: 1.12 },
  "2026-05-14": { name: "Kenaikan Isa Al-Masih", weight: 1.18 },
  "2026-06-01": { name: "Hari Lahir Pancasila", weight: 1.12 },
  "2026-06-16": { name: "Tahun Baru Islam 1448 H", weight: 1.08 },
  "2026-08-17": { name: "HUT Kemerdekaan RI", weight: 1.42 },
  "2026-08-25": { name: "Maulid Nabi Muhammad", weight: 1.1 },
  "2026-12-24": { name: "Malam Natal", weight: 1.16 },
  "2026-12-25": { name: "Hari Raya Natal", weight: 1.3 },
  "2026-12-26": { name: "Cuti Bersama Natal", weight: 1.14 },
  "2026-12-31": { name: "Malam Tahun Baru", weight: 1.2 },
  // 2027
  "2027-01-01": { name: "Tahun Baru 2027", weight: 1.32 },
  "2027-02-06": { name: "Tahun Baru Imlek 2578", weight: 1.2 },
  "2027-03-26": { name: "Wafat Isa Al-Masih", weight: 1.2 },
  "2027-05-01": { name: "Hari Buruh Internasional", weight: 1.12 },
  "2027-06-01": { name: "Hari Lahir Pancasila", weight: 1.12 },
  "2027-08-17": { name: "HUT Kemerdekaan RI", weight: 1.42 },
  "2027-12-25": { name: "Hari Raya Natal", weight: 1.3 },
};

export interface HolidayInfo {
  name: string;
  weight: number;
}

/** Peta tanggal → nama & bobot uplift (libur nasional + jendela Lebaran + akhir tahun). */
export const HOLIDAY_MAP: Record<string, HolidayInfo> = (() => {
  const map: Record<string, HolidayInfo> = {};
  for (const [date, info] of Object.entries(GENERIC_HOLIDAYS)) {
    map[date] = { ...info };
  }
  for (const w of LEBARAN_WINDOWS) {
    let cur = w.start;
    while (cur <= w.end) {
      let weight: number;
      let name: string;
      if (cur >= w.peakStart && cur <= w.peakEnd) {
        weight = 1.42;
        name = "Idul Fitri / Idul Adha";
      } else if (cur < w.peakStart) {
        weight = 1.22;
        name = "Menjelang Lebaran";
      } else {
        weight = 1.18;
        name = "Sesudah Lebaran";
      }
      // Libur umum di dalam jendela Lebaran tetap memakai bobot lebih tinggi bila ada.
      const existing = map[cur];
      map[cur] = { name, weight: Math.max(weight, existing?.weight ?? 0) };
      cur = addDaysStr(cur, 1);
    }
  }
  return map;
})();

/** Daftar hari libur utama (untuk kalender/penanda di UI). */
export const MAJOR_HOLIDAYS: Array<{ date: string; name: string }> = Object.entries(GENERIC_HOLIDAYS)
  .filter(([date]) => !date.startsWith("2025-12-2") || date === "2025-12-25")
  .map(([date, info]) => ({ date, name: info.name }))
  .sort((a, b) => a.date.localeCompare(b.date));

function addDaysStr(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Akhir tahun (20-31 Des) cenderung ramai; dipakai sebagai pengali musiman. */
export function yearEndFactor(dateKey: string): number {
  const md = dateKey.slice(5);
  if (md >= "12-20" && md <= "12-31") return 1.1;
  if (md >= "01-02" && md <= "01-05") return 1.04;
  return 1;
}

export const BRAND_CATEGORY_LABEL: Record<ProductCategory, string> = {
  cola: "Cola",
  sprite: "Sprite",
  fanta: "Fanta",
  water: "Air Mineral",
};

export const RETAILER_TYPE_LABEL: Record<RetailerType, string> = {
  warung: "Warung",
  minimarket: "Minimarket",
  restoran: "Restoran",
};
