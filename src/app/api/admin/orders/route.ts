import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ApiError, handleRouteError, jsonOk, parseQuery, requireRole } from "@/lib/api";
import { AREAS, ORDER_STATUSES, RETAILER_TYPES, type OrderStatus } from "@/lib/constants";
import { addDays, startOfDayWIB } from "@/lib/date";
import { orderInclude, toOrderDTO, type OrderWithRelations } from "@/lib/orders";
import { dateKeySchema } from "@/lib/order-schemas";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.string().trim().optional(),
  q: z.string().trim().max(80).optional(),
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
  type: z.enum(["all", ...RETAILER_TYPES]).optional(),
  area: z.enum(["all", ...AREAS]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export async function GET(request: Request) {
  try {
    await requireRole("admin");
    const query = parseQuery(request, querySchema);

    const where: Prisma.OrderWhereInput = {};
    if (query.status && query.status !== "Semua") {
      if (query.status === "Antrean") {
        where.status = { in: ["Diajukan", "Dijadwal Ulang"] };
      } else {
        const statuses = query.status.split(",").map((s) => s.trim()).filter(Boolean) as OrderStatus[];
        const invalid = statuses.filter((s) => !ORDER_STATUSES.includes(s));
        if (invalid.length) throw new ApiError(422, `Status tidak dikenal: ${invalid.join(", ")}.`);
        where.status = { in: statuses };
      }
    }
    if (query.q) {
      where.OR = [
        { orderNo: { contains: query.q } },
        { retailer: { name: { contains: query.q } } },
        { retailer: { code: { contains: query.q } } },
      ];
    }
    if (query.from || query.to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.from) createdAt.gte = startOfDayWIB(query.from);
      if (query.to) createdAt.lt = startOfDayWIB(addDays(query.to, 1));
      where.createdAt = createdAt;
    }
    if ((query.type && query.type !== "all") || (query.area && query.area !== "all")) {
      where.retailer = {
        ...(query.type && query.type !== "all" ? { type: query.type } : {}),
        ...(query.area && query.area !== "all" ? { area: query.area } : {}),
      };
    }

    const limit = query.limit ?? 150;
    const [orders, total, allTotal, statusGroups] = await Promise.all([
      prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      // total sesuai filter yang dikirim (mis. status tab aktif)
      prisma.order.count({ where }),
      // total keseluruhan tanpa filter (dipakai badge tab "Semua")
      prisma.order.count(),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);

    const counts: Record<string, number> = {};
    for (const g of statusGroups) counts[g.status] = g._count._all;

    return jsonOk({
      orders: orders.map((o) => toOrderDTO(o as OrderWithRelations)),
      total,
      allTotal,
      counts,
      limit,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
