/**
 * Klien layanan AI ShelfReady.
 * Mengambil rekomendasi dari FastAPI `/predict`; bila gagal/timeout,
 * menghitung fallback baseline Moving Average 4 minggu dengan label "Estimasi Sederhana".
 */

import { z } from "zod";
import { prisma } from "./prisma";
import { addDays, todayWIB } from "./date";
import {
  FALLBACK_LABEL,
  recommendOrder,
  type RecommendationItem,
  type RecommendationResult,
} from "./recommendation";

const FALLBACK_MODEL_VERSION = "baseline-ma4-fallback";

const aiResponseSchema = z.object({
  model_version: z.string(),
  source: z.string().optional(),
  latency_ms: z.number().optional(),
  items: z.array(
    z.object({
      retailer_id: z.string(),
      product_id: z.string(),
      predicted_demand_7d: z.number(),
      safety_stock: z.number(),
      recommended_qty: z.number(),
      cases: z.number().optional(),
      units_per_case: z.number().optional(),
      confidence: z.number(),
      confidence_label: z.string(),
      reason: z.string(),
      model_version: z.string().optional(),
      source: z.string().optional(),
    })
  ),
});

type LogRow = { productId: string; date: string; qtySold: number; promoFlag: boolean; stockEnd: number };

interface ProductRow {
  id: string;
  name: string;
  category: string;
  unitsPerCase: number;
}

function buildFallbackItem(
  product: ProductRow,
  productLogs: LogRow[],
  asOfDate: string,
  reasonPrefix?: string
): RecommendationItem {
  const sorted = [...productLogs].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) {
    // Toko/produk baru tanpa histori: jangan mengarang prediksi; rekomendasi 0 dengan penjelasan.
    return {
      productId: product.id,
      asOfDate,
      predictedDemand7d: 0,
      safetyStock: 0,
      recommendedQty: 0,
      cases: 0,
      unitsPerCase: product.unitsPerCase,
      confidence: 0.35,
      confidenceLabel: FALLBACK_LABEL,
      reason: `${reasonPrefix ? reasonPrefix + " " : ""}Belum ada histori penjualan untuk ${product.name}. Catat penjualan dan stok harian terlebih dahulu agar rekomendasi dapat dihitung.`,
      source: "fallback",
      modelVersion: FALLBACK_MODEL_VERSION,
      currentStock: 0,
    };
  }
  const last = sorted[sorted.length - 1];
  const currentStock = last ? Math.max(0, last.stockEnd) : 0;
  const last28 = sorted.slice(-28).map((l) => l.qtySold);
  const avgDaily = last28.length > 0 ? last28.reduce((s, v) => s + v, 0) / last28.length : 0;
  const predicted = avgDaily * 7;
  const rec = recommendOrder(predicted, currentStock, product.unitsPerCase);
  const cover = avgDaily > 0.2 ? currentStock / avgDaily : currentStock > 0 ? 99 : 0;

  const stockText =
    currentStock <= 0
      ? "stok saat ini habis"
      : cover < 2.5
        ? `stok saat ini tinggal ${currentStock} unit (sekitar ${cover.toFixed(1)} hari penjualan)`
        : cover < 5
          ? `stok saat ini ${currentStock} unit, di bawah perkiraan kebutuhan 7 hari`
          : `stok saat ini ${currentStock} unit masih mencukupi sebagian besar kebutuhan`;

  const reason =
    rec.recommendedQty > 0
      ? `${reasonPrefix ? reasonPrefix + " " : ""}Estimasi sederhana (rata-rata 4 minggu) merekomendasikan ${rec.recommendedQty} unit ${product.name} karena rata-rata penjualan ${avgDaily.toFixed(1)} unit/hari, prediksi kebutuhan 7 hari ${Math.round(predicted)} unit, dan ${stockText}.`
      : `${reasonPrefix ? reasonPrefix + " " : ""}Estimasi sederhana (rata-rata 4 minggu): belum perlu memesan ${product.name} karena prediksi kebutuhan 7 hari sekitar ${Math.round(predicted)} unit dan ${stockText}.`;

  return {
    productId: product.id,
    asOfDate,
    predictedDemand7d: rec.predictedDemand7d,
    safetyStock: rec.safetyStock,
    recommendedQty: rec.recommendedQty,
    cases: rec.cases,
    unitsPerCase: product.unitsPerCase,
    confidence: 0.5,
    confidenceLabel: FALLBACK_LABEL,
    reason,
    source: "fallback",
    modelVersion: FALLBACK_MODEL_VERSION,
    currentStock,
  };
}

/**
 * Mengambil rekomendasi untuk seluruh produk aktif milik seorang retailer.
 * retailerId WAJIB berasal dari sesi (bukan dari parameter request).
 */
