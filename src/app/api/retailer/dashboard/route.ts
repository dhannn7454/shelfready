import { handleRouteError, jsonOk, requireRole, requireRetailerId } from "@/lib/api";
import { getRecommendationsForRetailer } from "@/lib/ai";
import { addDays, dateRange, shortDateLabel, todayWIB } from "@/lib/date";
import { stockTone } from "@/lib/format";
import { orderInclude, toOrderDTO, type OrderWithRelations } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import type { OrderDTO } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIVE_STATUSES = ["Diajukan", "Disetujui", "Dijadwal Ulang", "Dikirim"];

export async function GET() {
  try {
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const today = todayWIB();
    const start13 = addDays(today, -13);
    const start6 = addDays(today, -6);
    const last7Dates = dateRange(start6, today);
    const prev7Dates = dateRange(start13, addDays(today, -7));

    const [retailer, products, logs, activeOrdersRaw, recResult] = await Promise.all([
      prisma.retailer.findUnique({
        where: { id: retailerId },
        select: { id: true, code: true, name: true, type: true, city: true, area: true },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          sku: true,
          name: true,
          brand: true,
          category: true,
          packaging: true,
          unitSize: true,
          unitsPerCase: true,
          price: true,
          accent: true,
        },
      }),
      prisma.salesLog.findMany({
        where: { retailerId, date: { gte: start13, lte: today } },
        orderBy: { date: "asc" },
        select: { productId: true, date: true, qtySold: true, stockEnd: true },
      }),
      prisma.order.findMany({
        where: { retailerId, status: { in: ACTIVE_STATUSES } },
        include: orderInclude,
        orderBy: { updatedAt: "desc" },
        take: 12,
      }),
      getRecommendationsForRetailer(retailerId),
    ]);

    const activeOrders: OrderDTO[] = (activeOrdersRaw as OrderWithRelations[]).map(toOrderDTO);

    // ── Penjualan mingguan ────────────────────────────────────────────────
    const salesByDate = new Map<string, number>();
    for (const log of logs) {
      salesByDate.set(log.date, (salesByDate.get(log.date) ?? 0) + log.qtySold);
    }
    const weeklySales = last7Dates.map((date) => ({
      date,
      label: shortDateLabel(date),
      qty: salesByDate.get(date) ?? 0,
    }));
    const weeklyTotal = weeklySales.reduce((s, d) => s + d.qty, 0);
    const prevWeeklyTotal = prev7Dates.reduce((s, d) => s + (salesByDate.get(d) ?? 0), 0);
    const weeklyChangePct = prevWeeklyTotal > 0 ? ((weeklyTotal - prevWeeklyTotal) / prevWeeklyTotal) * 100 : null;

    // ── Stok & risiko per produk ──────────────────────────────────────────
    const logsByProduct = new Map<string, typeof logs>();
    for (const log of logs) {
      const list = logsByProduct.get(log.productId);
      if (list) list.push(log);
      else logsByProduct.set(log.productId, [log]);
    }

    const stockByProduct = new Map<string, { stock: number; lastDate: string; avgDaily: number }>();
    let totalStock = 0;
    for (const product of products) {
      const plogs = logsByProduct.get(product.id) ?? [];
      if (!plogs.length) continue;
      const latest = plogs[plogs.length - 1];
      const sum7 = plogs.filter((l) => l.date >= start6).reduce((s, l) => s + l.qtySold, 0);
      const avgDaily = sum7 / 7;
      stockByProduct.set(product.id, { stock: latest.stockEnd, lastDate: latest.date, avgDaily });
      totalStock += latest.stockEnd;
    }

    const riskProducts = products
      .map((product) => {
        const s = stockByProduct.get(product.id);
        if (!s) return null;
        const tone = stockTone(s.stock, s.avgDaily);
        if (tone.tone === "safe") return null;
        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          brand: product.brand,
          category: product.category,
          packaging: product.packaging,
          unitSize: product.unitSize,
          accent: product.accent,
          stock: s.stock,
          avgDaily: Number(s.avgDaily.toFixed(1)),
          daysCover: Number(tone.days.toFixed(1)),
          tone: tone.tone,
          label: tone.label,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => (a.tone === b.tone ? a.daysCover - b.daysCover : a.tone === "critical" ? -1 : 1));

    // ── Rekomendasi AI ────────────────────────────────────────────────────
    const recByProduct = new Map(recResult.items.map((r) => [r.productId, r]));
    const aiItems = products
      .map((product) => {
        const rec = recByProduct.get(product.id);
        if (!rec) return null;
        const stock = stockByProduct.get(product.id);
        // Produk tanpa data penjualan/stok (mis. toko baru atau SKU baru dari admin) tidak dianggap kritis;
        // ia baru masuk daftar "perlu dipesan" setelah memiliki histori dan rekomendasi > 0.
        const tone = stock ? stockTone(stock.stock, stock.avgDaily) : { tone: "safe" as const, days: 99, label: "Belum ada data stok" };
        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          brand: product.brand,
          category: product.category,
          packaging: product.packaging,
          unitSize: product.unitSize,
          accent: product.accent,
          price: product.price,
          unitsPerCase: product.unitsPerCase,
          stock: rec.currentStock,
          avgDaily: Number((stock?.avgDaily ?? 0).toFixed(1)),
          daysCover: Number((Number.isFinite(tone.days) ? Math.min(tone.days, 99) : 99).toFixed(1)),
          tone: tone.tone,
          predictedDemand7d: rec.predictedDemand7d,
          recommendedQty: rec.recommendedQty,
          cases: rec.cases,
          confidence: rec.confidence,
          confidenceLabel: rec.confidenceLabel,
          reason: rec.reason,
          source: rec.source,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const recommendedPositive = aiItems
      .filter((x) => x.recommendedQty > 0)
      .sort((a, b) => a.daysCover - b.daysCover || b.recommendedQty * b.price - a.recommendedQty * a.price);

    const needToOrder = [...recommendedPositive, ...aiItems.filter((x) => x.recommendedQty === 0 && x.tone !== "safe")]
      .filter((x, index, arr) => arr.findIndex((y) => y.productId === x.productId) === index)
      .slice(0, 6);

    // ── Pengiriman berikutnya ─────────────────────────────────────────────
    const deliveryCandidates = activeOrders
      .filter((o) => ["Disetujui", "Dikirim", "Dijadwal Ulang"].includes(o.status))
      .map((o) => ({ ...o, effectiveDate: o.approvedDate ?? o.requestedDate }))
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    const next = deliveryCandidates[0];
    const nextDelivery = next
      ? {
          orderId: next.id,
          orderNo: next.orderNo,
          status: next.status,
          date: next.effectiveDate,
          requestedDate: next.requestedDate,
          totalItems: next.items.length,
          totalQty: next.totalQty,
          total: next.total,
        }
      : null;

    const queuePreview = activeOrders
      .slice()
      .sort((a, b) => (b.submittedAt ?? b.createdAt).localeCompare(a.submittedAt ?? a.createdAt))
      .slice(0, 4);

    return jsonOk({
      retailer: retailer ?? { id: retailerId, name: user.retailer?.name ?? "Retailer", code: "", type: "warung", city: "", area: "" },
      stats: {
        totalStock,
        activeOrders: activeOrders.length,
        riskCount: riskProducts.length,
        criticalRiskCount: riskProducts.filter((r) => r.tone === "critical").length,
        aiRecommendedProducts: recommendedPositive.length,
        aiRecommendedUnits: recommendedPositive.reduce((s, x) => s + x.recommendedQty, 0),
        weeklyTotal,
        weeklyChangePct,
      },
      weeklySales,
      riskProducts: riskProducts.slice(0, 6),
      recommendations: {
        source: recResult.source,
        modelVersion: recResult.modelVersion,
        fallback: recResult.fallback,
        fallbackReason: recResult.fallbackReason ?? null,
        latencyMs: recResult.latencyMs,
        items: recommendedPositive.slice(0, 4),
      },
      needToOrder,
      nextDelivery,
      activeOrders: queuePreview,
      asOfDate: recResult.items[0]?.asOfDate ?? today,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
