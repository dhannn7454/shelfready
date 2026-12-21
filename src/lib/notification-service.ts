import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type NotificationType =
  | "order_submitted"
  | "order_needs_review"
  | "order_approved"
  | "order_rejected"
  | "order_rescheduled"
  | "order_shipped"
  | "order_received"
  | "order_cancelled"
  | "order_updated";

interface CreateNotificationInput {
  userId: string;
  orderId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
}

/** Membuat notifikasi in-app untuk satu pengguna. */
export async function createNotification(
  tx: Prisma.TransactionClient | typeof prisma,
  input: CreateNotificationInput
) {
  return tx.notification.create({
    data: {
      userId: input.userId,
      orderId: input.orderId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
    },
  });
}

/** Mengirim notifikasi ke semua admin aktif (mis. saat ada pesanan baru diajukan). */
export async function notifyAdmins(
  tx: Prisma.TransactionClient | typeof prisma,
  input: Omit<CreateNotificationInput, "userId">
) {
  const admins = await tx.user.findMany({
    where: { role: "admin", isActive: true },
    select: { id: true },
  });
  if (!admins.length) return 0;
  const result = await tx.notification.createMany({
    data: admins.map((a) => ({
      userId: a.id,
      orderId: input.orderId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
    })),
  });
  return result.count;
}

/** Mengirim notifikasi ke seluruh akun retailer aktif milik satu retailer. */
export async function notifyRetailerUsers(
  tx: Prisma.TransactionClient | typeof prisma,
  retailerId: string,
  input: Omit<CreateNotificationInput, "userId">
) {
  const users = await tx.user.findMany({
    where: { retailerId, role: "retailer", isActive: true },
    select: { id: true },
  });
  if (!users.length) return 0;
  const result = await tx.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      orderId: input.orderId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
    })),
  });
  return result.count;
}
