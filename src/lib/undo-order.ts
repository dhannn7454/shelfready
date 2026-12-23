/**
 * Snapshot "undo pemesanan": menyimpan isi pesanan yang diurungkan (keranjang + tanggal kirim)
 * di sessionStorage agar halaman Buat Pesanan dapat memulihkannya menjadi daftar pesanan baru.
 *
 * Snapshot TIDAK langsung dihapus saat dibaca: halaman Buat Pesanan dapat di-mount ulang oleh
 * router Next.js, jadi snapshot dipertahankan sampai keranjang benar-benar diterapkan, lalu
 * dibersihkan otomatis (atau saat pengguna mengubah daftar pesanan).
 */
export const UNDO_ORDER_STORAGE_KEY = "shelfready:undo-order";

export interface UndoOrderSnapshot {
  /** productId -> qty yang sebelumnya dipesan */
  cart: Record<string, number>;
  /** tanggal pengiriman yang diminta (YYYY-MM-DD) */
  requestedDate: string;
  /** nomor pesanan yang diurungkan (untuk pesan) */
  orderNo?: string;
}

/** Penanda agar pesan "telah diurungkan" hanya tampil sekali per undo (tahan terhadap remount). */
let undoNoticeClaimed = false;

export function saveUndoOrderSnapshot(snapshot: UndoOrderSnapshot): void {
  undoNoticeClaimed = false;
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(UNDO_ORDER_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // sessionStorage tidak tersedia (mode privat ketat): abaikan, fitur undo tetap membatalkan order.
  }
}

/** Baca snapshot tanpa menghapusnya dari penyimpanan. */
export function peekUndoOrderSnapshot(): UndoOrderSnapshot | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.sessionStorage.getItem(UNDO_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UndoOrderSnapshot> | null;
    if (!parsed || typeof parsed !== "object" || !parsed.cart || typeof parsed.requestedDate !== "string") return null;

    const cart: Record<string, number> = {};
    for (const [productId, qty] of Object.entries(parsed.cart)) {
      if (typeof qty === "number" && Number.isFinite(qty) && qty > 0) cart[productId] = Math.trunc(qty);
    }
    if (Object.keys(cart).length === 0) return null;
    return {
      cart,
      requestedDate: parsed.requestedDate,
      orderNo: typeof parsed.orderNo === "string" ? parsed.orderNo : undefined,
    };
  } catch {
    return null;
  }
}

export function clearUndoOrderSnapshot(): void {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.removeItem(UNDO_ORDER_STORAGE_KEY);
  } catch {
    // abaikan
  }
}

/** true hanya untuk pemanggilan pertama setelah snapshot baru disimpan. */
export function claimUndoNotice(): boolean {
  if (undoNoticeClaimed) return false;
  undoNoticeClaimed = true;
  return true;
}
