import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { addDays, monthKeyLabel, startOfDayWIB, todayWIB } from "./date";
import {
  buildOrderTrend,
  computeAdoption,
  computeAvgProcessingMinutes,
  computeOnTimeRate,
  computeOrderVolume,
  computeStatusDistribution,
  computeStockRates,
  daysOfCover,
  isCountedOrder,
  KPI_REFERENCE,
} from "./kpi";
import type {
  CategorySalesRow,
  FilterArea,
  FilterType,
  ManagerAnalytics,
  ManagerFilterState,
  PeriodKey,
  ProductSalesRow,
  RetailerRiskRow,
} from "@/types/analytics";

export const PERIOD_DAYS: Record<PeriodKey, number> = {
  "30d": 30,
  "90d": 90,
  "180d": 180,
  "365d": 365,
  all: 365,
};

export const PERIOD_LABEL: Record<PeriodKey, string> = {
  "30d": "30 hari terakhir",
  "90d": "90 hari terakhir",
  "180d": "6 bulan terakhir",
  "365d": "12 bulan terakhir",
  all: "Semua data (12 bulan)",
};

export function resolvePeriod(period: PeriodKey, today: string = todayWIB()) {
  const days = PERIOD_DAYS[period];
  const startDate = addDays(today, -(days - 1));
  return {
    startDate,
    endDate: today,
    days,
    granularity: (period === "30d" || period === "90d" ? "week" : "month") as "week" | "month",
    label: PERIOD_LABEL[period],
  };
}

type Num = number | bigint | string | null;

