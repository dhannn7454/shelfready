import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getSession, type SessionUser } from "./auth";
import type { Role } from "./constants";

/** Error dengan status HTTP yang konsisten untuk semua route handler. */
export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(status: number, error: string, details?: unknown) {
  return NextResponse.json({ error, details }, { status });
}

export function handleRouteError(error: unknown) {
  if (error instanceof ApiError) {
    return jsonError(error.status, error.message, error.details);
  }
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") {
      return jsonError(409, "Data dengan nilai unik tersebut sudah ada.");
    }
    if (code === "P2025") {
      return jsonError(404, "Data tidak ditemukan.");
    }
    if (code === "P2003") {
      return jsonError(409, "Data masih direferensikan oleh data lain.");
    }
  }
  console.error("[api] Kesalahan tak terduga:", error);
  return jsonError(500, "Terjadi kesalahan pada server. Silakan coba lagi.");
}

/**
 * Otorisasi sisi server: memastikan pengguna login dan memiliki salah satu role yang diizinkan.
 * Melempar ApiError 401/403 yang akan diubah menjadi respons JSON oleh handleRouteError.
 */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) {
    throw new ApiError(401, "Sesi Anda tidak valid atau telah berakhir. Silakan masuk kembali.");
  }
  if (!allowed.includes(user.role)) {
    throw new ApiError(403, "Anda tidak memiliki izin untuk mengakses sumber daya ini.");
  }
  if (user.role === "retailer" && !user.retailerId) {
    throw new ApiError(403, "Akun retailer belum terhubung dengan data toko.");
  }
  return user;
}

/** Mengambil retailerId dari sesi (bukan dari input pengguna) untuk retailer yang login. */
export function requireRetailerId(user: SessionUser): string {
  if (user.role !== "retailer" || !user.retailerId) {
    throw new ApiError(403, "Akses khusus retailer.");
  }
  return user.retailerId;
}

/** Validasi body JSON dengan Zod. */
export async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "Body permintaan harus berupa JSON yang valid.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join(".") || "(root)",
      message: issue.message,
    }));
    throw new ApiError(422, details[0]?.message ? `Validasi gagal: ${details[0].message}` : "Data yang dikirim tidak valid.", details);
  }
  return parsed.data;
}

/** Validasi query string dengan Zod. */
export function parseQuery<T>(request: Request, schema: ZodType<T>): T {
  const url = new URL(request.url);
  const raw: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    raw[key] = value;
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join(".") || "(root)",
      message: issue.message,
    }));
    throw new ApiError(422, details[0]?.message ? `Validasi gagal: ${details[0].message}` : "Parameter tidak valid.", details);
  }
  return parsed.data;
}
