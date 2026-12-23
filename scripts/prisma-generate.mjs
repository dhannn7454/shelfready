#!/usr/bin/env node
/**
 * scripts/prisma-generate.mjs
 * Menghasilkan Prisma Client dengan provider yang SESUAI environment:
 *   - DATABASE_URL berawalan postgresql:// / postgres://  -> prisma/schema.postgresql.prisma (PostgreSQL/Supabase/Neon)
 *   - DATABASE_URL berawalan file: atau kosong            -> prisma/schema.sqlite.prisma (SQLite lokal / snapshot demo Vercel)
 *
 * Dengan begitu satu repo bisa melayani dua mode tanpa saling merusak:
 *   - Vercel mode demo tanpa env database tetap memakai snapshot SQLite (prisma/demo.db.gz).
 *   - Vercel production dengan DATABASE_URL PostgreSQL memakai Supabase/Neon.
 *   - Lokal dengan .env PostgreSQL memakai PostgreSQL; lokal dengan file:./dev.db memakai SQLite.
 *
 * Skema default yang di-commit di prisma/schema.prisma tetap PostgreSQL (untuk Prisma CLI/migrate).
 * Skrip ini menyalin skema terpilih ke prisma/.runtime/schema.prisma (gitignored) lalu menjalankan
 * `prisma generate --schema ...`, sehingga prisma/schema.prisma tidak pernah ditimpa.
 *
 * Dipanggil otomatis oleh: npm run dev, npm run build, npm run db:generate, npm run db:seed,
 * dan buildCommand Vercel (vercel.json).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Parser .env sederhana (KEY=VALUE, abaikan komentar, kutip opsional). */
function readEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[m[1]] = value;
  }
  return out;
}

// Precedence: process.env > .env.local > .env (meniru Next.js)
const fileEnv = { ...readEnvFile(path.join(ROOT, ".env")), ...readEnvFile(path.join(ROOT, ".env.local")) };
const databaseUrl = String(process.env.DATABASE_URL ?? fileEnv.DATABASE_URL ?? "").trim();
const isPostgres = /^postgres(ql)?:\/\//i.test(databaseUrl);
const schemaSource = isPostgres ? "schema.postgresql.prisma" : "schema.sqlite.prisma";

const runtimeDir = path.join(ROOT, "prisma", ".runtime");
fs.mkdirSync(runtimeDir, { recursive: true });
const runtimeSchema = path.join(runtimeDir, "schema.prisma");
fs.copyFileSync(path.join(ROOT, "prisma", schemaSource), runtimeSchema);

console.log(`[prisma-generate] provider=${isPostgres ? "postgresql" : "sqlite"} (sumber: prisma/${schemaSource})`);

if (process.argv.includes("--print-schema")) process.exit(0);

const prismaCli = path.join(ROOT, "node_modules", "prisma", "build", "index.js");
const result = spawnSync(process.execPath, [prismaCli, "generate", "--schema", runtimeSchema], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
});
process.exit(result.status ?? 1);
