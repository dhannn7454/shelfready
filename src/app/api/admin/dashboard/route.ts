import { handleRouteError, jsonOk, requireRole } from "@/lib/api";
import { addDays, dayOfWeekMon0, shortDateLabel, toDateKey, todayWIB } from "@/lib/date";
import { orderInclude, toOrderDTO, type OrderWithRelations } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import type { OrderDTO } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PENDING_STATUSES = ["Diajukan", "Dijadwal Ulang"];

export async function GET() {
  try {
    await requireRole("admin");
    const today = todayWIB();

    const [statusGroups, activeRetailers, activeProducts, recentOrdersRaw, allOrdersForTrend] = await Promise.all([
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.retailer.count({ where: { isActive: true } }),
      prisma.product.count({ where: { isActive: true } }),
      prisma.order.findMany({
        where: { status: { in: PENDING_STATUSES } },
        include: orderInclude,
        orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
        take: 6,
      }),
      prisma.order.findMany({
        where: {
          status: { notIn: ["Draft", "Dibatalkan"] },
          createdAt: { gte: new Date(`${addDays(today, -69)}T00:00:00+07:00`) },
        },
        select: {
          createdAt: true,
          status: true,
          items: { select: { qtyOrdered: true, unitPrice: true } },
        },
      }),
    ]);

    const countByStatus: Record<string, number> = {};
    let totalOrders = 0;
    for (const g of statusGroups) {
      countByStatus[g.status] = g._count._all;
      totalOrders += g._count._all;
    }

    const pendingCount = PENDING_STATUSES.reduce((s, st) => s + (countByStatus[st] ?? 0), 0);

    // Volume pesanan per minggu (8 minggu terakhir, Senin–Minggu)
    const buckets: Array<{ weekStart: string; label: string; orders: number; units: number; value: number }> = [];
    const bucketIndex = new Map<string, number>();
    const currentWeekStart = addDays(today, -dayOfWeekMon0(today));
    for (let i = 7; i >= 0; i--) {
      const weekStart = addDays(currentWeekStart, -7 * i);
      bucketIndex.set(weekStart, buckets.length);
      buckets.push({ weekStart, label: shortDateLabel(weekStart), orders: 0, units: 0, value: 0 });
    }
    for (const order of allOrdersForTrend) {
      const key = toDateKey(order.createdAt);
      const weekStart = addDays(key, -dayOfWeekMon0(key));
      const idx = bucketIndex.get(weekStart);
      if (idx === undefined) continue;
      const units = order.items.reduce((s, it) => s + it.qtyOrdered, 0);
      const value = order.items.reduce((s, it) => s + it.qtyOrdered * it.unitPrice, 0);
      buckets[idx].orders += 1;
      buckets[idx].units += units;
      buckets[idx].value += value;
    }

    const queuePreview: OrderDTO[] = (recentOrdersRaw as OrderWithRelations[]).map(toOrderDTO);

    const statusDistribution = Object.entries(countByStatus)
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count);

    return jsonOk({
      stats: {
        totalOrders,
        pending: pendingCount,
        newQueue: countByStatus["Diajukan"] ?? 0,
        rescheduled: countByStatus["Dijadwal Ulang"] ?? 0,
        approved: countByStatus["Disetujui"] ?? 0,
        shipping: countByStatus["Dikirim"] ?? 0,
        completed: countByStatus["Diterima"] ?? 0,
        rejected: countByStatus["Ditolak"] ?? 0,
        cancelled: countByStatus["Dibatalkan"] ?? 0,
        draft: countByStatus["Draft"] ?? 0,
        activeRetailers,
        activeProducts,
        needsAction: pendingCount + (countByStatus["Disetujui"] ?? 0),
      },
      weeklyVolume: buckets,
      statusDistribution,
      queuePreview,
      today,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
