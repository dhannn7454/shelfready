import { z } from "zod";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole, requireRetailerId } from "@/lib/api";
import { addDays, formatDateId, todayWIB } from "@/lib/date";
import { dateKeySchema } from "@/lib/order-schemas";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const url = new URL(request.url);
    const daysRaw = Number(url.searchParams.get("days") ?? 90);
    const days = Number.isFinite(daysRaw) ? Math.min(Math.max(Math.trunc(daysRaw), 7), 180) : 90;
    const today = todayWIB();
    const startDate = addDays(today, -(days - 1));

    const [products, logs] = await Promise.all([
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
        where: { retailerId, date: { gte: startDate, lte: today } },
        orderBy: [{ date: "asc" }, { productId: "asc" }],
        select: { id: true, productId: true, date: true, qtySold: true, stockEnd: true, promoFlag: true },
      }),
    ]);

    return jsonOk({ products, logs, today, days });
  } catch (error) {
    return handleRouteError(error);
  }
}

const createSalesSchema = z.object({
  productId: z.string().min(1, "Produk wajib dipilih."),
  date: dateKeySchema,
  qtySold: z
    .number()
    .int("Jumlah penjualan harus bilangan bulat.")
    .min(0, "Jumlah penjualan tidak boleh negatif.")
    .max(100000, "Jumlah penjualan terlalu besar."),
  stockEnd: z
    .number()
    .int("Sisa stok harus bilangan bulat.")
    .min(0, "Sisa stok tidak boleh negatif.")
    .max(1000000, "Sisa stok terlalu besar."),
  promoFlag: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const body = await parseBody(request, createSalesSchema);
    const today = todayWIB();

    if (body.date > today) {
      throw new ApiError(422, "Tanggal pencatatan tidak boleh di masa depan.");
    }
    if (body.date < addDays(today, -30)) {
      throw new ApiError(422, "Pencatatan hanya dapat dilakukan untuk 30 hari terakhir.");
    }

    const product = await prisma.product.findFirst({ where: { id: body.productId, isActive: true } });
    if (!product) throw new ApiError(404, "Produk tidak ditemukan atau sudah tidak aktif.");

    const log = await prisma.salesLog.upsert({
      where: {
        retailerId_productId_date: { retailerId, productId: body.productId, date: body.date },
      },
      create: {
        retailerId,
        productId: body.productId,
        date: body.date,
        qtySold: body.qtySold,
        stockEnd: body.stockEnd,
        promoFlag: body.promoFlag,
      },
      update: {
        qtySold: body.qtySold,
        stockEnd: body.stockEnd,
        promoFlag: body.promoFlag,
      },
    });

    return jsonOk(
      {
        log: {
          id: log.id,
          productId: log.productId,
          date: log.date,
          qtySold: log.qtySold,
          stockEnd: log.stockEnd,
          promoFlag: log.promoFlag,
        },
        message: `Stok dan penjualan ${product.name} tanggal ${formatDateId(body.date)} tersimpan. Data ini menjadi input prediksi AI.`,
      },
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
