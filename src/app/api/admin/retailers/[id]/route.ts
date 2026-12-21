import { z } from "zod";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole } from "@/lib/api";
import { AREAS, RETAILER_TYPES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateRetailerSchema = z
  .object({
    name: z.string().trim().min(3, "Nama retailer minimal 3 karakter.").max(90).optional(),
    type: z.enum(RETAILER_TYPES).optional(),
    city: z.string().trim().min(2, "Nama kota minimal 2 karakter.").max(60).optional(),
    area: z.enum(AREAS).optional(),
    addressLabel: z.string().trim().min(3, "Label alamat minimal 3 karakter.").max(140).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), { message: "Tidak ada perubahan yang dikirim." });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await requireRole("admin");
    const body = await parseBody(request, updateRetailerSchema);

    const existing = await prisma.retailer.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Retailer tidak ditemukan.");

    const updated = await prisma.$transaction(async (tx) => {
      const retailer = await tx.retailer.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.area !== undefined ? { area: body.area } : {}),
          ...(body.addressLabel !== undefined ? { addressLabel: body.addressLabel } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        },
      });
      // Menonaktifkan retailer sekaligus menonaktifkan akun login retailer tersebut (dan sebaliknya).
      if (body.isActive !== undefined) {
        await tx.user.updateMany({
          where: { retailerId: id, role: "retailer" },
          data: { isActive: body.isActive },
        });
      }
      return retailer;
    });

    return jsonOk({ retailer: { ...updated, createdAt: updated.createdAt.toISOString() } });
  } catch (error) {
    return handleRouteError(error);
  }
}

/** Hapus-nonaktif: data historis (order, penjualan) tidak dihapus, hanya dinonaktifkan. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await requireRole("admin");
    const existing = await prisma.retailer.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Retailer tidak ditemukan.");

    const retailer = await prisma.$transaction(async (tx) => {
      const updated = await tx.retailer.update({ where: { id }, data: { isActive: false } });
      await tx.user.updateMany({ where: { retailerId: id, role: "retailer" }, data: { isActive: false } });
      return updated;
    });

    return jsonOk({
      ok: true,
      retailer: { ...retailer, createdAt: retailer.createdAt.toISOString() },
      message: `${retailer.name} telah dinonaktifkan. Riwayat pesanan dan penjualan tetap tersimpan.`,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
