import { z } from "zod";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole } from "@/lib/api";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateProductSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(3, "SKU minimal 3 karakter.")
      .max(24, "SKU maksimal 24 karakter.")
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z0-9-]+$/.test(v), "SKU hanya boleh berisi huruf, angka, dan tanda hubung.")
      .optional(),
    name: z.string().trim().min(2, "Nama produk minimal 2 karakter.").max(80).optional(),
    brand: z.string().trim().min(2, "Nama merek minimal 2 karakter.").max(60).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    packaging: z.enum(["botol", "kaleng"]).optional(),
    unitSize: z.string().trim().min(2, "Ukuran kemasan minimal 2 karakter.").max(20).optional(),
    unitsPerCase: z.number().int("Isi per krat harus bilangan bulat.").min(1).max(120).optional(),
    price: z.number().int("Harga harus bilangan bulat (Rupiah tanpa desimal).").min(500, "Harga minimal Rp500.").max(10_000_000).optional(),
    accent: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Warna aksen harus berformat hex (#RRGGBB).").optional(),
    description: z.string().trim().max(200, "Deskripsi maksimal 200 karakter.").optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), { message: "Tidak ada perubahan yang dikirim." });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await requireRole("admin");
    const body = await parseBody(request, updateProductSchema);

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Produk tidak ditemukan.");

    if (body.sku && body.sku !== existing.sku) {
      const duplicate = await prisma.product.findUnique({ where: { sku: body.sku } });
      if (duplicate) throw new ApiError(409, `SKU "${body.sku}" sudah digunakan oleh produk lain.`);
    }

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(body.sku !== undefined ? { sku: body.sku } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.brand !== undefined ? { brand: body.brand } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.packaging !== undefined ? { packaging: body.packaging } : {}),
        ...(body.unitSize !== undefined ? { unitSize: body.unitSize } : {}),
        ...(body.unitsPerCase !== undefined ? { unitsPerCase: body.unitsPerCase } : {}),
        ...(body.price !== undefined ? { price: body.price } : {}),
        ...(body.accent !== undefined ? { accent: body.accent } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    });

    return jsonOk({ product: { ...product, createdAt: product.createdAt.toISOString() } });
  } catch (error) {
    return handleRouteError(error);
  }
}

/** Hapus-nonaktif: produk tidak ditawarkan lagi ke retailer, tetapi histori tetap utuh. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await requireRole("admin");
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Produk tidak ditemukan.");

    const product = await prisma.product.update({ where: { id }, data: { isActive: false } });
    return jsonOk({
      ok: true,
      product: { ...product, createdAt: product.createdAt.toISOString() },
      message: `${product.name} (${product.sku}) telah dinonaktifkan dari katalog.`,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
