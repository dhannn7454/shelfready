import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  bundledDemoUrl?: string | null;
};

function logLevels() {
  return process.env.NODE_ENV === "development" ? (["warn", "error"] as const) : (["error"] as const);
}

/**
 * Mode demo tanpa database eksternal (mis. deployment Vercel):
 * snapshot SQLite demo yang dibundel di `prisma/demo.db.gz` didekompresi sekali per instance
 * ke folder sementara (`os.tmpdir()`) yang dapat ditulis, lalu dipakai Prisma.
 *
 * - Login akun demo, pesanan, notifikasi, KPI, dan halaman lain berfungsi tanpa set env DATABASE_URL.
 * - Data bersifat sementara: setiap instance dingin (cold start) kembali ke snapshot awal demo.
 * - Di lokal (tanpa env VERCEL/USE_BUNDLED_DEMO_DB), aplikasi tetap memakai DATABASE_URL dari `.env`.
 */
function resolveBundledDemoDatabaseUrl(): string | null {
  if (globalForPrisma.bundledDemoUrl !== undefined) return globalForPrisma.bundledDemoUrl;
  try {
    const target = path.join(os.tmpdir(), "shelfready-demo.db");
    if (!fs.existsSync(target) || fs.statSync(target).size === 0) {
      const candidates = [
        path.join(process.cwd(), "prisma", "demo.db.gz"),
        path.join(process.cwd(), "prisma", "demo.db"),
      ];
      for (const candidate of candidates) {
        if (!fs.existsSync(candidate)) continue;
        const tmp = `${target}.${process.pid}.tmp`;
        if (candidate.endsWith(".gz")) {
          fs.writeFileSync(tmp, zlib.gunzipSync(fs.readFileSync(candidate)));
        } else {
          fs.copyFileSync(candidate, tmp);
        }
        // Rename atomik agar instance yang menulis bersamaan tidak membaca file setengah jadi.
        fs.renameSync(tmp, target);
        break;
      }
    }
    if (fs.existsSync(target) && fs.statSync(target).size > 0) {
      globalForPrisma.bundledDemoUrl = `file:${target}`;
      return globalForPrisma.bundledDemoUrl;
    }
    console.error("[prisma] Snapshot database demo (prisma/demo.db.gz) tidak ditemukan.");
  } catch (error) {
    console.error("[prisma] Gagal menyiapkan database demo bawaan:", error);
  }
  globalForPrisma.bundledDemoUrl = null;
  return null;
}

function createPrismaClient(): PrismaClient {
  const databaseUrl = process.env.DATABASE_URL;
  // Database eksternal (mis. PostgreSQL) yang dikonfigurasi selalu diutamakan di atas snapshot demo.
  const hasExternalDatabase = Boolean(databaseUrl && !databaseUrl.startsWith("file:"));
  const useBundledDemo = process.env.USE_BUNDLED_DEMO_DB === "1" || (process.env.VERCEL === "1" && !hasExternalDatabase);
  if (useBundledDemo) {
    const url = resolveBundledDemoDatabaseUrl();
    if (url) {
      return new PrismaClient({ datasourceUrl: url, log: [...logLevels()] });
    }
  }
  return new PrismaClient({ log: [...logLevels()] });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = prisma;
}
