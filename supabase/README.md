# Supabase / PostgreSQL — Fondasi Database ShelfReady

Folder ini berisi fondasi database **idempotent** untuk ShelfReady (Next.js + Prisma + FastAPI).
Semua data adalah **simulasi akademik** — bukan data resmi The Coca-Cola Company.

| File | Isi | Wajib? |
| --- | --- | --- |
| `setup-supabase.sql` | **Gabungan siap tempel satu kali** di Supabase SQL Editor: `schema.sql` + `seed.sql` + `seed-sales.sql` + `rls.sql` (tanpa komentar/baris kosong). | Paling praktis untuk Supabase |
| `schema.sql` | 9 tabel (`retailers`, `products`, `users`, `orders`, `order_items`, `sales_logs`, `notifications`, `predictions`, `model_metrics`), index, CHECK domain, trigger `updated_at`, trigger transisi status pesanan. Portabel untuk PostgreSQL (Neon/Railway/Supabase). | Ya |
| `seed.sql` | 12 SKU, 40 retailer, 7 akun demo, 14 pesanan contoh (semua status), 26 item, 29 notifikasi, metrik model `shelfready-gbr-20261221`, 12 prediksi. Upsert `ON CONFLICT`. | Ya |
| `seed-sales.sql` | 175.200 baris `sales_logs` (40 × 12 × 365 hari) via `generate_series`, deterministik & idempotent. | Opsional (disarankan untuk demo penuh) |
| `rls.sql` | Hardening **khusus Supabase**: aktifkan RLS, cabut akses `anon`, batasi kolom `users`, policy per role. | Wajib di Supabase, tidak untuk Neon |
| `generated/` | File SQL batch hasil `scripts/export-supabase-sales.py` (di-.gitignore, tidak di-commit). | Opsional |

> **Jalur provisioning tidak saling merusak:** file SQL di folder ini **atau** `prisma migrate deploy`. Migrasi Prisma (`prisma/migrations/20261223000000_init_postgres`, idempotent) aman dijalankan juga di database yang sudah dibuat `schema.sql`/`setup-supabase.sql`; kolomnya identik (100 kolom). Namun untuk Supabase tetap **wajib** menjalankan `rls.sql` (atau memakai `setup-supabase.sql` yang sudah memuatnya).

---

## 1. Ringkasan keputusan

| Lingkungan | Database | Yang dijalankan |
| --- | --- | --- |
| Lokal (dev) | SQLite `prisma/dev.db` | `npm run db:migrate && npm run db:seed` (tidak berubah) |
| Vercel demo sekarang | Snapshot SQLite `prisma/demo.db.gz` | Tidak ada — otomatis saat `DATABASE_URL` kosong/`file:` |
| Produksi dengan **Supabase** | PostgreSQL Supabase | `schema.sql` → `seed.sql` → `seed-sales.sql` **atau** export batch → `rls.sql` |
| Produksi dengan **Neon** | PostgreSQL Neon | `schema.sql` → `seed.sql` → `seed-sales.sql` atau `prisma/seed.ts` |

Aplikasi **tidak** memakai Supabase JS client, Supabase Auth, atau Supabase Storage. Semua akses data lewat Prisma di server (JWT cookie `httpOnly` milik sendiri). Karena itu `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` **tidak diperlukan** untuk menjalankan aplikasi — hanya disiapkan di `.env.example` bila nanti dipakai.

---

## 2. Skema & aturan domain (`schema.sql`)

