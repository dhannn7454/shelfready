import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { SESSION_COOKIE, SESSION_TTL_HOURS_DEFAULT } from "./session-config";
import { isRole, type Role } from "./constants";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  retailerId: string | null;
  retailer: {
    id: string;
    code: string;
    name: string;
    type: string;
    city: string;
    area: string;
  } | null;
}

interface SessionClaims {
  sub: string;
  role: Role;
  name: string;
  email: string;
  retailerId: string | null;
}

const DEV_FALLBACK_SECRET = "shelfready-dev-secret-jangan-dipakai-di-production-0001";

function getSecret(): Uint8Array {
  // Mode demo akademik: bila AUTH_SECRET tidak diset (mis. deployment Vercel tanpa env),
  // gunakan secret fallback yang sama dengan middleware agar sesi demo tetap berfungsi.
  // Untuk penggunaan nyata, WAJIB set AUTH_SECRET acak minimal 32 karakter di environment.
  const secret = process.env.AUTH_SECRET || DEV_FALLBACK_SECRET;
  return new TextEncoder().encode(secret);
}

export function getSessionTtlSeconds(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS || SESSION_TTL_HOURS_DEFAULT);
  const safeHours = Number.isFinite(hours) && hours > 0 ? Math.min(hours, 24 * 30) : SESSION_TTL_HOURS_DEFAULT;
  return Math.round(safeHours * 3600);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

export async function createSessionToken(user: {
  id: string;
  role: string;
  name: string;
  email: string;
  retailerId: string | null;
}): Promise<string> {
  if (!isRole(user.role)) throw new Error("Role pengguna tidak valid.");
  const ttl = getSessionTtlSeconds();
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    role: user.role,
    name: user.name,
    email: user.email,
    retailerId: user.retailerId,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuedAt(now)
    .setExpirationTime(now + ttl)
    .setIssuer("shelfready")
    .setAudience("shelfready-web")
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: "shelfready",
      audience: "shelfready-web",
    });
    if (!payload.sub || !isRole(payload.role)) return null;
    return {
      sub: payload.sub,
      role: payload.role,
      name: typeof payload.name === "string" ? payload.name : "",
      email: typeof payload.email === "string" ? payload.email : "",
      retailerId: typeof payload.retailerId === "string" ? payload.retailerId : null,
    };
  } catch {
    return null;
  }
}

/**
 * Mengambil pengguna dari cookie sesi lalu memverifikasi ulang ke database.
 * Role & status aktif selalu diambil dari database (bukan hanya dari token).
 */
export async function getSession(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const claims = await verifySessionToken(token);
    if (!claims) return null;

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      include: {
        retailer: {
          select: { id: true, code: true, name: true, type: true, city: true, area: true },
        },
      },
    });
    if (!user || !user.isActive || !isRole(user.role)) return null;
    if (user.role === "retailer" && !user.retailerId) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      retailerId: user.retailerId,
      retailer: user.retailer,
    };
  } catch (error) {
    console.error("[auth] getSession gagal:", error);
    return null;
  }
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
