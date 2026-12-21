import { describe, expect, it } from "vitest";
import { confidenceLabel, FALLBACK_LABEL, recommendOrder, roundUpToCase, SAFETY_STOCK_RATE } from "@/lib/recommendation";

describe("Rumus rekomendasi order", () => {
  it("stok pengaman adalah 15% dari prediksi", () => {
    expect(SAFETY_STOCK_RATE).toBe(0.15);
    const res = recommendOrder(100, 0, 24);
    expect(res.safetyStock).toBe(15);
    expect(res.predictedDemand7d).toBe(100);
    // 115 → dibulatkan ke atas ke kelipatan 24 → 120
    expect(res.rawOrder).toBe(115);
    expect(res.recommendedQty).toBe(120);
    expect(res.cases).toBe(5);
  });

  it("mengurangi stok saat ini sebelum pembulatan", () => {
    // prediksi 48, safety 7.2, stok 20 → 35.2 → ceil 36 → kelipatan 24 → 48
    const res = recommendOrder(48, 20, 24);
    expect(res.rawOrder).toBe(36);
    expect(res.recommendedQty).toBe(48);
    expect(res.cases).toBe(2);
  });

  it("tidak memesan bila stok sudah mencukupi prediksi + stok pengaman", () => {
    const res = recommendOrder(48, 60, 24);
    expect(res.rawOrder).toBe(0);
    expect(res.recommendedQty).toBe(0);
    expect(res.cases).toBe(0);
  });

  it("tepat satu unit di atas stok mencukupi tetap dibulatkan ke satu krat", () => {
    // prediksi 50, safety 7.5, stok 56 → 1.5 → ceil 2 → dibulatkan ke 24
    const res = recommendOrder(50, 56, 24);
    expect(res.rawOrder).toBe(2);
    expect(res.recommendedQty).toBe(24);
  });

  it("menghormati isi kemasan yang berbeda (12 untuk 1.5 L)", () => {
    const res = recommendOrder(40, 0, 12); // 46 → 48
    expect(res.recommendedQty).toBe(48);
    expect(res.cases).toBe(4);
  });

  it("roundUpToCase tidak pernah menghasilkan angka negatif", () => {
    expect(roundUpToCase(-5, 24)).toBe(0);
    expect(roundUpToCase(0.1, 24)).toBe(24);
    expect(roundUpToCase(24, 24)).toBe(24);
    expect(roundUpToCase(24.01, 24)).toBe(48);
  });

  it("input negatif ditangani aman", () => {
    const res = recommendOrder(-10, -5, 24);
    expect(res.predictedDemand7d).toBe(0);
    expect(res.recommendedQty).toBe(0);
  });

  it("label keyakinan & fallback konsisten", () => {
    expect(confidenceLabel(0.95)).toBe("Tinggi");
    expect(confidenceLabel(0.85)).toBe("Tinggi");
    expect(confidenceLabel(0.75)).toBe("Sedang");
    expect(confidenceLabel(0.7)).toBe("Sedang");
    expect(confidenceLabel(0.69)).toBe("Rendah");
    expect(confidenceLabel(0.45)).toBe("Rendah");
    expect(FALLBACK_LABEL).toBe("Estimasi Sederhana");
  });
});
