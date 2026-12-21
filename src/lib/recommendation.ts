/**
 * Rumus rekomendasi order & label keyakinan (aman untuk client & server).
 * Cerminan dari ai-service/features.py agar perhitungan fallback identik.
 */

export const SAFETY_STOCK_RATE = 0.15;
export const FALLBACK_LABEL = "Estimasi Sederhana";
export const CONFIDENCE_HIGH = 0.85;
export const CONFIDENCE_MEDIUM = 0.7;

export interface RecommendationMath {
  predictedDemand7d: number;
  safetyStock: number;
  rawOrder: number;
  recommendedQty: number;
  cases: number;
}

/** Membulatkan ke atas ke kelipatan isi kemasan. */
export function roundUpToCase(qty: number, unitsPerCase: number): number {
  if (qty <= 0) return 0;
  const units = Math.max(1, Math.floor(unitsPerCase));
  return Math.ceil(qty / units) * units;
}

/**
 * Order = max(0, ceil(prediksi + 15% prediksi - stok saat ini)), lalu dibulatkan ke kelipatan isi kemasan.
 */
export function recommendOrder(predictedDemand: number, currentStock: number, unitsPerCase: number): RecommendationMath {
  const predicted = Math.max(0, Number(predictedDemand) || 0);
  const stock = Math.max(0, Number(currentStock) || 0);
  const safety = SAFETY_STOCK_RATE * predicted;
  const raw = Math.max(0, Math.ceil(predicted + safety - stock));
  const recommended = roundUpToCase(raw, unitsPerCase);
  return {
    predictedDemand7d: Math.round(predicted * 100) / 100,
    safetyStock: Math.round(safety * 100) / 100,
    rawOrder: raw,
    recommendedQty: recommended,
    cases: unitsPerCase > 0 ? Math.floor(recommended / unitsPerCase) : 0,
  };
}

export function confidenceLabel(confidence: number): "Tinggi" | "Sedang" | "Rendah" {
  if (confidence >= CONFIDENCE_HIGH) return "Tinggi";
  if (confidence >= CONFIDENCE_MEDIUM) return "Sedang";
  return "Rendah";
}

export type AiSource = "model" | "fallback";

export interface RecommendationItem {
  productId: string;
  asOfDate: string;
  predictedDemand7d: number;
  safetyStock: number;
  recommendedQty: number;
  cases: number;
  unitsPerCase: number;
  confidence: number;
  confidenceLabel: string;
  reason: string;
  source: AiSource;
  modelVersion: string;
  currentStock: number;
}

export interface RecommendationResult {
  items: RecommendationItem[];
  source: AiSource;
  modelVersion: string;
  latencyMs: number;
  /** true bila layanan AI gagal/timeout sehingga memakai baseline. */
  fallback: boolean;
  fallbackReason?: string;
}
