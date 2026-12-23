/**
 * Sinkronisasi artefak AI (metrics.json, predictions.json) ke database melalui Prisma.
 * Dipanggil otomatis oleh ai-service/train.py setelah pelatihan.
 *
 *   npx tsx scripts/sync-ai-artifacts.ts
 */

import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

// PostgreSQL/Supabase: pakai koneksi langsung (DIRECT_URL) bila tersedia; SQLite: DATABASE_URL.
const prisma = new PrismaClient(process.env.DIRECT_URL ? { datasourceUrl: process.env.DIRECT_URL } : undefined);
const ROOT = path.resolve(__dirname, "..");
const ARTIFACT_DIR = path.join(ROOT, "ai-service", "artifacts");

interface MetricsPayload {
  model_version: string;
  model_type: string;
  trained_at: string;
  metrics: {
    mae: number;
    mape: number;
    wape: number;
    baseline_mae: number;
    baseline_mape: number;
    baseline_wape: number;
    improvement_pct: number;
    target_achieved: boolean;
  };
  dataset: { training_rows: number; testing_rows: number };
  [key: string]: unknown;
}

interface PredictionRow {
  retailer_id: string;
  product_id: string;
  date: string;
  predictedDemand: number;
  recommendedQty: number;
  actualQty: number | null;
  modelVersion: string;
  confidence: number | null;
  source: string;
}

async function main() {
  const metricsPath = path.join(ARTIFACT_DIR, "metrics.json");
  const predictionsPath = path.join(ARTIFACT_DIR, "predictions.json");
  if (!fs.existsSync(metricsPath) || !fs.existsSync(predictionsPath)) {
    throw new Error("Artefak AI belum ada. Jalankan `npm run ai:train` terlebih dahulu.");
  }

  const metrics: MetricsPayload = JSON.parse(fs.readFileSync(metricsPath, "utf8"));
  const preds = JSON.parse(fs.readFileSync(predictionsPath, "utf8")) as {
    model_version: string;
    backtest: PredictionRow[];
    latest: PredictionRow[];
  };

  // Validasi referensi retailer & produk
  const [retailers, products] = await Promise.all([
    prisma.retailer.findMany({ select: { id: true } }),
    prisma.product.findMany({ select: { id: true } }),
  ]);
  const retailerIds = new Set(retailers.map((r) => r.id));
  const productIds = new Set(products.map((p) => p.id));

  const allRows = [...preds.backtest, ...preds.latest].filter(
    (r) => retailerIds.has(r.retailer_id) && productIds.has(r.product_id)
  );

  await prisma.modelMetric.upsert({
    where: { modelVersion: metrics.model_version },
    create: {
      modelVersion: metrics.model_version,
      modelType: metrics.model_type,
      mae: metrics.metrics.mae,
      mape: metrics.metrics.mape,
      wape: metrics.metrics.wape,
      baselineMae: metrics.metrics.baseline_mae,
      baselineMape: metrics.metrics.baseline_mape,
      baselineWape: metrics.metrics.baseline_wape,
      improvementPct: metrics.metrics.improvement_pct,
      trainingRows: metrics.dataset.training_rows,
      testingRows: metrics.dataset.testing_rows,
      targetAchieved: metrics.metrics.target_achieved,
      trainedAt: new Date(metrics.trained_at),
      detailsJson: JSON.stringify(metrics),
    },
    update: {
      modelType: metrics.model_type,
      mae: metrics.metrics.mae,
      mape: metrics.metrics.mape,
      wape: metrics.metrics.wape,
      baselineMae: metrics.metrics.baseline_mae,
      baselineMape: metrics.metrics.baseline_mape,
      baselineWape: metrics.metrics.baseline_wape,
      improvementPct: metrics.metrics.improvement_pct,
      trainingRows: metrics.dataset.training_rows,
      testingRows: metrics.dataset.testing_rows,
      targetAchieved: metrics.metrics.target_achieved,
      trainedAt: new Date(metrics.trained_at),
      detailsJson: JSON.stringify(metrics),
    },
  });

  await prisma.prediction.deleteMany();
  const chunkSize = 800;
  for (let i = 0; i < allRows.length; i += chunkSize) {
    const chunk = allRows.slice(i, i + chunkSize).map((r) => ({
      retailerId: r.retailer_id,
      productId: r.product_id,
      date: r.date,
      predictedDemand: r.predictedDemand,
      recommendedQty: r.recommendedQty,
      actualQty: r.actualQty,
      modelVersion: r.modelVersion,
      confidence: r.confidence,
      source: r.source,
    }));
    await prisma.prediction.createMany({ data: chunk });
  }

  // Hapus metrik versi lama agar halaman evaluasi selalu menampilkan model terbaru
  await prisma.modelMetric.deleteMany({ where: { modelVersion: { not: metrics.model_version } } });

  console.log(
    `Tersinkron: model ${metrics.model_version} | MAPE ${metrics.metrics.mape.toFixed(2)}% (baseline ${metrics.metrics.baseline_mape.toFixed(2)}%) | ${allRows.length} prediksi`
  );
}

main()
  .catch((err) => {
    console.error("Sinkronisasi artefak AI gagal:", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
