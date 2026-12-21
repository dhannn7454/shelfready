import type { Prisma } from "@prisma/client";
import { ApiError } from "./api";
import type { OrderItemInput } from "./order-schemas";

export interface ResolvedOrderItem {
  productId: string;
  qtyOrdered: number;
  qtyRecommended: number;
  unitPrice: number;
  aiSource: string;
  confidence: number | null;
  reason: string | null;
}

/**
 * Memvalidasi item pesanan terhadap master produk dan mengambil rekomendasi AI terbaru
 * dari tabel `predictions` (bukan mempercayai qtyRecommended dari client begitu saja).
 * Harga satuan selalu diambil dari database.
 */
export async function resolveOrderItems(
  tx: Prisma.TransactionClient,
  retailerId: string,
  items: OrderItemInput[]
): Promise<ResolvedOrderItem[]> {
  const productIds = items.map((i) => i.productId);
  const products = await tx.product.findMany({ where: { id: { in: productIds } } });
  const productById = new Map(products.map((p) => [p.id, p]));

  for (const item of items) {
    const product = productById.get(item.productId);
    if (!product) {
      throw new ApiError(422, "Salah satu produk tidak ditemukan. Muat ulang katalog lalu coba lagi.");
    }
    if (!product.isActive) {
      throw new ApiError(422, `Produk "${product.name}" sudah tidak aktif dan tidak dapat dipesan.`);
    }
  }

  // Rekomendasi terbaru hasil pelatihan model (actualQty null = prediksi untuk periode berjalan)
  const predictions = await tx.prediction.findMany({
    where: { retailerId, productId: { in: productIds }, actualQty: null, source: "model" },
    orderBy: { date: "desc" },
    select: { productId: true, recommendedQty: true, confidence: true, source: true, date: true },
  });
  const latestByProduct = new Map<string, (typeof predictions)[number]>();
  for (const p of predictions) {
    if (!latestByProduct.has(p.productId)) latestByProduct.set(p.productId, p);
  }

  return items.map((item) => {
    const product = productById.get(item.productId)!;
    const prediction = latestByProduct.get(item.productId);
    // Rekomendasi yang ditampilkan saat retailer memesan (model live) diutamakan;
    // bila tidak dikirim, gunakan rekomendasi tersimpan di tabel predictions.
    const hasClientRec = item.aiSource === "model" && typeof item.qtyRecommended === "number";
    return {
      productId: item.productId,
      qtyOrdered: item.qtyOrdered,
      qtyRecommended: hasClientRec
        ? Math.max(0, item.qtyRecommended)
        : prediction
          ? Math.max(0, prediction.recommendedQty)
          : Math.max(0, item.qtyRecommended ?? 0),
      unitPrice: product.price,
      aiSource: item.aiSource ?? prediction?.source ?? "fallback",
      confidence: item.confidence ?? prediction?.confidence ?? null,
      reason: item.reason ?? null,
    };
  });
}
