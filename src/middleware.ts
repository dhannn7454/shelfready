import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { SESSION_COOKIE } from "@/lib/session-config";
import { ROLE_HOME, isRole, type Role } from "@/lib/constants";
import { isProtectedPath, roleForProtectedPath } from "@/lib/rbac";

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET || "shelfready-dev-secret-jangan-dipakai-di-production-0001";
  return new TextEncoder().encode(secret);
}

async function readRoleFromToken(token: string | undefined): Promise<Role | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: "shelfready",
      audience: "shelfready-web",
    });
    return isRole(payload.role) ? payload.role : null;
  } catch {
    return null;
  }
}

/**
 * Middleware hanya menangani redirect navigasi berbasis role.
 * Otorisasi data tetap ditegakkan di server (layout + route handler + kepemilikan retailerId).
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const role = await readRoleFromToken(token);

  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = role ? ROLE_HOME[role] : "/login";
    return NextResponse.redirect(url);
  }

  if (pathname === "/login") {
    // Redirect pengguna yang sudah login ditangani di server pada halaman /login
    // (setelah verifikasi sesi ke database), bukan di middleware berbasis token.
    // Dengan begitu sesi kedaluwarsa/dinonaktifkan tidak menyebabkan redirect loop.
    return NextResponse.next();
  }

  if (isProtectedPath(pathname)) {
    if (!role) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?next=${encodeURIComponent(pathname + search)}`;
      const res = NextResponse.redirect(url);
      if (token) res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    const required = roleForProtectedPath(pathname);
    if (required && required !== role) {
      const url = request.nextUrl.clone();
      url.pathname = ROLE_HOME[role];
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/retailer/:path*", "/admin/:path*", "/manager/:path*"],
};
