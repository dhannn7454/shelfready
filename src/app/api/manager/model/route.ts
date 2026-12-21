import { handleRouteError, jsonOk, requireRole } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireRole("manager");

    const [metric, backtestCount, latestPrediction, latest] = await Promise.all([
      prisma.modelMetric.findFirst({ orderBy: { trainedAt: "desc" } }),
      prisma.prediction.count({ where: { actualQty: { not: null } } }),
      prisma.prediction.findFirst({
        where: { actualQty: null },
        orderBy: { date: "desc" },
        select: { date: true, modelVersion: true },
      }),
      prisma.prediction.findFirst({ where: { actualQty: null }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ]);

    if (!metric) {
      return jsonOk({ available: false, message: "Model AI belum dilatih. Jalankan `npm run ai:train` lalu muat ulang halaman." });
    }

    let details: Record<string, any> = {};
    try {
      details = JSON.parse(metric.detailsJson);
    } catch {
      details = {};
    }

    return jsonOk({
      available: true,
      metric: {
        modelVersion: metric.modelVersion,
        modelType: metric.modelType,
        mae: metric.mae,
        mape: metric.mape,
        wape: metric.wape,
        baselineMae: metric.baselineMae,
        baselineMape: metric.baselineMape,
        baselineWape: metric.baselineWape,
        improvementPct: metric.improvementPct,
        trainingRows: metric.trainingRows,
        testingRows: metric.testingRows,
        targetAchieved: metric.targetAchieved,
        trainedAt: metric.trainedAt.toISOString(),
        targetImprovementPct: details?.metrics?.target_improvement_pct ?? 20,
      },
      dataset: details.dataset ?? null,
      candidates: details.candidate_results ?? [],
      byRetailerType: details.by_retailer_type ?? [],
      featureImportance: (details.feature_importance ?? []).slice(0, 12),
      seriesCurve: details.series_curve ?? [],
      examples: details.examples ?? { correct: [], wrong: [] },
      targetDefinition: details.target_definition ?? null,
      splitMethod: details.split_method ?? null,
      dbStats: {
        backtestPredictions: backtestCount,
        latestPredictionDate: latestPrediction?.date ?? null,
        latestPredictionGeneratedAt: latest?.createdAt.toISOString() ?? null,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