export async function getRecommendationsForRetailer(retailerId: string): Promise<RecommendationResult> {
  const started = Date.now();
  const [retailer, products, logs] = await Promise.all([
    prisma.retailer.findUnique({
      where: { id: retailerId },
      select: { id: true, type: true },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, category: true, unitsPerCase: true },
    }),
    prisma.salesLog.findMany({
      where: { retailerId, date: { gte: addDays(todayWIB(), -140) } },
      orderBy: { date: "asc" },
      select: { productId: true, date: true, qtySold: true, promoFlag: true, stockEnd: true },
    }),
  ]);

  if (!retailer) {
    return {
      items: [],
      source: "fallback",
      modelVersion: FALLBACK_MODEL_VERSION,
      latencyMs: Date.now() - started,
      fallback: true,
      fallbackReason: "Retailer tidak ditemukan.",
    };
  }

  const logsByProduct = new Map<string, LogRow[]>();
  for (const log of logs) {
    const list = logsByProduct.get(log.productId);
    if (list) list.push(log);
    else logsByProduct.set(log.productId, [log]);
  }

  let latestDate = logs.length > 0 ? logs[logs.length - 1].date : todayWIB();
  for (const log of logs) {
    if (log.date > latestDate) latestDate = log.date;
  }
  const asOfDate = latestDate;

  const productsWithLogs = products.map((p) => ({ product: p, productLogs: logsByProduct.get(p.id) ?? [] }));

  const makeFallbackAll = (reasonPrefix: string, serviceReason: string): RecommendationResult => ({
    items: productsWithLogs.map(({ product, productLogs }) => buildFallbackItem(product, productLogs, asOfDate, reasonPrefix)),
    source: "fallback",
    modelVersion: FALLBACK_MODEL_VERSION,
    latencyMs: Date.now() - started,
    fallback: true,
    fallbackReason: serviceReason,
  });

  const baseUrl = (process.env.AI_SERVICE_URL || "").trim().replace(/\/+$/, "");
  if (!baseUrl) {
    return makeFallbackAll("", "Layanan AI tidak dikonfigurasi (AI_SERVICE_URL kosong).");
  }

  const timeoutRaw = Number(process.env.AI_SERVICE_TIMEOUT_MS || 2000);
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw >= 200 ? Math.min(timeoutRaw, 15000) : 2000;

  const payload = {
    items: productsWithLogs.map(({ product, productLogs }) => {
      const last = productLogs[productLogs.length - 1];
      return {
        retailer_id: retailer.id,
        product_id: product.id,
        retailer_type: retailer.type,
        category: product.category,
        units_per_case: product.unitsPerCase,
        current_stock: last ? Math.max(0, last.stockEnd) : 0,
        as_of_date: asOfDate,
        product_name: product.name,
        history: productLogs.map((l) => ({ date: l.date, qty_sold: l.qtySold, promo_flag: l.promoFlag })),
      };
    }),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Layanan AI merespons dengan status ${res.status}`);
    }
    const json = await res.json();
    const parsed = aiResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new Error("Format respons layanan AI tidak dikenali.");
    }
    const byProduct = new Map(parsed.data.items.map((it) => [it.product_id, it]));

    const items: RecommendationItem[] = productsWithLogs.map(({ product, productLogs }) => {
      const remote = byProduct.get(product.id);
      if (!remote) return buildFallbackItem(product, productLogs, asOfDate, "");
      const last = productLogs[productLogs.length - 1];
      return {
        productId: product.id,
        asOfDate,
        predictedDemand7d: remote.predicted_demand_7d,
        safetyStock: remote.safety_stock,
        recommendedQty: Math.max(0, Math.round(remote.recommended_qty)),
        cases: remote.cases ?? Math.floor(remote.recommended_qty / product.unitsPerCase),
        unitsPerCase: remote.units_per_case ?? product.unitsPerCase,
        confidence: remote.confidence,
        confidenceLabel: remote.confidence_label,
        reason: remote.reason,
        source: "model",
        modelVersion: remote.model_version ?? parsed.data.model_version,
        currentStock: last ? Math.max(0, last.stockEnd) : 0,
      };
    });

    return {
      items,
      source: "model",
      modelVersion: parsed.data.model_version,
      latencyMs: Date.now() - started,
      fallback: false,
    };
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError"
      ? `Layanan AI tidak merespons dalam ${timeoutMs} ms`
      : error instanceof Error
        ? error.message
        : "Layanan AI tidak dapat dihubungi";
    console.warn(`[ai] Fallback baseline digunakan: ${message}`);
    return makeFallbackAll("", message);
  } finally {
    clearTimeout(timer);
  }
}

export { FALLBACK_LABEL, FALLBACK_MODEL_VERSION };
