import { handleRouteError, jsonOk, requireRole, requireRetailerId } from "@/lib/api";
import { getRecommendationsForRetailer } from "@/lib/ai";
import { prisma } from "@/lib/prisma";
import { todayWIB } from "@/lib/date";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/retailer/recommendations
 * Katalog produk aktif + rekomendasi AI (atau fallback baseline berlabel "Estimasi Sederhana").
 * retailerId selalu diambil dari sesi, bukan dari parameter request.
 */
export async function GET() {
  try {
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);

    const [result, products] = await Promise.all([
      getRecommendationsForRetailer(retailerId),
      prisma.product.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const recByProduct = new Map(result.items.map((item) => [item.productId, item]));
    const asOfDate = result.items[0]?.asOfDate ?? todayWIB();

    const catalog = products.map((p) => {
      const rec = recByProduct.get(p.id);
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        category: p.category,
        packaging: p.packaging,
        unitSize: p.unitSize,
        unitsPerCase: p.unitsPerCase,
        price: p.price,
        accent: p.accent,
        description: p.description,
        isActive: p.isActive,
        stock: rec?.currentStock ?? 0,
        stockUpdatedAt: asOfDate,
        recommendation: rec
          ? {
              predictedDemand7d: rec.predictedDemand7d,
              safetyStock: rec.safetyStock,
              recommendedQty: rec.recommendedQty,
              cases: rec.cases,
              confidence: rec.confidence,
              confidenceLabel: rec.confidenceLabel,
              reason: rec.reason,
              source: rec.source,
              modelVersion: rec.modelVersion,
            }
          : {
              predictedDemand7d: 0,
              safetyStock: 0,
              recommendedQty: 0,
              cases: 0,
              confidence: 0.4,
              confidenceLabel: "Estimasi Sederhana",
              reason: "Belum ada data histori penjualan untuk produk ini.",
              source: "fallback" as const,
              modelVersion: "baseline-ma4-fallback",
            },
      };
    });

    return jsonOk({
      meta: {
        source: result.source,
        modelVersion: result.modelVersion,
        latencyMs: result.latencyMs,
        fallback: result.fallback,
        fallbackReason: result.fallbackReason ?? null,
        asOfDate,
        generatedAt: new Date().toISOString(),
        productCount: catalog.length,
      },
      products: catalog,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