- Seluruh DDL memakai `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP TRIGGER IF EXISTS`, dan `DO` block untuk CHECK constraint → aman dijalankan berulang.
- Nama kolom, tipe, dan constraint selaras dengan `prisma/schema.postgresql.prisma` (`TEXT`, `INTEGER`, `DOUBLE PRECISION`, `BOOLEAN`, `TIMESTAMP(3)`).
- `updated_at` dipelihara trigger `set_updated_at()` (UTC) pada `users`, `retailers`, `products`, `orders`.
- **CHECK domain** antara lain: `role ∈ {retailer, admin, manager}`, retailer wajib punya `retailer_id`, `type ∈ {warung, minimarket, restoran}`, `area ∈ {Denpasar, Badung, Gianyar, Tabanan}`, `units_per_case > 0`, `price ≥ 0`, `status` hanya 8 status resmi, format tanggal `YYYY-MM-DD`, `qty_ordered > 0`, `ai_source ∈ {model, fallback}`, `confidence ∈ [0,1]`, `source ∈ {model, fallback}`.
- **Trigger transisi status** `orders_enforce_status_transition` (salinan `src/lib/order-state.ts`):

  ```
  Draft            -> Diajukan | Dibatalkan
  Diajukan         -> Disetujui | Ditolak | Dijadwal Ulang | Dibatalkan
  Dijadwal Ulang   -> Disetujui | Ditolak | Dibatalkan
  Disetujui        -> Dikirim
  Dikirim          -> Diterima
  Diterima / Ditolak / Dibatalkan -> (final; update non-status tetap boleh)
  ```

  Transisi ilegal ditolak di database (`check_violation`), sedangkan backend tetap memvalidasi lebih dulu dan mengembalikan **HTTP 409 Conflict**.
- **Aturan akses per role** ditegakkan backend (sudah lulus 191 cek E2E): `retailer` hanya `retailerId` miliknya (dari sesi, bukan parameter request), `admin` tidak boleh aksi `receive` ("Konfirmasi Diterima") → 409, `manager` hanya GET. Di database, aturan yang sama dilapisi lewat `rls.sql` untuk akses PostgREST/anon key.

---

## 2b. Prisma: skema default PostgreSQL, migrasi & pemilihan provider

- `prisma/schema.prisma` (default, di-commit) = **PostgreSQL**: `provider = "postgresql"`, `url = env("DATABASE_URL")`, `directUrl = env("DIRECT_URL")`. Nama tabel/kolom/constraint sama dengan `supabase/schema.sql`.
- `prisma/schema.sqlite.prisma` = fallback SQLite (lokal/offline & snapshot demo Vercel). Migrasi SQLite lama diarsipkan di `prisma/migrations-sqlite/` (tidak dipakai Prisma CLI saat skema default PostgreSQL).
- `scripts/prisma-generate.mjs` memilih skema sesuai `DATABASE_URL` (process env > `.env.local` > `.env`): `postgresql://` / `postgres://` -> PostgreSQL; `file:` atau kosong -> SQLite. Skrip menyalin skema terpilih ke `prisma/.runtime/schema.prisma` (gitignored) lalu menjalankan `prisma generate`, sehingga `prisma/schema.prisma` tidak pernah ditimpa. Dipakai otomatis oleh `npm run dev`, `npm run build`, `npm run db:generate`, `npm run db:seed`, dan `buildCommand` Vercel.
- Migrasi PostgreSQL: `prisma/migrations/20261223000000_init_postgres/migration.sql` - dibuat dari `prisma migrate diff`, lalu dibuat idempotent (`CREATE TABLE/INDEX IF NOT EXISTS`, FK dicek via `pg_constraint`) agar tidak bentrok dengan `supabase/schema.sql`. `npm run db:deploy` menjalankannya dan mencatatnya di `_prisma_migrations`.
- `npm run db:seed` memakai `DIRECT_URL` (bila ada) untuk koneksi Prisma, lalu membuat ulang seluruh data simulasi + metrik model dari `ai-service/artifacts/metrics.json`.
- `npm run ai:sync` menyinkronkan metrik & prediksi backtest dari artefak AI (`predictions.json` tidak di-commit; hanya ada bila Anda pernah menjalankan pelatihan di mesin tersebut).

## 3. Seed idempotent (`seed.sql`, `seed-sales.sql`, export batch)

### `seed.sql`
- Master (`products`, `retailers`, `users`) memakai `ON CONFLICT (sku|code|email) DO UPDATE` → baris tidak terduplikasi dan nilai di-reset ke seed.
- Tabel anak memakai ID deterministik (`ord_seed_9001`, `oit_seed_0001`, …) dan merujuk FK lewat **natural key** (`retailers.code`, `products.sku`, `users.email`, `orders.order_no`) sehingga tetap benar walau database sudah berisi data dengan id `cuid` dari Prisma.
- `orders`, `order_items`, `notifications` memakai `DO NOTHING` agar tidak menimpa perubahan status yang dibuat lewat aplikasi (dan tidak memicu trigger transisi).
- Akun demo (sama dengan panel **AKUN DEMO** di `/login`):

  | Role | Email | Password |
  | --- | --- | --- |
  | Admin Distributor | `admin@demo.shelfready.id` | `Admin#2026` |
  | Manajer | `manager@demo.shelfready.id` | `Manager#2026` |
  | Retailer | `retailer1@demo.shelfready.id` (s.d. `retailer5@…`) | `Retailer#2026` |

  Hash password adalah bcrypt (cost 10) hasil seed; tidak ada password plaintext di database.

