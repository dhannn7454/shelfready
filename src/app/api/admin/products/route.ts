import { z } from "zod";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole } from "@/lib/api";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const skuSchema = z
  .string()
  .trim()
  .min(3, "SKU minimal 3 karakter.")
  .max(24, "SKU maksimal 24 karakter.")
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9-]+$/.test(v), "SKU hanya boleh berisi huruf, angka, dan tanda hubung.");

const productFields = {
  sku: skuSchema,
  name: z.string().trim().min(2, "Nama produk minimal 2 karakter.").max(80),
  brand: z.string().trim().min(2, "Nama merek minimal 2 karakter.").max(60),
  category: z.enum(PRODUCT_CATEGORIES, { message: "Kategori produk tidak valid." }),
  packaging: z.enum(["botol", "kaleng"], { message: "Jenis kemasan harus botol atau kaleng." }),
  unitSize: z.string().trim().min(2, "Ukuran kemasan minimal 2 karakter.").max(20),
  unitsPerCase: z
    .number()
    .int("Isi per krat harus bilangan bulat.")
    .min(1, "Isi per krat minimal 1.")
    .max(120, "Isi per krat maksimal 120."),
  price: z
    .number()
    .int("Harga harus bilangan bulat (Rupiah tanpa desimal).")
    .min(500, "Harga minimal Rp500.")
    .max(10_000_000, "Harga maksimal Rp10.000.000."),
  accent: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Warna aksen harus berformat hex (#RRGGBB)."),
  description: z.string().trim().max(200, "Deskripsi maksimal 200 karakter.").optional().default(""),
};

const createProductSchema = z.object(productFields);

export async function GET() {
  try {
    await requireRole("admin");
    const products = await prisma.product.findMany({
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { orderItems: true, salesLogs: true } } },
    });
    return jsonOk({
      products: products.map((p) => ({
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
        createdAt: p.createdAt.toISOString(),
        orderItemsCount: p._count.orderItems,
        salesLogsCount: p._count.salesLogs,
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole("admin");
    const body = await parseBody(request, createProductSchema);

    const duplicate = await prisma.product.findUnique({ where: { sku: body.sku } });
    if (duplicate) throw new ApiError(409, `SKU "${body.sku}" sudah digunakan oleh produk lain.`);

    const product = await prisma.product.create({ data: body });
    return jsonOk(
      {
        product: {
          ...product,
          createdAt: product.createdAt.toISOString(),
          orderItemsCount: 0,
          salesLogsCount: 0,
        },
      },
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
