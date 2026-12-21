import type { Prisma } from "@prisma/client";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole, requireRetailerId } from "@/lib/api";
import { formatDateId, todayWIB } from "@/lib/date";
import { notifyAdmins, notifyRetailerUsers } from "@/lib/notification-service";
import { assertTransition, OrderTransitionError, type OrderAction } from "@/lib/order-state";
import { assertValidRequestedDate, updateRetailerOrderSchema } from "@/lib/order-schemas";
import { findRetailerOrder, orderInclude, toOrderDTO, type OrderWithRelations } from "@/lib/orders";
import { resolveOrderItems } from "@/lib/order-service";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function assertRetailerTransition(from: string, action: OrderAction): void {
  try {
    assertTransition(from, action, "retailer");
  } catch (err) {
    if (err instanceof OrderTransitionError) throw new ApiError(409, err.message);
    throw err;
  }
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const order = await findRetailerOrder(id, retailerId);
    if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");
    return jsonOk({ order: toOrderDTO(order) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireRole("retailer");
    const retailerId = requireRetailerId(user);
    const body = await parseBody(request, updateRetailerOrderSchema);
    const action: OrderAction = body.action ?? "edit";

    if (action === "edit" && !body.items && !body.requestedDate) {
      throw new ApiError(422, "Kirim minimal satu perubahan (item atau tanggal pengiriman).");
    }
    if (body.requestedDate) assertValidRequestedDate(body.requestedDate);

    const updated = await prisma.$transaction(async (tx) => {
      // Kepemilikan diperiksa dengan filter retailerId dari sesi: retailer tidak dapat menyentuh order toko lain.
      const order = await tx.order.findFirst({ where: { id, retailerId }, include: orderInclude });
      if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");

      assertRetailerTransition(order.status, action);

      if (action === "edit") {
        const data: Prisma.OrderUpdateInput = {};
        if (body.requestedDate) data.requestedDate = body.requestedDate;

        if (body.items) {
          const resolved = await resolveOrderItems(tx, retailerId, body.items);
          await tx.orderItem.deleteMany({ where: { orderId: order.id } });
          await tx.orderItem.createMany({
            data: resolved.map((item) => ({ ...item, orderId: order.id })),
          });
        }
        await tx.order.update({ where: { id: order.id }, data });

        if (order.status !== "Draft") {
          await notifyAdmins(tx, {
            orderId: order.id,
            type: "order_updated",
            title: "Pesanan diperbarui retailer",
            message: `Pesanan ${order.orderNo} diubah oleh retailer dan perlu ditinjau kembali.`,
          });
        }
      }

      if (action === "submit") {
        const dateToUse = body.requestedDate ?? order.requestedDate;
        assertValidRequestedDate(dateToUse);
        const itemCount = body.items ? body.items.length : order.items.length;
        if (itemCount === 0) throw new ApiError(422, "Pesanan tidak memiliki item. Tambahkan produk terlebih dahulu.");

        const data: Prisma.OrderUpdateInput = {
          status: "Diajukan",
          submittedAt: new Date(),
          requestedDate: dateToUse,
        };
        if (body.items) {
          const resolved = await resolveOrderItems(tx, retailerId, body.items);
          await tx.orderItem.deleteMany({ where: { orderId: order.id } });
          await tx.orderItem.createMany({
            data: resolved.map((item) => ({ ...item, orderId: order.id })),
          });
        }
        await tx.order.update({ where: { id: order.id }, data });

        await notifyRetailerUsers(tx, retailerId, {
          orderId: order.id,
          type: "order_submitted",
          title: "Pesanan diajukan",
          message: `Pesanan ${order.orderNo} telah diajukan dan menunggu peninjauan admin distributor. Estimasi pengiriman ${formatDateId(dateToUse)}.`,
        });
        await notifyAdmins(tx, {
          orderId: order.id,
          type: "order_needs_review",
          title: "Pesanan baru menunggu persetujuan",
          message: `Pesanan ${order.orderNo} dari ${user.retailer?.name ?? "retailer"} membutuhkan peninjauan.`,
        });
      }

      if (action === "cancel") {
        await tx.order.update({ where: { id: order.id }, data: { status: "Dibatalkan" } });
        await notifyRetailerUsers(tx, retailerId, {
          orderId: order.id,
          type: "order_cancelled",
          title: "Pesanan dibatalkan",
          message: `Pesanan ${order.orderNo} telah dibatalkan sebelum diproses admin.`,
        });
      }

      if (action === "receive") {
        const today = todayWIB();
        await tx.order.update({
          where: { id: order.id },
          data: { status: "Diterima", receivedAt: new Date(), deliveredDate: today },
        });
        await notifyRetailerUsers(tx, retailerId, {
          orderId: order.id,
          type: "order_received",
          title: "Pesanan diterima",
          message: `Pesanan ${order.orderNo} telah dikonfirmasi diterima pada ${formatDateId(today)}. Terima kasih telah berbelanja di ShelfReady.`,
        });
        await notifyAdmins(tx, {
          orderId: order.id,
          type: "order_received",
          title: "Pesanan dikonfirmasi diterima",
          message: `${user.retailer?.name ?? "Retailer"} mengonfirmasi pesanan ${order.orderNo} telah diterima.`,
        });
      }

      return (await tx.order.findUnique({ where: { id: order.id }, include: orderInclude })) as OrderWithRelations;
    });

    return jsonOk({ order: toOrderDTO(updated) });
  } catch (error) {
    return handleRouteError(error);
  }
}