### `seed-sales.sql` — 175.200 baris
- Satu `INSERT … SELECT` set-based dari `generate_series(0, 364)` × 40 retailer × 12 produk (bukan 175 ribu INSERT terpisah).
- `ON CONFLICT (retailer_id, product_id, date) DO NOTHING` → eksekusi ulang tidak menambah baris.
- Rumus deterministik (`hashtext`): pola akhir pekan, musiman akhir tahun, ~3% hari stockout, ~8% hari overstock.
- **Kejujuran data:** angka KPI dari file ini **tidak identik** dengan laporan UAS (yang memakai simulator penuh `prisma/generator.ts` + snapshot `prisma/demo.db.gz`). Untuk data identik, gunakan `prisma/seed.ts` di PostgreSQL **atau** export batch di bawah.

### Export batch 1.500 baris (`scripts/export-supabase-sales.py`)
Untuk mengimpor histori penjualan asli dari SQLite lokal (mis. `prisma/dev.db` atau `prisma/demo.db.gz`) ke Supabase/PostgreSQL:

```bash
python scripts/export-supabase-sales.py                 # prisma/dev.db -> supabase/generated/sales-0001..0117.sql
python scripts/export-supabase-sales.py --db prisma/demo.db.gz --batch 1500
```

- Setiap file ≤ 1.500 baris berisi `BEGIN; INSERT … SELECT … ON CONFLICT DO NOTHING; COMMIT;`.
- ID baris diambil dari SQLite; FK di-resolve lewat `code`/`sku`, jadi aman terhadap perbedaan ID.
- Terapkan berurutan:

  ```bash
  for f in supabase/generated/sales-*.sql; do
    psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f "$f" || break
  done
  ```

  PowerShell:

  ```powershell
  Get-ChildItem supabase/generated/sales-*.sql | Sort-Object Name | ForEach-Object {
    psql $env:DIRECT_URL -v ON_ERROR_STOP=1 -f $_.FullName; if ($LASTEXITCODE -ne 0) { break }
  }
  ```

- **Jangan** menjalankan `seed-sales.sql` lalu export batch di tabel yang sama: baris dengan kunci `(retailer_id, product_id, date)` yang sudah ada tidak akan ditimpa.

---

## 4. RLS & isolasi data (`rls.sql`) — khusus Supabase

Tanpa `rls.sql`, tabel di skema `public` Supabase dapat diakses lewat REST API memakai **anon key** (termasuk `users.password_hash`) karena grant default Supabase. `rls.sql`:

1. Mengaktifkan RLS di 9 tabel (tanpa `FORCE`, sehingga koneksi owner Prisma tetap melewati RLS).
2. `REVOKE ALL … FROM anon` dan mencabut akses tabel `users` dari `authenticated`, lalu hanya memberi `SELECT` kolom aman (`id, name, email, role, retailer_id, is_active, created_at, updated_at`) → `password_hash` tidak pernah bisa dibaca lewat anon key.
3. Mapping identitas: klaim `email` JWT Supabase Auth → `public.users.email` (fungsi `sr_current_user_id()`, `sr_current_role()`, `sr_current_retailer_id()`).
4. Policy:
   - `retailer` hanya melihat `retailers` miliknya, `orders`/`order_items`/`sales_logs`/`predictions` dengan `retailer_id` miliknya, notifikasi miliknya; boleh membuat order `Draft`/`Diajukan`, mengedit order `Draft`/`Diajukan`/`Dijadwal Ulang`, membatalkan, dan mengonfirmasi `Diterima` atas order `Dikirim` miliknya.
   - `admin` membaca semua; menulis master; **tidak bisa** mengubah status menjadi `Diterima`/`Dibatalkan` (konfirmasi diterima = hak retailer).
   - `manager` hanya `SELECT` (tidak ada policy tulis).
   - `anon` tidak punya policy maupun grant → tidak melihat apa pun.

