/**
 * Konstanta bersama (aman untuk client & server).
 */

export const ROLES = ["retailer", "admin", "manager"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  retailer: "Retailer",
  admin: "Admin Distributor",
  manager: "Manajer",
};

export const ROLE_HOME: Record<Role, string> = {
  retailer: "/retailer",
  admin: "/admin",
  manager: "/manager",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const ORDER_STATUSES = [
  "Draft",
  "Diajukan",
  "Disetujui",
  "Ditolak",
  "Dijadwal Ulang",
  "Dikirim",
  "Diterima",
  "Dibatalkan",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface StatusMeta {
  label: string;
  /** Kelas Tailwind lengkap untuk badge (background, teks, border). */
  badge: string;
  /** Warna dot / aksen hex. */
  color: string;
  /** Kelas latar lembut untuk timeline / kartu. */
  soft: string;
  description: string;
}

export const STATUS_META: Record<OrderStatus, StatusMeta> = {
  Draft: {
    label: "Draft",
    badge: "bg-neutral-100 text-neutral-600 border-neutral-200",
    color: "#737373",
    soft: "bg-neutral-100",
    description: "Pesanan belum diajukan dan masih dapat diubah.",
  },
  Diajukan: {
    label: "Diajukan",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    color: "#0284C7",
    soft: "bg-sky-50",
    description: "Menunggu peninjauan admin distributor.",
  },
  Disetujui: {
    label: "Disetujui",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    color: "#0E9F6E",
    soft: "bg-emerald-50",
    description: "Disetujui admin dan dijadwalkan untuk dikirim.",
  },
  Ditolak: {
    label: "Ditolak",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    color: "#E11D48",
    soft: "bg-rose-50",
    description: "Pesanan ditolak admin distributor.",
  },
  "Dijadwal Ulang": {
    label: "Dijadwal Ulang",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    color: "#D97706",
    soft: "bg-amber-50",
    description: "Admin mengusulkan jadwal pengiriman baru.",
  },
  Dikirim: {
    label: "Dikirim",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    color: "#4F46E5",
    soft: "bg-indigo-50",
    description: "Pesanan sedang dalam perjalanan.",
  },
  Diterima: {
    label: "Diterima",
    badge: "bg-brand-red/10 text-brand-deep border-brand-red/20",
    color: "#F40009",
    soft: "bg-brand-red/5",
    description: "Pesanan telah dikonfirmasi diterima oleh retailer.",
  },
  Dibatalkan: {
    label: "Dibatalkan",
    badge: "bg-stone-100 text-stone-500 border-stone-200",
    color: "#78716C",
    soft: "bg-stone-100",
    description: "Pesanan dibatalkan oleh retailer.",
  },
};

export const RETAILER_TYPES = ["warung", "minimarket", "restoran"] as const;
export type RetailerType = (typeof RETAILER_TYPES)[number];

export const RETAILER_TYPE_LABEL: Record<RetailerType, string> = {
  warung: "Warung",
  minimarket: "Minimarket",
  restoran: "Restoran",
};

export const PRODUCT_CATEGORIES = ["cola", "sprite", "fanta", "water"] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<ProductCategory, string> = {
  cola: "Cola",
  sprite: "Sprite",
  fanta: "Fanta",
  water: "Air Mineral",
};

export const CATEGORY_GRADIENT: Record<ProductCategory, string> = {
  cola: "from-[#F40009] to-[#8A0006]",
  sprite: "from-[#12B76A] to-[#027A48]",
  fanta: "from-[#FB7C1A] to-[#C2410C]",
  water: "from-[#38BDF8] to-[#0369A1]",
};

export const AREAS = ["Denpasar", "Badung", "Gianyar", "Tabanan"] as const;

export const DISCLAIMER =
  "ShelfReady — Academic Project | Simulated Data | Not an Official Coca-Cola Platform.";

export const LEAD_TIME_DAYS = 1;

/** Batas atas jumlah per item agar tidak terjadi input tidak wajar. */
export const MAX_QTY_PER_ITEM = 960;

export const APP_NAME = "ShelfReady";
