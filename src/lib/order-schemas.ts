import { z } from "zod";
import { LEAD_TIME_DAYS, MAX_QTY_PER_ITEM } from "./constants";
import { ApiError } from "./api";
import { addDays, diffDays, formatDateId, parseDateKey, todayWIB } from "./date";

/** Memeriksa apakah string adalah tanggal kalender valid berformat YYYY-MM-DD. */
export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseDateKey(value);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
  .refine(isValidDateKey, "Tanggal tidak valid.");

/**
 * Validasi tanggal pengiriman: tidak boleh di masa lalu dan minimal H+1 (lead time 1 hari).
 * Dilempar sebagai ApiError 422 agar pesan dapat ditampilkan langsung di UI.
 */
export function assertValidRequestedDate(dateKey: string, today: string = todayWIB()): void {
  if (!isValidDateKey(dateKey)) {
    throw new ApiError(422, "Tanggal pengiriman tidak valid. Gunakan format YYYY-MM-DD.");
  }
  const minimum = addDays(today, LEAD_TIME_DAYS);
  if (dateKey < minimum) {
    throw new ApiError(
      422,
      `Tanggal pengiriman minimal ${formatDateId(minimum, { long: true })} (minimal ${LEAD_TIME_DAYS} hari dari hari ini).`
    );
  }
  if (diffDays(today, dateKey) > 90) {
    throw new ApiError(422, "Tanggal pengiriman maksimal 90 hari dari hari ini.");
  }
}

export const orderItemInputSchema = z.object({
  productId: z.string().min(1, "Produk wajib dipilih."),
  qtyOrdered: z
    .number()
    .int("Jumlah pesanan harus berupa bilangan bulat.")
    .min(1, "Jumlah pesanan harus lebih dari 0.")
    .max(MAX_QTY_PER_ITEM, `Jumlah pesanan maksimal ${MAX_QTY_PER_ITEM} unit per produk.`),
  qtyRecommended: z.number().int().min(0).max(100000).optional().default(0),
  aiSource: z.enum(["model", "fallback"]).optional(),
  confidence: z.number().min(0).max(1).optional(),
  reason: z.string().max(1500).optional(),
});

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;

const itemsSchema = z
  .array(orderItemInputSchema)
  .min(1, "Pilih minimal satu produk untuk dipesan.")
  .max(50, "Maksimal 50 produk per pesanan.")
  .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, {
    message: "Produk yang sama tidak boleh dipilih lebih dari sekali.",
  });

export const createRetailerOrderSchema = z.object({
  action: z.enum(["draft", "submit"]).default("submit"),
  requestedDate: dateKeySchema,
  items: itemsSchema,
});

export const updateRetailerOrderSchema = z
  .object({
    action: z.enum(["edit", "submit", "cancel", "receive"]).optional(),
    requestedDate: dateKeySchema.optional(),
    items: itemsSchema.optional(),
  })
  .refine((data) => data.action !== undefined || data.requestedDate !== undefined || data.items !== undefined, {
    message: "Tidak ada perubahan yang dikirim.",
  });

export const adminOrderActionSchema = z.object({
  action: z.enum(["approve", "reject", "reschedule", "ship"]),
  note: z.string().trim().max(600, "Catatan maksimal 600 karakter.").optional(),
  rescheduleDate: dateKeySchema.optional(),
  rejectReason: z.string().trim().max(600, "Alasan maksimal 600 karakter.").optional(),
});

export type AdminOrderAction = z.infer<typeof adminOrderActionSchema>;