> Aplikasi tetap memakai koneksi owner Prisma; `rls.sql` adalah pertahanan berlapis untuk akses langsung via anon key/PostgREST. Bila nanti memakai Supabase Auth, pastikan email pengguna Supabase Auth sama dengan `users.email`.

---

## 5. Storage / lampiran — **tidak dipakai**

ShelfReady **tidak memiliki fitur upload bukti/lampiran** (diperiksa: tidak ada `FormData`/`multipart`/upload di route handler; satu-satunya file keluar adalah **ekspor CSV** KPI/pesanan yang dibuat di memori server dan dikirim sebagai `Content-Disposition: attachment`). Karena itu **tidak dibuat bucket apa pun** — tidak ada bucket furnitur/layout atau bucket lain yang tidak berhubungan dengan aplikasi.

**Fallback tanpa storage eksternal:** seluruh data (termasuk alasan AI dan `qty_recommended`) tersimpan di PostgreSQL; ekspor CSV berjalan tanpa storage apa pun. Bila kelak bukti pengiriman/nota diperlukan, rekomendasi desainnya:

- Bucket **privat** `order-attachments` (bukan public), path `{retailer_id}/{order_id}/{uuid}.{ext}`.
- MIME allowlist: `image/jpeg`, `image/png`, `application/pdf`; ukuran maks 2 MB per file.
- Policy `storage.objects`: `retailer` hanya INSERT/SELECT path dengan prefix `retailer_id` miliknya; `admin` SELECT semua; `manager` SELECT semua (read-only); tidak ada akses `anon`.
- Tanpa Supabase: simpan file di volume server atau object storage (S3/R2) dan tetap validasi MIME/ukuran di backend. Ini **di luar cakupan** proyek UAS saat ini.

---

## 6. Konfigurasi environment & deploy

### `.env` / `.env.local`
- **Prisma CLI** (`prisma migrate`, `prisma generate`, `prisma db push`) membaca `.env`, **bukan** `.env.local`. Simpan `DATABASE_URL` & `DIRECT_URL` di `.env` (atau ekspor sebagai env shell).
- **Next.js** membaca `.env.local` (di-.gitignore, tidak pernah di-commit) untuk override lokal, mis. `AUTH_SECRET`, `AI_SERVICE_URL`, `SHOW_DEMO_ACCOUNTS`. Buat dengan menyalin `.env.example` → `.env.local`, lalu isi `AUTH_SECRET` acak.
- Jangan pernah commit `.env`, `.env.local`, atau connection string asli.

### Variabel penting

| Variabel | Supabase | Neon | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | Pooler transaksi port **6543**, tambah `?pgbouncer=true&connection_limit=1&sslmode=require` | Connection string biasa (`?sslmode=require`) | Dipakai Prisma saat runtime |
| `DIRECT_URL` | Session/direct port **5432** (atau host `db.PROJECT_REF.supabase.co`) | Boleh sama dengan `DATABASE_URL` | Wajib untuk Prisma CLI/migrasi (`directUrl` di `prisma/schema.postgresql.prisma`) |
| `AUTH_SECRET` | Acak ≥ 32 karakter | Acak ≥ 32 karakter | Secret JWT cookie `httpOnly` (`jose`). Bila kosong, `NEXTAUTH_SECRET` dipakai sebagai alias; bila keduanya kosong → fallback demo. Aplikasi **tidak** memakai NextAuth/OAuth, jadi tidak ada callback URL yang perlu didaftarkan. |
| `NEXT_PUBLIC_APP_URL` | `https://shelfready-delta.vercel.app` | idem | Opsional (metadata); tidak memengaruhi login |
| `AI_SERVICE_URL` | URL FastAPI jika di-deploy | idem | Kosong → fallback "Estimasi Sederhana" |
| `SHOW_DEMO_ACCOUNTS` | `false` untuk production nyata | idem | Panel akun demo di `/login` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Opsional | — | Hanya bila memakai fitur Supabase (Auth/Storage/JS). Service role = rahasia server, jangan ber-prefix `NEXT_PUBLIC_`. |

