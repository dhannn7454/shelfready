import { ROLE_HOME, type Role } from "./constants";

/** Prefix area terproteksi untuk tiap peran. */
export const ROLE_PREFIX: Record<Role, string> = {
  retailer: "/retailer",
  admin: "/admin",
  manager: "/manager",
};

/** Apakah path termasuk area yang membutuhkan login? */
export function isProtectedPath(pathname: string): boolean {
  return Object.values(ROLE_PREFIX).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Peran apa yang memiliki area path tersebut? */
export function roleForProtectedPath(pathname: string): Role | null {
  for (const [role, prefix] of Object.entries(ROLE_PREFIX) as Array<[Role, string]>) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return role;
  }
  return null;
}

/** Apakah peran boleh mengakses path tertentu? */
export function canAccessPath(role: Role, pathname: string): boolean {
  if (pathname === "/" || pathname === "/login") return true;
  const required = roleForProtectedPath(pathname);
  if (!required) return true; // halaman publik lain (jika ada)
  return required === role;
}

export { ROLE_HOME };
