import type { Prisma } from "@prisma/client";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole } from "@/lib/api";
import { formatDateId } from "@/lib/date";
import { notifyRetailerUsers } from "@/lib/notification-service";
import { assertTransition, OrderTransitionError } from "@/lib/order-state";
import { adminOrderActionSchema, assertValidRequestedDate } from "@/lib/order-schemas";
import { orderInclude, toOrderDTO, type OrderWithRelations } from "@/lib/orders";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await requireRole("admin");
    const body = await parseBody(request, adminOrderActionSchema);
    const note = body.note?.trim() ? body.note.trim() : undefined;

    // Validasi input spesifik aksi sebelum transaksi
    if (body.action === "reject" && (!body.rejectReason || body.rejectReason.trim().length < 4)) {
      throw new ApiError(422, "Alasan penolakan wajib diisi (minimal 4 karakter).");
    }
    if (body.action === "reschedule" && !body.rescheduleDate) {
      throw new ApiError(422, "Tanggal jadwal ulang wajib diisi.");
    }
    if (body.rescheduleDate) assertValidRequestedDate(body.rescheduleDate);

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, include: orderInclude });
      if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");

      try {
        assertTransition(order.status, body.action, "admin");
      } catch (err) {
        if (err instanceof OrderTransitionError) throw new ApiError(409, err.message);
        throw err;
      }

      const now = new Date();
      let notificationSent = 0;

      if (body.action === "approve") {
        const deliveryDate = body.rescheduleDate ?? order.approvedDate ?? order.requestedDate;
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "Disetujui",
            approvedDate: deliveryDate,
            approvedAt: now,
            rejectReason: null,
            adminNote: note ?? order.adminNote ?? "Pesanan disetujui. Barang disiapkan sebelum jadwal pengiriman.",
          },
        });
        notificationSent = await notifyRetailerUsers(tx, order.retailerId, {
          orderId: order.id,
          type: "order_approved",
          title: "Pesanan disetujui",
          message: `Pesanan ${order.orderNo} disetujui. Estimasi pengiriman ${formatDateId(deliveryDate)}.${note ? ` Catatan admin: ${note}` : ""}`,
        });
      }

      if (body.action === "reject") {
        const reason = (body.rejectReason ?? "").trim();
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "Ditolak",
            rejectReason: reason,
            adminNote: note ?? order.adminNote ?? null,
          },
        });
        notificationSent = await notifyRetailerUsers(tx, order.retailerId, {
          orderId: order.id,
          type: "order_rejected",
          title: "Pesanan ditolak",
          message: `Pesanan ${order.orderNo} ditolak. Alasan: ${reason}.${note ? ` Catatan admin: ${note}` : ""}`,
        });
      }

      if (body.action === "reschedule") {
        const newDate = body.rescheduleDate as string;
        const defaultNote = `Kapasitas armada pada tanggal yang diminta belum tersedia. Pengiriman dijadwalkan ulang ke ${formatDateId(newDate)}.`;
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "Dijadwal Ulang",
            approvedDate: newDate,
            rescheduleCount: { increment: 1 },
            rejectReason: null,
            adminNote: note ?? defaultNote,
          },
        });
        notificationSent = await notifyRetailerUsers(tx, order.retailerId, {
          orderId: order.id,
          type: "order_rescheduled",
          title: "Jadwal pengiriman diubah",
          message: `Pesanan ${order.orderNo} dijadwalkan ulang dari ${formatDateId(order.requestedDate)} ke ${formatDateId(newDate)}.${note ? ` Catatan admin: ${note}` : ""} Mohon tunggu persetujuan akhir dari admin.`,
        });
      }

      if (body.action === "ship") {
        const deliveryDate = order.approvedDate ?? order.requestedDate;
        const data: Prisma.OrderUpdateInput = {
          status: "Dikirim",
          shippedAt: now,
          approvedDate: deliveryDate,
          adminNote: note ?? order.adminNote ?? "Pesanan sedang dalam perjalanan bersama armada distribusi.",
        };
        await tx.order.update({ where: { id: order.id }, data });
        notificationSent = await notifyRetailerUsers(tx, order.retailerId, {
          orderId: order.id,
          type: "order_shipped",
          title: "Pesanan dalam pengiriman",
          message: `Pesanan ${order.orderNo} sedang dalam perjalanan. Estimasi tiba ${formatDateId(deliveryDate)}.${note ? ` Catatan pengiriman: ${note}` : ""} Konfirmasi penerimaan setelah barang tiba.`,
        });
      }

      const updated = (await tx.order.findUnique({ where: { id: order.id }, include: orderInclude })) as OrderWithRelations;
      return { updated, notificationSent };
    });

    return jsonOk({ order: toOrderDTO(result.updated), notificationSent: result.notificationSent > 0 });
  } catch (error) {
    return handleRouteError(error);
  }
}
