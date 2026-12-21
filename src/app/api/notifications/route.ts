import { z } from "zod";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireRole("retailer", "admin", "manager");
    const url = new URL(request.url);
    const countOnly = url.searchParams.get("unreadCountOnly") === "1";

    if (countOnly) {
      const unreadCount = await prisma.notification.count({ where: { userId: user.id, isRead: false } });
      return jsonOk({ unreadCount });
    }

    const limitRaw = Number(url.searchParams.get("limit") ?? 20);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 20;

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: { id: true, type: true, title: true, message: true, isRead: true, createdAt: true, orderId: true },
      }),
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    ]);

    return jsonOk({
      notifications: notifications.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
      unreadCount,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), id: z.string().min(1, "ID notifikasi wajib diisi.") }),
  z.object({ action: z.literal("read-all") }),
]);

export async function PATCH(request: Request) {
  try {
    const user = await requireRole("retailer", "admin", "manager");
    const body = await parseBody(request, patchSchema);

    if (body.action === "read") {
      // Filter userId memastikan pengguna tidak dapat menandai notifikasi milik orang lain.
      const result = await prisma.notification.updateMany({
        where: { id: body.id, userId: user.id },
        data: { isRead: true },
      });
      if (result.count === 0) throw new ApiError(404, "Notifikasi tidak ditemukan.");
    } else {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
    }

    const unreadCount = await prisma.notification.count({ where: { userId: user.id, isRead: false } });
    return jsonOk({ ok: true, unreadCount });
  } catch (error) {
    return handleRouteError(error);
  }
}
