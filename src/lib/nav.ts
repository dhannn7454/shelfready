import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Bell,
  BrainCircuit,
  ClipboardList,
  FileText,
  History,
  Home,
  LayoutDashboard,
  LineChart,
  Package,
  PieChart,
  ShoppingCart,
  Store,
  Truck,
} from "lucide-react";
import type { Role } from "./constants";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** true = hanya aktif bila path persis sama */
  exact?: boolean;
  /** true = tampilkan badge jumlah notifikasi belum dibaca */
  showsUnread?: boolean;
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  retailer: [
    { href: "/retailer", label: "Beranda", icon: Home, exact: true },
    { href: "/retailer/order", label: "Buat Pesanan", icon: ShoppingCart },
    { href: "/retailer/orders", label: "Riwayat Pesanan", icon: History },
    { href: "/retailer/stock", label: "Stok dan Penjualan", icon: LineChart },
    { href: "/retailer/notifications", label: "Notifikasi", icon: Bell, showsUnread: true },
  ],
  admin: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/admin/orders", label: "Antrean Pesanan", icon: ClipboardList },
    { href: "/admin/shipping", label: "Pengiriman", icon: Truck },
    { href: "/admin/retailers", label: "Kelola Retailer", icon: Store },
    { href: "/admin/products", label: "Kelola Produk", icon: Package },
    { href: "/admin/notifications", label: "Notifikasi", icon: Bell, showsUnread: true },
  ],
  manager: [
    { href: "/manager", label: "Dashboard KPI", icon: BarChart3, exact: true },
    { href: "/manager/distribution", label: "Analisis Distribusi", icon: PieChart },
    { href: "/manager/model", label: "Evaluasi Model AI", icon: BrainCircuit },
    { href: "/manager/reports", label: "Laporan", icon: FileText },
  ],
};

export const ROLE_AREA_LABEL: Record<Role, string> = {
  retailer: "Ruang Retailer",
  admin: "Ruang Admin Distributor",
  manager: "Ruang Manajer",
};

export const ROLE_TIP: Record<Role, string> = {
  retailer: "Rekomendasi AI diperbarui dari catatan stok & penjualan harian Anda.",
  admin: "Setiap perubahan status pesanan otomatis mengirim notifikasi ke retailer.",
  manager: "Seluruh KPI dihitung dari data simulasi dan dapat diekspor ke CSV.",
};

const TITLE_RULES: Array<[RegExp, string]> = [
  [/^\/retailer$/, "Beranda"],
  [/^\/retailer\/order/, "Buat Pesanan"],
  [/^\/retailer\/orders/, "Riwayat Pesanan"],
  [/^\/retailer\/stock/, "Stok dan Penjualan"],
  [/^\/retailer\/notifications/, "Notifikasi"],
  [/^\/admin$/, "Dashboard"],
  [/^\/admin\/orders/, "Antrean Pesanan"],
  [/^\/admin\/shipping/, "Pengiriman"],
  [/^\/admin\/retailers/, "Kelola Retailer"],
  [/^\/admin\/products/, "Kelola Produk"],
  [/^\/admin\/notifications/, "Notifikasi"],
  [/^\/manager$/, "Dashboard KPI"],
  [/^\/manager\/distribution/, "Analisis Distribusi"],
  [/^\/manager\/model/, "Evaluasi Model AI"],
  [/^\/manager\/reports/, "Laporan"],
];

export function pageTitleForPath(pathname: string): string {
  for (const [pattern, title] of TITLE_RULES) {
    if (pattern.test(pathname)) return title;
  }
  return "ShelfReady";
}

/** Event window untuk menyegarkan jumlah notifikasi belum dibaca. */
export const NOTIFICATIONS_CHANGED_EVENT = "shelfready:notifications-changed";

export function notifyNotificationsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
  }
}