### Kompatibilitas login `/login` & HTTP 500
- Login = `POST /api/auth/login` -> verifikasi bcrypt -> JWT cookie `httpOnly`. Tidak ada redirect/callback eksternal.
- Sumber HTTP 500 paling umum di produksi hanyalah **database salah konfigurasi**. Matriks perilaku (build memilih provider otomatis dari `DATABASE_URL`):

  | Kondisi Vercel | Perilaku |
  | --- | --- |
  | `DATABASE_URL` kosong / `file:` | Build memilih skema SQLite; mode demo snapshot `prisma/demo.db.gz` aktif - login 3 akun demo berhasil |
  | `DATABASE_URL=postgresql://...` + `DIRECT_URL` + `AUTH_SECRET` terisi | Build memilih skema PostgreSQL; Prisma memakai Supabase/Neon; mode snapshot nonaktif |
  | `DATABASE_URL=postgresql://...` tetapi DB belum di-migrate/seed | Koneksi ok tapi tabel tidak ada -> login 500. Jalankan `npm run db:deploy` lalu `npm run db:seed` (atau `supabase/setup-supabase.sql`) |
  | `DATABASE_URL` pooler 6543 tanpa `?pgbouncer=true&connection_limit=1` | Berisiko `prepared statement already exists` / koneksi habis -> login 500. Lengkapi parameter URL |
  | `DIRECT_URL` kosong saat menjalankan `npm run db:deploy` / `db:seed` | Prisma CLI berhenti dengan pesan `Environment variable not found: DIRECT_URL`. Isi `DIRECT_URL` di `.env` |
  | Kredensial DB salah / project di-pause | Login gagal (500 saat query; 401 untuk akun tidak ada) |

- `AUTH_SECRET` yang dipakai berganti-ganti antar-deploy akan membatalkan sesi lama (pengguna cukup login ulang), bukan HTTP 500.
- `prisma/schema.prisma` di repo **sudah PostgreSQL**; tidak perlu menyalin ulang manual. Untuk kembali ke SQLite lokal, cukup ubah `DATABASE_URL="file:./dev.db"` (skrip generate otomatis memilih `schema.sqlite.prisma`).

### Langkah Vercel (production nyata)
1. Provision database (bagian 7): Supabase -> tempel `supabase/setup-supabase.sql`; Neon/PostgreSQL -> `npm run db:deploy` + `npm run db:seed` (dari mesin yang `.env`-nya berisi URL database).
2. Vercel -> Project -> Settings -> Environment Variables (Production & Preview): `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, opsional `AI_SERVICE_URL`, `NEXT_PUBLIC_APP_URL=https://shelfready-delta.vercel.app`, `SHOW_DEMO_ACCOUNTS=false`.
3. Redeploy. Build command `node scripts/prisma-generate.mjs && next build` (`vercel.json`) otomatis memilih Prisma PostgreSQL karena `DATABASE_URL` terisi; tanpa env database, build tetap memilih SQLite + snapshot demo.
4. Uji `https://shelfready-delta.vercel.app/login` dengan akun dari database tersebut.

---

## 7. Langkah provisioning

### Opsi A - Supabase
1. https://supabase.com -> **New Project** -> tunggu provisioning.
2. **SQL Editor** -> New query -> tempel seluruh isi `supabase/setup-supabase.sql` -> Run (satu kali; membuat schema + seed + 175.200 penjualan + RLS). Alternatif terpisah: `schema.sql` -> `seed.sql` -> `seed-sales.sql` -> `rls.sql`.
   - Alternatif CLI: `psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql` (lalu file lain), atau `npm run db:deploy` (idempotent) bila database dibuat kosong.
3. Project Settings -> Database -> **Connection string**:
   - Transaction pooler (port 6543) -> `DATABASE_URL` (+ `?pgbouncer=true&connection_limit=1&sslmode=require`).
   - Session pooler / Direct (port 5432) -> `DIRECT_URL` (+ `&sslmode=require`).
