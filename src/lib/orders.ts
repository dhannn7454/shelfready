import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { OrderDTO } from "@/types";

/** Relasi yang selalu disertakan saat membaca order untuk ditampilkan. */
export const orderInclude = {
  retailer: { select: { id: true, code: true, name: true, type: true, area: true } },
  items: {
    include: {
      product: {
        select: {
          id: true,
          sku: true,
          name: true,
          brand: true,
          category: true,
          packaging: true,
          unitSize: true,
          accent: true,
        },
      },
    },
  },
} satisfies Prisma.OrderInclude;

export type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export function toOrderDTO(order: OrderWithRelations): OrderDTO {
  const items = [...order.items]
    .sort((a, b) => a.product.name.localeCompare(b.product.name) || a.product.unitSize.localeCompare(b.product.unitSize))
    .map((item) => ({
      id: item.id,
      productId: item.productId,
      sku: item.product.sku,
      productName: item.product.name,
      brand: item.product.brand,
      category: item.product.category,
      packaging: item.product.packaging,
      unitSize: item.product.unitSize,
      accent: item.product.accent,
      qtyOrdered: item.qtyOrdered,
      qtyRecommended: item.qtyRecommended,
      unitPrice: item.unitPrice,
      subtotal: item.qtyOrdered * item.unitPrice,
      aiSource: item.aiSource,
      confidence: item.confidence,
      reason: item.reason,
    }));

  return {
    id: order.id,
    orderNo: order.orderNo,
    retailerId: order.retailerId,
    retailerName: order.retailer.name,
    retailerCode: order.retailer.code,
    retailerType: order.retailer.type,
    retailerArea: order.retailer.area,
    status: order.status,
    requestedDate: order.requestedDate,
    approvedDate: order.approvedDate,
    deliveredDate: order.deliveredDate,
    adminNote: order.adminNote,
    rejectReason: order.rejectReason,
    rescheduleCount: order.rescheduleCount,
    submittedAt: order.submittedAt ? order.submittedAt.toISOString() : null,
    approvedAt: order.approvedAt ? order.approvedAt.toISOString() : null,
    shippedAt: order.shippedAt ? order.shippedAt.toISOString() : null,
    receivedAt: order.receivedAt ? order.receivedAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    total: items.reduce((sum, it) => sum + it.subtotal, 0),
    totalQty: items.reduce((sum, it) => sum + it.qtyOrdered, 0),
    items,
  };
}

/** Membuat nomor pesanan berurutan per tahun: SR-2026-0001. */
export async function generateOrderNo(tx: Prisma.TransactionClient | typeof prisma, year: number): Promise<string> {
  const prefix = `SR-${year}-`;
  const last = await tx.order.findFirst({
    where: { orderNo: { startsWith: prefix } },
    orderBy: { orderNo: "desc" },
    select: { orderNo: true },
  });
  let next = 1;
  if (last) {
    const parsed = Number.parseInt(last.orderNo.slice(prefix.length), 10);
    if (Number.isFinite(parsed)) next = parsed + 1;
  }
  return `${prefix}${String(next).padStart(4, "0")}`;
}

/** Mengambil order milik retailer tertentu (wajib menyertakan retailerId dari sesi). */
export async function findRetailerOrder(orderId: string, retailerId: string): Promise<OrderWithRelations | null> {
  return prisma.order.findFirst({
    where: { id: orderId, retailerId },
    include: orderInclude,
  });
}

/** Mengambil order untuk admin berdasarkan id. */
export async function findOrderById(orderId: string, tx: Prisma.TransactionClient | typeof prisma = prisma): Promise<OrderWithRelations | null> {
  return tx.order.findUnique({ where: { id: orderId }, include: orderInclude });
}
