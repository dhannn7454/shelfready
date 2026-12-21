import { z } from "zod";
import { ApiError, handleRouteError, jsonOk, parseBody, requireRole } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { AREAS, RETAILER_TYPES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  try {
    await requireRole("admin");
    const retailers = await prisma.retailer.findMany({
      orderBy: { code: "asc" },
      include: {
        _count: { select: { orders: true, salesLogs: true, users: true } },
        users: { where: { role: "retailer" }, select: { id: true, name: true, email: true, isActive: true } },
      },
    });
    return jsonOk({
      retailers: retailers.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        type: r.type,
        city: r.city,
        area: r.area,
        addressLabel: r.addressLabel,
        isActive: r.isActive,
        createdAt: r.createdAt.toISOString(),
        ordersCount: r._count.orders,
        salesLogsCount: r._count.salesLogs,
        accounts: r.users,
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

const createRetailerSchema = z
  .object({
    name: z.string().trim().min(3, "Nama retailer minimal 3 karakter.").max(90, "Nama retailer maksimal 90 karakter."),
    type: z.enum(RETAILER_TYPES, { message: "Tipe retailer tidak valid." }),
    city: z.string().trim().min(2, "Nama kota minimal 2 karakter.").max(60),
    area: z.enum(AREAS, { message: "Wilayah tidak valid." }),
    addressLabel: z.string().trim().min(3, "Label alamat minimal 3 karakter.").max(140),
    accountName: z.string().trim().max(80).optional(),
    accountEmail: z.string().trim().max(120).optional(),
    accountPassword: z.string().max(100).optional(),
  })
  .superRefine((data, ctx) => {
    const wantsAccount = Boolean(data.accountEmail || data.accountName || data.accountPassword);
    if (!wantsAccount) return;
    if (!data.accountName || data.accountName.length < 2) {
      ctx.addIssue({ code: "custom", path: ["accountName"], message: "Nama pemilik akun minimal 2 karakter." });
    }
    if (!data.accountEmail || !emailRegex.test(data.accountEmail)) {
      ctx.addIssue({ code: "custom", path: ["accountEmail"], message: "Format email akun tidak valid." });
    }
    if (!data.accountPassword || data.accountPassword.length < 8) {
      ctx.addIssue({ code: "custom", path: ["accountPassword"], message: "Password akun minimal 8 karakter." });
    }
  });

export async function POST(request: Request) {
  try {
    await requireRole("admin");
    const body = await parseBody(request, createRetailerSchema);

    const created = await prisma.$transaction(async (tx) => {
      // Kode retailer berurutan: RTL-041, RTL-042, ...
      const existing = await tx.retailer.findMany({ select: { code: true } });
      let maxNum = 0;
      for (const r of existing) {
        const m = /^RTL-(\d+)$/.exec(r.code);
        if (m) maxNum = Math.max(maxNum, Number(m[1]));
      }
      const code = `RTL-${String(maxNum + 1).padStart(3, "0")}`;

      const retailer = await tx.retailer.create({
        data: {
          code,
          name: body.name,
          type: body.type,
          city: body.city,
          area: body.area,
          addressLabel: body.addressLabel,
        },
      });

      if (body.accountEmail) {
        const email = body.accountEmail.toLowerCase();
        const duplicate = await tx.user.findUnique({ where: { email } });
        if (duplicate) throw new ApiError(409, "Email akun sudah digunakan oleh pengguna lain.");
        const passwordHash = await hashPassword(body.accountPassword as string);
        await tx.user.create({
          data: {
            name: body.accountName as string,
            email,
            passwordHash,
            role: "retailer",
            retailerId: retailer.id,
          },
        });
      }

      return retailer;
    });

    return jsonOk(
      {
        retailer: {
          ...created,
          createdAt: created.createdAt.toISOString(),
          ordersCount: 0,
          salesLogsCount: 0,
          accounts: [],
        },
      },
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
