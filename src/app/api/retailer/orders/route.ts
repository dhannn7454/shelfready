import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ApiError, handleRouteError, jsonOk, parseBody, parseQuery, requireRole, requireRetailerId } from "@/lib/api";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/constants";
import { addDays, formatDateId, startOfDayWIB, todayWIB } from "@/lib/date";
import { notifyAdmins, notifyRetailerUsers } from "@/lib/notification-service";
import {
  assertValidRequestedDate,
  createRetailerOrderSchema,
  dateKeySchema,
} from "@/lib/order-schemas";
import { orderInclude, generateOrderNo, toOrderDTO, type OrderWithRelations } from "@/lib/orders";
import { resolveOrderItems } from "@/lib/order-service";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const listQuerySchema = z.object({
  status: z.string().trim().optional(),
  q: z.string().trim().max(80).optional(),
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const query = parseQuery(request, listQuerySchema);

    const where: Prisma.OrderWhereInput = { retailerId };
    if (query.status) {
      const statuses = query.status.split(",").map((s) => s.trim()).filter(Boolean) as OrderStatus[];
      const invalid = statuses.filter((s) => !ORDER_STATUSES.includes(s));
      if (invalid.length) throw new ApiError(422, `Status tidak dikenal: ${invalid.join(", ")}.`);
      where.status = { in: statuses };
    }
    if (query.q) {
      where.OR = [
        { orderNo: { contains: query.q } },
        { items: { some: { product: { name: { contains: query.q } } } } },
      ];
    }
    if (query.from || query.to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.from) createdAt.gte = startOfDayWIB(query.from);
      if (query.to) createdAt.lt = startOfDayWIB(addDays(query.to, 1));
      where.createdAt = createdAt;
    }

    const limit = query.limit ?? 100;
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return jsonOk({ orders: orders.map((o) => toOrderDTO(o as OrderWithRelations)), total });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const body = await parseBody(request, createRetailerOrderSchema);
    assertValidRequestedDate(body.requestedDate);

    const order = await prisma.$transaction(async (tx) => {
      const resolvedItems = await resolveOrderItems(tx, retailerId, body.items);
      const today = todayWIB();
      const year = Number(today.slice(0, 4));
      const orderNo = await generateOrderNo(tx, year);
      const now = new Date();
      const isSubmit = body.action === "submit";

      const created = await tx.order.create({
        data: {
          orderNo,
          retailerId,
          status: isSubmit ? "Diajukan" : "Draft",
          requestedDate: body.requestedDate,
          submittedAt: isSubmit ? now : null,
          items: { create: resolvedItems },
        },
        include: orderInclude,
      });

      if (isSubmit) {
        await notifyRetailerUsers(tx, retailerId, {
          orderId: created.id,
          type: "order_submitted",
          title: "Pesanan diajukan",
          message: `Pesanan ${orderNo} telah diajukan dan menunggu peninjauan admin distributor. Estimasi pengiriman ${formatDateId(body.requestedDate)}.`,
        });
        await notifyAdmins(tx, {
          orderId: created.id,
          type: "order_needs_review",
          title: "Pesanan baru menunggu persetujuan",
          message: `Pesanan ${orderNo} dari ${user.retailer?.name ?? "retailer"} membutuhkan peninjauan. Tanggal kirim diminta ${formatDateId(body.requestedDate)}.`,
        });
      }

      return created as OrderWithRelations;
    });

    return jsonOk({ order: toOrderDTO(order) }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