4. Isi `.env`: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`.`npm run db:generate` (opsional; build/dev menjalankannya otomatis).
5. (Opsional) ingin data identik simulator penuh + metrik? Setelah `.env` benar: `npm run db:deploy` (aman/idempotent, mencatat migrasi) lalu `npm run db:seed` (memakai `DIRECT_URL`). Jangan lupa `rls.sql` sudah tercakup di `setup-supabase.sql`; `npm run db:seed` tidak menghapus policy RLS.
6. Jalankan lokal: `npm run dev` (web) + `npm run ai:dev` (AI), lalu uji `/login`.

### Opsi B - Neon
1. https://neon.tech -> **New Project** (region terdekat, mis. Singapore/Sydney) -> salin connection string.
2. Isi `.env`: `DATABASE_URL` = `DIRECT_URL` = connection string Neon + `AUTH_SECRET`.
3. `npm run db:deploy` (migrasi Prisma idempotent) lalu `npm run db:seed`. (`rls.sql` tidak dijalankan - memakai `auth.jwt()` khusus Supabase.)
4. Alternatif tanpa Prisma CLI: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql` lalu `seed.sql`, `seed-sales.sql`.
5. Jalankan `npm run dev` + `npm run ai:dev`, uji `/login`.

### Opsi C — MongoDB/MySQL?
Tidak didukung. Skema memakai fitur PostgreSQL (`DO`, trigger `plpgsql`, `generate_series`, `ON CONFLICT`).

---

## 8. Verifikasi

### 8.1 Idempotensi schema + seed
Jalankan berurutan (psql, `ON_ERROR_STOP=1`):

```bash
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql     # ulangi -> jumlah baris sama
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/seed-sales.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/seed-sales.sql # ulangi -> tetap 175.200
```

Query cek:

```sql
SELECT 'retailers' t, count(*) FROM public.retailers
UNION ALL SELECT 'products', count(*) FROM public.products
UNION ALL SELECT 'users', count(*) FROM public.users
UNION ALL SELECT 'orders', count(*) FROM public.orders
UNION ALL SELECT 'order_items', count(*) FROM public.order_items
UNION ALL SELECT 'notifications', count(*) FROM public.notifications
UNION ALL SELECT 'predictions', count(*) FROM public.predictions
UNION ALL SELECT 'model_metrics', count(*) FROM public.model_metrics
UNION ALL SELECT 'sales_logs', count(*) FROM public.sales_logs;
-- Harapan: 40 | 12 | 7 | 14 | 26 | 29 | 12 | 1 | 175200
```

### 8.2 Login 3 role & isolasi
Dengan aplikasi berjalan (`npm run dev`) dan DB mengarah ke PostgreSQL:

1. Buka `/login`, klik **Isi otomatis** untuk Retailer / Admin Distributor / Manajer → masuk ke `/retailer`, `/admin`, `/manager`.
2. Login sebagai retailer, lalu buka `http://localhost:3000/admin` → dialihkan (redirect) ke `/retailer`.
3. `curl` API admin dengan cookie retailer:
   ```bash
   curl -i -b ck-retailer.txt http://localhost:3000/api/admin/dashboard   # harapan: 403 Forbidden
   curl -i -b ck-retailer.txt http://localhost:3000/api/manager/kpi      # harapan: 403 Forbidden
   ```
4. `curl` aksi `receive` oleh admin pada order `Dikirim` → harapan **409** (backend `order-state.ts`).
5. KPI & CSV (manajer):
   ```bash
   curl -s -b ck-manager.txt "http://localhost:3000/api/manager/kpi?period=90d&type=all&area=all" | head -c 400
   curl -s -b ck-manager.txt -o kpi.csv "http://localhost:3000/api/manager/export?type=kpi"
   ```
   Harapan: JSON KPI berisi `kpis` (stockout/overstock/schedule/processing/adoption/modelAccuracy) dan CSV terunduh dengan header lengkap (UTF-8 BOM).
6. Suite E2E bawaan (SQLite lokal): `npm run test:e2e` → 191/191 saat layanan AI aktif.

### 8.3 Supabase RLS (SQL Editor, sebagai role `postgres`)
```sql
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename; -- semua true
SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public' ORDER BY 1,2;
```
Uji cepat dari klien REST dengan anon key (tanpa sesi): `GET /rest/v1/orders?select=*` harus mengembalikan `[]` / error permission, bukan data.

### 8.4 Yang sudah diverifikasi saat pembuatan (tanpa kredensial Supabase)
SQL di folder ini diuji pada **PGlite (PostgreSQL 16 WASM)** dua putaran berturut-turut:

