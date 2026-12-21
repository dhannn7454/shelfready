import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleRouteError, parseBody } from "@/lib/api";
import { createSessionToken, getSessionTtlSeconds, sessionCookieOptions, verifyPassword } from "@/lib/auth";
import { ROLE_HOME, isRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE } from "@/lib/session-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi.")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Format email tidak valid.")
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Password wajib diisi.").max(200, "Password terlalu panjang."),
});

export async function POST(request: Request) {
  try {
    const { email, password } = await parseBody(request, loginSchema);

    const user = await prisma.user.findUnique({
      where: { email },
      include: { retailer: { select: { id: true, name: true, isActive: true, area: true } } },
    });

    // Pesan yang sama untuk email tidak ditemukan / password salah (mencegah enumerasi akun).
    const invalid = new ApiError(401, "Email atau password salah. Periksa kembali kredensial Anda.");
    if (!user) throw invalid;
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) throw invalid;
    if (!user.isActive) throw new ApiError(403, "Akun Anda dinonaktifkan. Hubungi admin distributor.");
    if (!isRole(user.role)) throw new ApiError(403, "Peran akun tidak dikenali.");
    if (user.role === "retailer") {
      if (!user.retailerId || !user.retailer) {
        throw new ApiError(403, "Akun retailer belum terhubung dengan data toko.");
      }
      if (!user.retailer.isActive) {
        throw new ApiError(403, "Toko Anda sedang tidak aktif. Hubungi admin distributor.");
      }
    }

    const token = await createSessionToken({
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      retailerId: user.retailerId,
    });
    const ttl = getSessionTtlSeconds();

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        retailerId: user.retailerId,
        retailerName: user.retailer?.name ?? null,
      },
      redirectTo: ROLE_HOME[user.role],
    });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(ttl));
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