function toNumber(value: Num): number {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

interface StockMonthRow {
  month: string;
  total_days: Num;
  stockout_days: Num;
  overstock_days: Num;
}

interface ProductSalesRaw {
  product_id: string;
  product_name: string;
  sku: string;
  category: string;
  accent: string;
  qty_sold: Num;
}

interface RiskRaw {
  retailer_id: string;
  product_id: string;
  date: string;
  stock_end: Num;
  avg7: Num;
}

/**
 * Menghitung seluruh analitik manajer untuk filter periode, tipe retailer, dan wilayah.
 * Sumber: orders (Prisma) + agregasi SQL sales_logs (window function untuk overstock & risiko).
 */
export async function getManagerAnalytics(filter: ManagerFilterState): Promise<ManagerAnalytics> {
  const today = todayWIB();
  const period = resolvePeriod(filter.period, today);
  const { startDate, endDate, granularity } = period;

  const typeFilter = filter.type !== "all" ? Prisma.sql`AND r.type = ${filter.type}` : Prisma.empty;
  const areaFilter = filter.area !== "all" ? Prisma.sql`AND r.area = ${filter.area}` : Prisma.empty;

  const stockLookback = addDays(startDate, -13);
  const riskLookback = addDays(today, -13);

  const retailerWhere: Prisma.RetailerWhereInput = {
    ...(filter.type !== "all" ? { type: filter.type } : {}),
    ...(filter.area !== "all" ? { area: filter.area } : {}),
  };

  const orderWhere: Prisma.OrderWhereInput = {
    createdAt: { gte: startOfDayWIB(startDate), lt: startOfDayWIB(addDays(endDate, 1)) },
    ...(filter.type !== "all" || filter.area !== "all" ? { retailer: retailerWhere } : {}),
  };

  const [stockMonthlyRaw, productSalesRaw, riskRaw, orders, retailers, products, latestModel] = await Promise.all([
    prisma.$queryRaw<StockMonthRow[]>(Prisma.sql`
      SELECT t.month AS month,
             COUNT(*) AS total_days,
             SUM(t.is_stockout) AS stockout_days,
             SUM(t.is_overstock) AS overstock_days
      FROM (
        SELECT w.date AS date,
               substr(w.date, 1, 7) AS month,
               CASE WHEN w.stock_end = 0 THEN 1 ELSE 0 END AS is_stockout,
               CASE WHEN w.avg14 > 0 AND w.stock_end > 14 * w.avg14 THEN 1 ELSE 0 END AS is_overstock
        FROM (
          SELECT s.retailer_id AS retailer_id,
                 s.product_id AS product_id,
                 s.date AS date,
                 s.stock_end AS stock_end,
                 AVG(s.qty_sold) OVER (
                   PARTITION BY s.retailer_id, s.product_id
                   ORDER BY s.date
                   ROWS BETWEEN 13 PRECEDING AND CURRENT ROW
                 ) AS avg14
          FROM sales_logs s
          JOIN retailers r ON r.id = s.retailer_id
          WHERE s.date >= ${stockLookback} AND s.date <= ${endDate}
          ${typeFilter}
          ${areaFilter}
        ) w
        WHERE w.date >= ${startDate}
      ) t
      GROUP BY t.month
      ORDER BY t.month ASC
    `),
    prisma.$queryRaw<ProductSalesRaw[]>(Prisma.sql`
      SELECT p.id AS product_id,
             p.name AS product_name,
             p.sku AS sku,
             p.category AS category,
             p.accent AS accent,
             SUM(s.qty_sold) AS qty_sold
      FROM sales_logs s
      JOIN products p ON p.id = s.product_id
      JOIN retailers r ON r.id = s.retailer_id
      WHERE s.date >= ${startDate} AND s.date <= ${endDate}
      ${typeFilter}
      ${areaFilter}
      GROUP BY p.id, p.name, p.sku, p.category, p.accent
      ORDER BY qty_sold DESC
    `),
    prisma.$queryRaw<RiskRaw[]>(Prisma.sql`
      SELECT retailer_id, product_id, date, stock_end, avg7
      FROM (
        SELECT s.retailer_id AS retailer_id,
               s.product_id AS product_id,
               s.date AS date,
               s.stock_end AS stock_end,
               AVG(s.qty_sold) OVER (
                 PARTITION BY s.retailer_id, s.product_id
                 ORDER BY s.date
                 ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
               ) AS avg7,
               ROW_NUMBER() OVER (
                 PARTITION BY s.retailer_id, s.product_id
                 ORDER BY s.date DESC
               ) AS rn
        FROM sales_logs s
        WHERE s.date >= ${riskLookback} AND s.date <= ${today}
      ) t
      WHERE rn = 1
    `),
    prisma.order.findMany({
      where: orderWhere,
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        submittedAt: true,
        approvedAt: true,
        requestedDate: true,
        approvedDate: true,
        deliveredDate: true,
        items: { select: { qtyOrdered: true, qtyRecommended: true, unitPrice: true } },
        retailer: { select: { id: true, code: true, name: true, type: true, area: true } },
      },
    }),
    prisma.retailer.findMany({
      select: { id: true, code: true, name: true, type: true, area: true },
    }),
    prisma.product.findMany({ select: { id: true, sku: true, name: true, unitsPerCase: true } }),
    prisma.modelMetric.findFirst({ orderBy: { trainedAt: "desc" } }),
  ]);

  // ── Stok: stockout, overstock, tren bulanan ─────────────────────────────
  const stockRows = stockMonthlyRaw.map((row) => ({
    month: row.month,
    totalDays: toNumber(row.total_days),
    stockoutDays: toNumber(row.stockout_days),
    overstockDays: toNumber(row.overstock_days),
  }));
  const stockTotals = computeStockRates(stockRows);
  const stockTrend = stockRows.map((row) => ({
    month: row.month,
    label: monthKeyLabel(`${row.month}-01`),
    totalDays: row.totalDays,
    stockoutDays: row.stockoutDays,
    overstockDays: row.overstockDays,
    stockoutRate: row.totalDays > 0 ? row.stockoutDays / row.totalDays : null,
    overstockRate: row.totalDays > 0 ? row.overstockDays / row.totalDays : null,
  }));

  // ── Pesanan: volume, ketepatan jadwal, waktu proses, adopsi AI, tren ────
  const volume = computeOrderVolume(orders);
  const onTime = computeOnTimeRate(orders);
  const processing = computeAvgProcessingMinutes(orders);
  const adoption = computeAdoption(orders);
  const statusCounts = computeStatusDistribution(orders);
  const orderTrend = buildOrderTrend(orders, startDate, endDate, granularity);
  const statusDistribution = Object.entries(statusCounts)
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count);

  // ── Penjualan per produk & kategori ──────────────────────────────────────
  const salesByProduct: ProductSalesRow[] = productSalesRaw.map((row) => ({
    productId: row.product_id,
    productName: row.product_name,
    sku: row.sku,
    category: row.category,
    accent: row.accent,
    qtySold: toNumber(row.qty_sold),
  }));
  const categoryMap = new Map<string, number>();
  for (const row of salesByProduct) {
    categoryMap.set(row.category, (categoryMap.get(row.category) ?? 0) + row.qtySold);
  }
  const byCategory: CategorySalesRow[] = Array.from(categoryMap.entries())
    .map(([category, qtySold]) => ({ category, qtySold }))
    .sort((a, b) => b.qtySold - a.qtySold);

  // ── Distribusi berdasarkan pesanan (wilayah, tipe, retailer teratas) ─────
  const areaMap = new Map<string, { orders: number; units: number; value: number }>();
  const typeMap = new Map<string, { orders: number; units: number; value: number }>();
  const retailerMap = new Map<string, { retailerId: string; name: string; area: string; type: string; orders: number; units: number; value: number }>();

  for (const order of orders) {
    if (!isCountedOrder(order.status)) continue;
    const units = order.items.reduce((s, it) => s + it.qtyOrdered, 0);
    const value = order.items.reduce((s, it) => s + it.qtyOrdered * it.unitPrice, 0);

    const a = areaMap.get(order.retailer.area) ?? { orders: 0, units: 0, value: 0 };
    a.orders += 1;
    a.units += units;
    a.value += value;
    areaMap.set(order.retailer.area, a);

    const t = typeMap.get(order.retailer.type) ?? { orders: 0, units: 0, value: 0 };
    t.orders += 1;
    t.units += units;
    t.value += value;
    typeMap.set(order.retailer.type, t);

    const r = retailerMap.get(order.retailer.id) ?? {
      retailerId: order.retailer.id,
      name: order.retailer.name,
      area: order.retailer.area,
      type: order.retailer.type,
      orders: 0,
      units: 0,
      value: 0,
    };
    r.orders += 1;
    r.units += units;
    r.value += value;
    retailerMap.set(order.retailer.id, r);
  }

  const byArea = Array.from(areaMap.entries())
    .map(([area, v]) => ({ area, ...v }))
    .sort((a, b) => b.value - a.value || b.orders - a.orders);
  const byType = Array.from(typeMap.entries())
    .map(([type, v]) => ({ type, ...v }))
    .sort((a, b) => b.value - a.value);
  const topRetailers = Array.from(retailerMap.values())
    .sort((a, b) => b.value - a.value || b.orders - a.orders)
    .slice(0, 8);

  // ── Retailer berisiko kehabisan stok (snapshot stok terkini) ─────────────
  const retailerById = new Map(retailers.map((r) => [r.id, r]));
  const productById = new Map(products.map((p) => [p.id, p]));
  interface RiskAgg {
    critical: number;
    low: number;
    totalStock: number;
    worstProduct: string;
    worstDays: number;
    hasWorst: boolean;
  }
  const riskByRetailer = new Map<string, RiskAgg>();
  let evaluatedProducts = 0;

  for (const row of riskRaw) {
    const retailer = retailerById.get(row.retailer_id);
    if (!retailer) continue;
    if (filter.type !== "all" && retailer.type !== filter.type) continue;
    if (filter.area !== "all" && retailer.area !== filter.area) continue;
    evaluatedProducts += 1;

    const stock = toNumber(row.stock_end);
    const avg7 = toNumber(row.avg7);
    const days = daysOfCover(stock, avg7);
    const agg = riskByRetailer.get(retailer.id) ?? {
      critical: 0,
      low: 0,
      totalStock: 0,
      worstProduct: "",
      worstDays: 99,
      hasWorst: false,
    };
    agg.totalStock += stock;
    if (stock <= 0 || days < 1.5) agg.critical += 1;
    else if (days < 4) agg.low += 1;

    if (stock <= 0 || days < 4) {
      if (!agg.hasWorst || days < agg.worstDays) {
        agg.hasWorst = true;
        agg.worstDays = days;
        agg.worstProduct = productById.get(row.product_id)?.name ?? "Produk";
      }
    }
    riskByRetailer.set(retailer.id, agg);
  }

  const riskRetailers: RetailerRiskRow[] = Array.from(riskByRetailer.entries())
    .map(([retailerId, agg]) => {
      const r = retailerById.get(retailerId)!;
      return {
        retailerId,
        retailerName: r.name,
        retailerCode: r.code,
        type: r.type,
        area: r.area,
        criticalProducts: agg.critical,
        lowProducts: agg.low,
        totalStock: agg.totalStock,
        worstProduct: agg.worstProduct || "-",
        worstDaysCover: Number((Number.isFinite(agg.worstDays) ? Math.min(agg.worstDays, 99) : 99).toFixed(1)),
        riskScore: agg.critical * 2 + agg.low,
      };
    })
    .filter((r) => r.riskScore > 0)
    .sort((a, b) => b.riskScore - a.riskScore || a.worstDaysCover - b.worstDaysCover);

  // ── Akurasi model AI ─────────────────────────────────────────────────────
  const aiMape = latestModel ? latestModel.mape : null;
  const baselineMape = latestModel ? latestModel.baselineMape : null;
  const improvementPct = latestModel ? latestModel.improvementPct : null;
  const targetAchieved = latestModel ? latestModel.targetAchieved : null;

  return {
    generatedAt: new Date().toISOString(),
    filters: {
      period: filter.period,
      type: filter.type,
      area: filter.area,
      startDate,
      endDate,
      granularity,
      label: period.label,
    },
    kpis: {
      volume: {
        units: volume.units,
        value: volume.value,
        orders: volume.orders,
        avgOrderValue: volume.orders > 0 ? volume.value / volume.orders : null,
      },
      stockout: {
        actual: stockTotals.stockoutRate,
        baseline: KPI_REFERENCE.stockout.baseline,
        target: KPI_REFERENCE.stockout.target,
        achieved: stockTotals.stockoutRate === null ? null : stockTotals.stockoutRate <= KPI_REFERENCE.stockout.target,
        totalDays: stockTotals.totalDays,
        stockoutDays: stockTotals.stockoutDays,
      },
      overstock: {
        actual: stockTotals.overstockRate,
        baseline: KPI_REFERENCE.overstock.baseline,
        target: KPI_REFERENCE.overstock.target,
        achieved: stockTotals.overstockRate === null ? null : stockTotals.overstockRate <= KPI_REFERENCE.overstock.target,
        totalDays: stockTotals.totalDays,
        overstockDays: stockTotals.overstockDays,
      },
      schedule: {
        actual: onTime.rate,
        baseline: KPI_REFERENCE.schedule.baseline,
        target: KPI_REFERENCE.schedule.target,
        achieved: onTime.rate === null ? null : onTime.rate >= KPI_REFERENCE.schedule.target,
        total: onTime.total,
        onTime: onTime.onTime,
      },
      processing: {
        actualMinutes: processing.avgMinutes,
        baselineMinutes: KPI_REFERENCE.processing.baselineMinutes,
        targetMinutes: KPI_REFERENCE.processing.targetMinutes,
        achieved: processing.avgMinutes === null ? null : processing.avgMinutes <= KPI_REFERENCE.processing.targetMinutes,
        sampleCount: processing.count,
      },
      adoption: {
        actual: adoption.adoptionRate,
        itemsWithRecommendation: adoption.itemsWithRecommendation,
        followed: adoption.followed,
        adjusted: adoption.adjusted,
        avgCloseness: adoption.avgCloseness,
      },
      modelAccuracy: {
        actualAccuracyPct: aiMape !== null ? 100 - aiMape : null,
        mape: aiMape,
        baselineMape,
        improvementPct,
        targetLowPct: KPI_REFERENCE.mape.targetLowPct,
        targetHighPct: KPI_REFERENCE.mape.targetHighPct,
        targetAchieved: aiMape === null ? null : aiMape <= KPI_REFERENCE.mape.targetHighPct,
        modelVersion: latestModel?.modelVersion ?? null,
        trainedAt: latestModel?.trainedAt.toISOString() ?? null,
      },
    },
    orderTrend,
    stockTrend,
    salesByProduct,
    statusDistribution,
    comparison: {
      aiMape,
      baselineMape,
      improvementPct,
      targetImprovementPct: 20,
      targetAchieved,
    },
    distribution: {
      byArea,
      byType,
      byCategory,
      topRetailers,
    },
    riskRetailers: riskRetailers.slice(0, 12),
    riskSummary: {
      atRiskRetailers: riskRetailers.length,
      criticalRetailers: riskRetailers.filter((r) => r.criticalProducts > 0).length,
      evaluatedProducts,
      snapshotStart: riskLookback,
    },
    ordersInPeriod: orders.length,
    modelVersion: latestModel?.modelVersion ?? null,
  };
}

export function parseManagerFilter(params: { period?: string | null; type?: string | null; area?: string | null }): ManagerFilterState {
  const period: PeriodKey = (["30d", "90d", "180d", "365d", "all"] as const).includes(params.period as PeriodKey)
    ? (params.period as PeriodKey)
    : "90d";
  const type: FilterType = (["all", "warung", "minimarket", "restoran"] as const).includes(params.type as FilterType)
    ? (params.type as FilterType)
    : "all";
  const area: FilterArea = (["all", "Denpasar", "Badung", "Gianyar", "Tabanan"] as const).includes(params.area as FilterArea)
    ? (params.area as FilterArea)
    : "all";
  return { period, type, area };
}