- `schema.sql` + `seed.sql` dua kali → jumlah baris identik (40/12/7/14/26/29/12/1).
- `seed-sales.sql` dua kali → 175.200 baris (eksekusi kedua tidak menambah); stockout 2,96%, overstock 7,99%, harga valid.
- Trigger `updated_at` berubah; transisi legal `Disetujui → Dikirim` diterima; ilegal `Diajukan → Diterima` dan `Diterima → Dibatalkan` ditolak; CHECK role/qty/status tidak valid ditolak.
- `rls.sql` (dengan stub `auth.jwt()`): retailer1 melihat 8 order & hanya `RTL-001`; retailer2 melihat 3 order & hanya `RTL-002`; admin melihat 14 order & 7 user; `password_hash` tidak dapat dibaca `authenticated`; retailer1 tidak bisa mengubah order retailer2 (0 baris) dan tidak bisa menyetujui ordernya sendiri; retailer1 bisa konfirmasi `Diterima` atas order `Dikirim` miliknya; admin tidak bisa mengubah status menjadi `Diterima`; `anon` tidak melihat apa pun.
- `scripts/export-supabase-sales.py`: 175.200 baris → 117 file batch @1.500 baris; satu batch diterapkan ulang di PGlite tetap 1.500 baris (valid, idempotent).
- **Prisma + PostgreSQL (diuji pada PGlite 16 via soket TCP, 23 Des 2026):**
  - `prisma migrate deploy` -> `Applying migration 20261223000000_init_postgres` sukses; dijalankan ulang tetap sukses; pada DB yang sudah berisi `setup-supabase.sql` juga sukses tanpa error (idempotent, data tetap 14 order). Kolom hasil migrasi Prisma vs `supabase/schema.sql`: **identik 100 kolom**, 10 FK.
  - `npm run db:seed` -> selesai ?17-22 detik: 40 retailer, 12 produk, 7 user, 175.200 sales_logs, 420 order, 791 notifikasi, 1 metrik model (dari `metrics.json`). Diverifikasi dua kali pada server berbeda.
  - Aplikasi (`next build` + `next start`) diarahkan ke PostgreSQL via `DATABASE_URL=...?pgbouncer=true&connection_limit=1` + `DIRECT_URL`: login 3 role sukses (redirect `/retailer`, `/admin`, `/manager`), dashboard retailer/admin & KPI manajer 200.
  - **Suite E2E `npm run test:e2e` terhadap aplikasi ber-PostgreSQL: 191 lulus, 0 gagal** (auth, RBAC, order, transisi status, KPI, query analitik `$queryRaw`, ekspor CSV).
  - Catatan: prediksi backtest (`predictions`) pada database baru diisi lewat `npm run ai:sync` (butuh `predictions.json` yang memuat id retailer/produk dari database asal); metrik model sudah terisi dari seed.
- **Belum diuji end-to-end terhadap project Supabase/Neon sungguhan** karena tidak ada kredensial — jalankan bagian 8.1–8.3 setelah Anda membuat project.

---

## 9. Troubleshooting

| Gejala | Penyebab & solusi |
| --- | --- |
| `Environment variable not found: DIRECT_URL` | Prisma PostgreSQL membaca `DIRECT_URL` (`.env`, bukan hanya `.env.local`). Samakan dengan `DATABASE_URL` (Neon) atau pakai session/direct port 5432 (Supabase). |
| `prepared statement "s0" already exists` / koneksi habis di Supabase | Pakai transaction pooler port 6543 dengan `?pgbouncer=true&connection_limit=1`. |
| Login 500 setelah pindah ke Supabase | Database belum di-migrate/seed (jalankan `npm run db:deploy` / `setup-supabase.sql`), `DATABASE_URL` tanpa `?pgbouncer=true&connection_limit=1`, atau kredensial salah. |
| `relation "orders" does not exist` | Jalankan `supabase/schema.sql` di database yang benar (perhatikan `search_path`/schema `public`). |
| `new row violates row-level security policy` saat memakai anon key | Normal: tulis lewat backend Prisma (owner), atau pastikan email Supabase Auth = `users.email`. |
| `duplicate key value violates unique constraint` saat `prisma migrate deploy` | Anda menjalankan migrasi Prisma di database yang sudah dibuat oleh `schema.sql`. Pilih salah satu jalur. |
| Angka KPI berbeda dari laporan | `seed-sales.sql` memakai rumus ringkas. Gunakan `prisma/seed.ts` di PostgreSQL atau export batch dari SQLite untuk data identik. |
