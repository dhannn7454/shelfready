/** Konstanta sesi yang aman diimpor oleh middleware (Edge) maupun server. */
export const SESSION_COOKIE = "shelfready_session";
export const SESSION_TTL_HOURS_DEFAULT = 12;

/**
 * Secret fallback khusus mode demo akademik (dipakai bila AUTH_SECRET & NEXTAUTH_SECRET kosong,
 * mis. deployment Vercel tanpa environment variable). Untuk produksi nyata WAJIB set AUTH_SECRET.
 */
export const DEV_FALLBACK_SECRET = "shelfready-dev-secret-jangan-dipakai-di-production-0001";

/**
 * Resolusi secret JWT yang aman untuk Edge & Node:
 * AUTH_SECRET -> NEXTAUTH_SECRET (alias kompatibilitas) -> fallback demo.
 * Dipakai bersama oleh src/lib/auth.ts dan src/middleware.ts agar tidak pernah berbeda.
 */
export function resolveAuthSecret(): string {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || DEV_FALLBACK_SECRET;
}
