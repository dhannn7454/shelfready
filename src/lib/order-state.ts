/**
 * State machine status pesanan ShelfReady — SATU-SATUNYA sumber kebenaran.
 * Dipakai oleh backend (validasi transisi), UI (tombol aksi), dan unit test.
 */

import type { OrderStatus, Role } from "./constants";

export type OrderAction =
  | "submit"
  | "edit"
  | "cancel"
  | "approve"
  | "reject"
  | "reschedule"
  | "ship"
  | "receive";

export interface TransitionRule {
  action: OrderAction;
  label: string;
  from: OrderStatus[];
  /** Status tujuan; "SAME" berarti status tidak berubah (mis. edit). */
  to: OrderStatus | "SAME";
  roles: Role[];
}

export const TRANSITIONS: Record<OrderAction, TransitionRule> = {
  submit: {
    action: "submit",
    label: "Ajukan Pesanan",
    from: ["Draft"],
    to: "Diajukan",
    roles: ["retailer"],
  },
  edit: {
    action: "edit",
    label: "Ubah Pesanan",
    from: ["Draft", "Diajukan", "Dijadwal Ulang"],
    to: "SAME",
    roles: ["retailer"],
  },
  cancel: {
    action: "cancel",
    label: "Batalkan Pesanan",
    from: ["Draft", "Diajukan", "Dijadwal Ulang"],
    to: "Dibatalkan",
    roles: ["retailer"],
  },
  approve: {
    action: "approve",
    label: "Setujui Pesanan",
    from: ["Diajukan", "Dijadwal Ulang"],
    to: "Disetujui",
    roles: ["admin"],
  },
  reject: {
    action: "reject",
    label: "Tolak Pesanan",
    from: ["Diajukan", "Dijadwal Ulang"],
    to: "Ditolak",
    roles: ["admin"],
  },
  reschedule: {
    action: "reschedule",
    label: "Jadwalkan Ulang",
    from: ["Diajukan"],
    to: "Dijadwal Ulang",
    roles: ["admin"],
  },
  ship: {
    action: "ship",
    label: "Kirim Pesanan",
    from: ["Disetujui"],
    to: "Dikirim",
    roles: ["admin"],
  },
  receive: {
    action: "receive",
    label: "Konfirmasi Diterima",
    from: ["Dikirim"],
    to: "Diterima",
    roles: ["retailer"],
  },
};

export interface TransitionResult {
  ok: boolean;
  nextStatus?: OrderStatus | "SAME";
  reason?: string;
}

export function canTransition(from: OrderStatus | string, action: OrderAction, role: Role): TransitionResult {
  const rule = TRANSITIONS[action];
  if (!rule) return { ok: false, reason: "Aksi tidak dikenal." };
  if (!rule.roles.includes(role)) {
    return { ok: false, reason: `Peran ${role} tidak diizinkan melakukan aksi "${rule.label}".` };
  }
  if (!rule.from.includes(from as OrderStatus)) {
    return {
      ok: false,
      reason: `Status "${from}" tidak dapat diubah dengan aksi "${rule.label}".`,
    };
  }
  return { ok: true, nextStatus: rule.to };
}

export class OrderTransitionError extends Error {
  code = "INVALID_TRANSITION";
  constructor(message: string) {
    super(message);
    this.name = "OrderTransitionError";
  }
}

/** Melempar OrderTransitionError bila transisi tidak valid (dipakai backend → HTTP 409). */
export function assertTransition(from: OrderStatus | string, action: OrderAction, role: Role): OrderStatus | "SAME" {
  const result = canTransition(from, action, role);
  if (!result.ok || !result.nextStatus) {
    throw new OrderTransitionError(result.reason ?? "Transisi status tidak valid.");
  }
  return result.nextStatus;
}

/** Daftar aksi yang tersedia untuk sebuah status & peran (untuk tombol di UI). */
export function getAvailableActions(status: OrderStatus | string, role: Role): OrderAction[] {
  return (Object.keys(TRANSITIONS) as OrderAction[]).filter((action) => canTransition(status, action, role).ok);
}

/** Tahapan utama untuk visual tracking (tanpa cabang ditolak/dibatalkan). */
export const TRACKING_STEPS: Array<{ key: string; label: string; statuses: OrderStatus[] }> = [
  { key: "Diajukan", label: "Diajukan", statuses: ["Diajukan", "Dijadwal Ulang"] },
  { key: "Disetujui", label: "Disetujui", statuses: ["Disetujui"] },
  { key: "Dikirim", label: "Dikirim", statuses: ["Dikirim"] },
  { key: "Diterima", label: "Diterima", statuses: ["Diterima"] },
];

/**
 * Indeks langkah tracking yang sudah tercapai.
 * - Draft → -1 (belum ada langkah)
 * - Diajukan / Dijadwal Ulang → 0
 * - Disetujui → 1, Dikirim → 2, Diterima → 3
 * - Ditolak / Dibatalkan → -1 (ditangani terpisah di UI)
 */
export function trackingStepIndex(status: string): number {
  switch (status) {
    case "Diajukan":
    case "Dijadwal Ulang":
      return 0;
    case "Disetujui":
      return 1;
    case "Dikirim":
      return 2;
    case "Diterima":
      return 3;
    default:
      return -1;
  }
}
