# ShelfReady — Predictive Ordering Portal for Coca-Cola Retailers

> **ShelfReady — Academic Project | Simulated Data | Not an Official Coca-Cola Platform.**

ShelfReady adalah portal pemesanan produk Coca-Cola untuk retailer (warung, minimarket, restoran) dengan rekomendasi jumlah pesanan berbasis AI. Aplikasi ini dibuat sebagai proyek akademik UAS mata kuliah **AI dalam Bisnis** dan menggunakan **100% data simulasi**.

![Status](https://img.shields.io/badge/status-active-F40009) ![Next.js](https://img.shields.io/badge/Next.js-15-171717) ![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6) ![Prisma](https://img.shields.io/badge/Prisma-6-2D3748) ![AI](https://img.shields.io/badge/AI-FastAPI%20%2B%20scikit--learn-0E9F6E)

---

## Daftar Isi

1. [Fitur Utama](#fitur-utama)
2. [Tangkapan Layar](#tangkapan-layar)
3. [Alur Pengguna](#alur-pengguna)
4. [Arsitektur](#arsitektur)
4. [Teknologi](#teknologi)
5. [Memulai (Quick Start)](#memulai-quick-start)
6. [Akun Demo](#akun-demo)
7. [Variabel Lingkungan](#variabel-lingkungan)
8. [Skrip NPM](#skrip-npm)
9. [Model AI](#model-ai)
10. [Peran & Hak Akses](#peran--hak-akses)
11. [Alur Status Pesanan](#alur-status-pesanan)
12. [Struktur Folder](#struktur-folder)
13. [Pengujian](#pengujian)
14. [Deployment](#deployment)
15. [Batasan Proyek](#batasan-proyek)
16. [Dokumentasi](#dokumentasi)

---

## Fitur Utama

### Retailer
- **Beranda** dengan sapaan personal, total stok, pesanan aktif, risiko kehabisan stok, rekomendasi AI, jadwal pengiriman berikutnya, grafik penjualan mingguan, dan daftar produk yang perlu segera dipesan.
- **Buat Pesanan** dengan katalog 12 SKU (tampilan kartu & tabel), pencarian, filter kategori, prediksi permintaan 7 hari, jumlah rekomendasi AI, tingkat keyakinan, alasan rekomendasi, tombol **Gunakan Rekomendasi AI**, stepper jumlah, ringkasan pesanan, tanggal pengiriman, simpan draft, dan ajukan pesanan dengan modal konfirmasi.
- **Riwayat Pesanan** dengan pencarian, filter tanggal & status, detail pesanan, timeline horizontal (desktop) / vertikal (mobile), edit/batal sebelum disetujui, dan konfirmasi penerimaan barang.
- **Stok & Penjualan** untuk mencatat stok dan penjualan harian per produk; data langsung menjadi input prediksi AI.
- **Notifikasi in-app** dengan lonceng, unread counter, tandai dibaca, dan tandai semua dibaca.

### Admin Distributor
- Dashboard ringkasan (total pesanan, menunggu persetujuan, disetujui, dalam pengiriman, selesai, retailer aktif) dan grafik volume pesanan.
- Antrean pesanan: lihat detail, setujui, tolak dengan alasan, jadwalkan ulang, dengan modal konfirmasi.
- Pengiriman: perbarui status, tambahkan catatan pengiriman.
- CRUD retailer & produk (termasuk nonaktifkan tanpa menghapus histori).
- Setiap perubahan status mengirim notifikasi ke retailer terkait.

### Manajer (read-only)
- Dashboard KPI dengan filter periode, tipe retailer, dan wilayah.
- Grafik tren pesanan (line), penjualan per produk (bar), distribusi status (donut), tren stockout (area), perbandingan baseline vs AI.
- Tabel retailer berisiko kehabisan stok.
- Halaman Evaluasi Model AI: MAE, MAPE, WAPE, baseline MAPE, versi & tanggal pelatihan model, grafik prediksi vs aktual, contoh prediksi benar & salah, evaluasi per tipe retailer, dan penjelasan sederhana cara kerja AI.
- Ekspor laporan CSV (order & ringkasan KPI).

### AI
- Prediksi permintaan **7 hari ke depan** per retailer–produk dengan **Gradient Boosting / Random Forest** (scikit-learn).
- Baseline **Moving Average 4 minggu** sebagai pembanding.
- Split data berbasis waktu **80% awal / 20% akhir** dengan *purge* 7 hari untuk mencegah kebocoran data.
- Rekomendasi order: `max(0, ceil(prediksi + 15% stok pengaman − stok saat ini))`, dibulatkan ke kelipatan isi kemasan.
- Tingkat keyakinan & alasan rekomendasi yang dapat dijelaskan.
- **Fallback** ke baseline dengan label **"Estimasi Sederhana"** bila layanan AI gagal/timeout.

---

## Tangkapan Layar

| Login split-screen | Beranda Retailer |
| --- | --- |
| ![Login](docs/screenshots/01-login-desktop.png) | ![Beranda Retailer](docs/screenshots/03-retailer-dashboard.png) |

| Buat Pesanan + Rekomendasi AI | Dashboard Admin Distributor |
| --- | --- |
| ![Buat Pesanan](docs/screenshots/04-retailer-order.png) | ![Dashboard Admin](docs/screenshots/20-admin-dashboard.png) |

| Dashboard KPI Manajer | Evaluasi Model AI |
| --- | --- |
| ![Dashboard KPI](docs/screenshots/40-manager-dashboard.png) | ![Evaluasi Model](docs/screenshots/43-manager-model.png) |

> Seluruh tangkapan layar memakai data simulasi. Lihat folder [`docs/screenshots`](./docs/screenshots) untuk gambar lainnya.

---

## Alur Pengguna

```
Login (retailer) → Beranda → Buat Pesanan (rekomendasi AI) → Ajukan Pesanan
      ↓
Admin: Antrean Pesanan → Setujui / Tolak / Jadwal Ulang → Dikirim
      ↓
Retailer: Notifikasi → Riwayat Pesanan → Konfirmasi Diterima
      ↓
Manajer: Dashboard KPI → Analisis Distribusi → Evaluasi Model AI → Laporan (CSV)
```

---

## Arsitektur

```
┌──────────────────────────────┐        ┌──────────────────────────────┐
│  Browser (React 19)          │        │  FastAPI (Python 3.12)       │
│  Next.js App Router + UI     │        │  POST /predict               │
└──────────────┬───────────────┘        │  model.joblib (scikit-learn) │
               │ fetch (cookie sesi)    └──────────────▲───────────────┘
┌──────────────▼───────────────┐                       │ HTTP (timeout 3,5 dtk)
│  Next.js Route Handlers      │───────────────────────┘
│  Auth + RBAC + Zod + Prisma  │   fallback MA4 bila AI gagal
└──────────────┬───────────────┘
               │
      ┌────────▼─────────┐
      │ SQLite / Postgres│
      │ 9 tabel (Prisma) │
      └──────────────────┘
```

---

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, komponen gaya Shadcn UI, Lucide React, Recharts, Framer Motion |
| Backend | Next.js Route Handlers, Prisma ORM, Zod, bcryptjs, jose (JWT cookie) |
| Database | SQLite (lokal), PostgreSQL (deployment) |
| AI | Python 3.12, FastAPI, scikit-learn, pandas, NumPy, joblib |
| Testing | Vitest, skrip uji API end-to-end |

---

## Memulai (Quick Start)

### Prasyarat
- Node.js 20+ (disarankan 22/24) dan npm
- Python 3.11+ (disarankan 3.12)
- Git

### 1. Clone & instal dependensi

```bash
git clone <url-repo-anda> shelfready
cd shelfready
npm install
npm run ai:install
```

> Di Windows, jika perintah `python` belum dikenali, gunakan `py -3` atau path Python Anda, misalnya:
> `& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m pip install -r ai-service/requirements.txt`

### 2. Siapkan environment

```bash
# PowerShell
Copy-Item .env.example .env
# Bash / macOS / Linux
cp .env.example .env
```

Ganti `AUTH_SECRET` di `.env` dengan string acak (minimal 32 karakter):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Siapkan database & seed data dummy

**Default proyek: PostgreSQL (Supabase / Neon).** Isi `DATABASE_URL` (pooler/aplikasi) dan `DIRECT_URL` (direct/session) di `.env`, lalu pilih salah satu jalur provisioning:

```bash
# Jalur A - migrasi Prisma (idempotent; aman juga di DB yang sudah dibuat supabase/schema.sql)
npm run db:deploy
npm run db:seed

# Jalur B - Supabase SQL Editor: tempel supabase/setup-supabase.sql (schema + seed + sales + RLS)
#           lalu (opsional) seed ulang lewat Prisma:
npm run db:seed
```

`npm run db:seed` memakai `DIRECT_URL` untuk PostgreSQL, membuat ulang: 40 retailer fiktif, 12 SKU, 7 akun (1 admin, 1 manajer, 5 retailer), ~175.000 baris penjualan harian (12 bulan), ~420 order historis dengan berbagai status, notifikasi, dan metrik model dari `ai-service/artifacts/metrics.json`. Prediksi backtest (`npm run ai:sync`) membutuhkan `ai-service/artifacts/predictions.json` lokal.

**Fallback lokal SQLite (opsional, tanpa database eksternal):** ubah `.env` menjadi `DATABASE_URL="file:./dev.db"` (komentari `DIRECT_URL`), lalu:

```bash
npm run db:sqlite:push   # buat skema SQLite dari prisma/schema.sqlite.prisma
npm run db:seed
```

Skema Prisma dipilih otomatis oleh `scripts/prisma-generate.mjs` berdasarkan awalan `DATABASE_URL` (`postgresql://` ? PostgreSQL, `file:`/kosong ? SQLite). Detail Supabase/Neon: [`supabase/README.md`](./supabase/README.md).

### 4. Latih model AI

```bash
npm run ai:train
```

Perintah ini melatih baseline + model, menulis `ai-service/models/model.joblib`, `ai-service/artifacts/metrics.json`, serta menyimpan metrik dan prediksi ke database.

### 5. Jalankan aplikasi (dua terminal)

```bash
# Terminal 1 — layanan AI
npm run ai:dev

# Terminal 2 — aplikasi web
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

> **Mode demo tanpa layanan AI:** biarkan terminal AI mati. Aplikasi tetap berjalan dan menampilkan rekomendasi fallback dengan label **"Estimasi Sederhana"**.

---

## Akun Demo

Tersedia hanya untuk pengembangan lokal (dibuat oleh `prisma/seed.ts`, dapat diubah lewat `.env`):

| Peran | Email | Password | Dashboard |
| --- | --- | --- | --- |
| Retailer | `retailer1@demo.shelfready.id` | `Retailer#2026` | `/retailer` |
| Retailer | `retailer2@demo.shelfready.id` | `Retailer#2026` | `/retailer` |
| Retailer | `retailer3@demo.shelfready.id` | `Retailer#2026` | `/retailer` |
| Retailer | `retailer4@demo.shelfready.id` | `Retailer#2026` | `/retailer` |
| Retailer | `retailer5@demo.shelfready.id` | `Retailer#2026` | `/retailer` |
| Admin Distributor | `admin@demo.shelfready.id` | `Admin#2026` | `/admin` |
| Manajer | `manager@demo.shelfready.id` | `Manager#2026` | `/manager` |

> Kredensial di atas adalah **password dummy** untuk data simulasi. Jangan gunakan di production.

---

## Variabel Lingkungan

Lihat `.env.example` untuk daftar lengkap.

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | URL SQLite lokal / PostgreSQL (opsional di Vercel — mode demo otomatis memakai snapshot `prisma/demo.db.gz`) |
| `AUTH_SECRET` | - | Secret penandatangan JWT (wajib untuk produksi nyata; bila kosong memakai `NEXTAUTH_SECRET` sebagai alias, lalu fallback demo di Vercel) |
| `DIRECT_URL` | - | Koneksi langsung/session Prisma untuk migrasi PostgreSQL/Supabase (wajib saat memakai `prisma/schema.postgresql.prisma`) |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | - | Opsional; hanya bila memakai fitur Supabase (Auth/Storage/JS). Aplikasi berjalan tanpa ketiganya |
| `SESSION_TTL_HOURS` | `12` | Masa berlaku sesi |
| `SHOW_DEMO_ACCOUNTS` | `true` (default) | Panel "AKUN DEMO" + tombol "Isi otomatis" tampil di `/login` secara default, termasuk di deployment demo Vercel. Isi `false` untuk menyembunyikannya pada deployment publik dengan data nyata |
| `AI_SERVICE_URL` | `http://127.0.0.1:8000` | Base URL layanan FastAPI |
| `AI_SERVICE_TIMEOUT_MS` | `3500` | Batas waktu panggilan AI sebelum fallback (respons normal ±0,4–1 detik; timeout dilonggarkan agar tahan cold-start) |
| `SEED_ADMIN_PASSWORD` | `Admin#2026` | Password akun demo admin saat seeding |
| `SEED_MANAGER_PASSWORD` | `Manager#2026` | Password akun demo manajer saat seeding |
| `SEED_RETAILER_PASSWORD` | `Retailer#2026` | Password akun demo retailer saat seeding |

---

## Skrip NPM

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan web + API (port 3000) |
| `npm run build` / `npm start` | Build & menjalankan production |
| `npm run typecheck` | Pemeriksaan TypeScript |
| `npm run lint` | ESLint |
| `npm run db:generate` | Generate Prisma Client sesuai provider `DATABASE_URL` (PostgreSQL/SQLite dipilih otomatis) |
| `npm run db:deploy` | Menerapkan migrasi PostgreSQL (`prisma/migrations`, idempotent) |
| `npm run db:migrate` | Membuat/menerapkan migrasi PostgreSQL saat pengembangan |
| `npm run db:seed` | Mengisi data dummy + metrik model (PostgreSQL memakai `DIRECT_URL`) |
| `npm run db:sqlite:push` | (Fallback) membuat skema SQLite lokal dari `prisma/schema.sqlite.prisma` |
| `npm run db:reset` | Reset database PostgreSQL + seed ulang |
| `npm run ai:sync` | Sinkronisasi metrik & prediksi dari `ai-service/artifacts` ke database |
| `npm run ai:dev` | Menjalankan layanan FastAPI (port 8000) |
| `npm run ai:train` | Melatih model AI & menyimpan metrik |
| `npm run test` | Unit test (Vitest) |
| `npm run test:e2e` | Uji API end-to-end terhadap server berjalan |

---

## Model AI

### Framing masalah
Untuk setiap kombinasi retailer–produk, model memprediksi **total penjualan 7 hari ke depan** (`y = Σ penjualan hari t+1 … t+7`). Prediksi ini menjadi dasar jumlah pesanan agar stok cukup sampai pengiriman berikutnya.

### Fitur (hanya dari data ≤ hari t)
- Lag penjualan 1, 7, dan 14 hari
- Rata-rata bergerak 7 dan 28 hari + rasio tren (`MA7 / MA28`)
- Rasio stok terhadap penjualan, penanda promosi 7 hari terakhir & hari ini
- Hari dalam minggu, bulan, akhir pekan, akhir bulan
- Jumlah hari akhir bulan (25–31) & efek siklus gajian dalam 7 hari ke depan
- Penanda hari libur nasional & jendela Lebaran
- Tipe retailer (warung/minimarket/restoran)
- Kategori produk & isi per kemasan

### Baseline vs Model
- **Baseline:** rata-rata penjualan 4 minggu terakhir × 7.
- **Kandidat model:** Random Forest Regressor dan HistGradientBoostingRegressor (Gradient Boosting); dipilih yang MAPE test-nya terendah.
- **Split waktu:** 80% tanggal awal untuk training, 20% tanggal akhir untuk testing; baris yang jendela targetnya menyeberang batas dibuang (*purge* 7 hari). Fitur tidak pernah memakai data setelah hari t.
- **Metrik:** MAE, MAPE, WAPE, baseline MAPE, peningkatan relatif, metrik per tipe retailer, fitur terpenting, contoh prediksi benar & salah.

### Hasil Evaluasi Aktual (data uji 20% terakhir, 10 Okt–14 Des 2026)

| Metrik | Baseline MA 4 minggu | Model AI (HistGradientBoosting) | Keterangan |
| --- | ---: | ---: | --- |
| MAE (unit / 7 hari) | 4,021 | **2,879** | Semakin rendah semakin baik |
| MAPE | 8,01% | **5,97%** | Rata-rata kesalahan relatif |
| WAPE | 8,11% | **5,81%** | Lebih tahan saat nilai aktual kecil/nol |
| Peningkatan MAPE relatif | — | **+25,50%** | Target PRD ≥ 20% → **tercapai** |
| Kandidat Random Forest | — | MAPE 6,10% | Kalah dari Gradient Boosting |

Per tipe retailer: Warung MAPE 6,04% (baseline 8,23%, +26,6%), Minimarket 6,08% (baseline 8,73%, +30,4%), Restoran 5,67% (baseline 6,59%, +14,0%). Angka diambil apa adanya dari `ai-service/artifacts/metrics.json` setelah pelatihan; bila data/seed berubah, latih ulang model untuk memperbarui angka.

### Rumus rekomendasi
```
stok_pengaman = 0,15 × prediksi_permintaan_7_hari
order_kasar    = max(0, ceil(prediksi + stok_pengaman − stok_saat_ini))
rekomendasi    = 0 bila order_kasar = 0, selain itu ceil(order_kasar / isi_per_kemasan) × isi_per_kemasan
```

### Tingkat keyakinan & alasan
Keyakinan dihitung dari WAPE model pada data uji: `base = 1 − WAPE/100`, lalu disesuaikan dengan panjang histori (≥180 hari: +0,03; <60 hari: −0,12) dan kestabilan penjualan (koefisien variasi 28 hari >0,6: −0,08; <0,25: +0,03), di-clip ke rentang 0,35–0,95. Label: **Tinggi** (≥0,85), **Sedang** (≥0,70), **Rendah** (<0,70), atau **Estimasi Sederhana** (fallback, konstan 0,50). Alasan rekomendasi dibangkitkan dari fitur nyata (tren 7 hari vs 28 hari, efek akhir pekan/libur/Lebaran/promo, sisa stok).

### Fallback
Bila layanan FastAPI mati atau melebihi timeout (`AI_SERVICE_TIMEOUT_MS`), Next.js menghitung baseline MA4 sendiri dari `sales_logs` dan memberi label `source: "fallback"` + `confidence_label: "Estimasi Sederhana"`. Halaman tetap berfungsi penuh, termasuk pembuatan pesanan (item ditandai `ai_source = fallback`).

Detail teknis dan hasil evaluasi lihat `DEVELOPMENT_LOG.md` dan halaman **Manajer → Evaluasi Model AI**.

---

## Peran & Hak Akses

| Kemampuan | Retailer | Admin | Manajer |
| --- | :---: | :---: | :---: |
| Melihat dashboard sendiri | ✅ | — | — |
| Rekomendasi AI & buat pesanan | ✅ | — | — |
| Ubah/batal order sebelum disetujui | ✅ | — | — |
| Konfirmasi terima barang | ✅ | — | — |
| Input stok & penjualan | ✅ | — | — |
| Lihat semua order | — | ✅ | — |
| Setujui / tolak / jadwal ulang | — | ✅ | — |
| Update pengiriman & catatan | — | ✅ | — |
| CRUD retailer & produk | — | ✅ | — |
| Dashboard KPI, analisis, evaluasi model | — | — | ✅ (baca) |
| Ekspor CSV | — | — | ✅ |

Semua aturan ditegakkan **di sisi server** (route handler + pengecekan kepemilikan data).

---

## Alur Status Pesanan

```
Draft ──ajukan──▶ Diajukan ──setujui──▶ Disetujui ──kirim──▶ Dikirim ──terima──▶ Diterima
                    │
                    ├──tolak──▶ Ditolak
                    └──jadwal ulang──▶ Dijadwal Ulang ──setujui──▶ Disetujui
Draft / Diajukan / Dijadwal Ulang ──batal──▶ Dibatalkan
```

Transisi di luar diagram ditolak backend dengan `409 Conflict`.

---

## Struktur Folder

```
.
├── AGENTS.md                    # Panduan kerja AI coding agent
├── DEVELOPMENT_LOG.md           # Log pengembangan per tahap
├── docs/
│   └── IMPLEMENTATION_PLAN.md   # Rencana implementasi lengkap
├── prisma/
│   ├── schema.prisma            # Skema SQLite
│   ├── schema.postgresql.prisma # Skema PostgreSQL untuk deployment
│   ├── seed.ts                  # Seed data dummy
│   └── migrations/              # Migrasi Prisma
├── ai-service/
│   ├── train.py                 # Pelatihan model + evaluasi
│   ├── app.py                   # FastAPI (/predict, /health, /model-info)
│   ├── requirements.txt
│   ├── models/                  # model.joblib (generated)
│   └── artifacts/               # metrics.json (generated)
├── scripts/
│   └── e2e-test.ts              # Uji API end-to-end
├── tests/                       # Unit test Vitest
└── src/
    ├── app/                     # Halaman & route handler
    ├── components/              # UI, layout, grafik, ilustrasi produk
    ├── lib/                     # prisma, auth, rbac, order-state, AI client, format
    └── types/
```

---

## Pengujian

```bash
npm run test          # unit test: state machine, rumus rekomendasi, helper KPI, fallback
npm run test:e2e      # uji API end-to-end (server web harus berjalan)
```

Skenario yang diuji mencakup login valid/invalid, RBAC tiap role, kebocoran data antar-retailer, pembuatan order, validasi jumlah & tanggal, rekomendasi AI, persetujuan/penolakan/penjadwalan ulang, transisi ilegal, pengiriman, notifikasi, CRUD produk & retailer, KPI, ekspor CSV, dan fallback saat layanan AI dimatikan.

---

## Deployment

### Opsi A (Direkomendasikan untuk demo) — Vercel **tanpa database eksternal**
Aplikasi sudah dilengkapi **mode demo mandiri** agar dapat berjalan di Vercel hanya dengan meng-import repositori GitHub — **tanpa set `DATABASE_URL`, `AUTH_SECRET`, atau environment variable apa pun**.

Cara kerja:
1. Snapshot database SQLite demo (`prisma/demo.db.gz`, ±7,5 MB) disertakan di repositori: 40 retailer, 12 SKU, 7 akun, 175.200 baris penjualan 12 bulan, 420 order, 791 notifikasi, model metrics, dan 2.400 prediksi.
2. `next.config.ts` menyertakan snapshot tersebut ke setiap serverless function (`outputFileTracingIncludes`).
3. Saat berjalan di Vercel (`VERCEL=1`), `src/lib/prisma.ts` mengekstrak snapshot ke folder sementara `os.tmpdir()` dan memakai Prisma dengan `datasourceUrl: file:/tmp/shelfready-demo.db`.
4. `AUTH_SECRET` memakai fallback demo yang sama dengan middleware bila env tidak diset, sehingga login 3 akun demo langsung berfungsi.
5. Bila `AI_SERVICE_URL` kosong, rekomendasi AI otomatis memakai **fallback baseline Moving Average 4 minggu** berlabel **"Estimasi Sederhana"** — halaman tetap berfungsi penuh.

**Batasan mode demo ini:**
- Data bersifat sementara: setiap *cold start* (instance serverless baru) database kembali ke snapshot awal. Pesanan/ubah data dari sesi demo dapat hilang saat instance didaur ulang.
- Tidak cocok untuk data nyata atau multi-pengguna produksi.
- Jika ingin AI model penuh di Vercel, deploy layanan FastAPI (Opsi C) lalu set `AI_SERVICE_URL` di Vercel.

Langkah deploy: import `https://github.com/dhannn7454/shelfready` di Vercel -> framework terdeteksi Next.js, build command dari `vercel.json` (`node scripts/prisma-generate.mjs && next build`) -> Deploy. Selesai. Saat `DATABASE_URL` kosong/`file:`, build otomatis memilih skema SQLite (`prisma/schema.sqlite.prisma`) sehingga mode demo tetap jalan; saat `DATABASE_URL` berisi PostgreSQL, build memilih skema PostgreSQL.

### Opsi B (Produksi nyata) - PostgreSQL / Supabase / Neon (default proyek)
`prisma/schema.prisma` sudah memakai PostgreSQL (`provider = "postgresql"`, `url = DATABASE_URL`, `directUrl = DIRECT_URL`). Panduan lengkap: [`supabase/README.md`](./supabase/README.md).
1. Siapkan project **Supabase** atau **Neon**, salin connection string (Supabase: pooler port 6543 + `?pgbouncer=true&connection_limit=1` untuk `DATABASE_URL`; session/direct port 5432 untuk `DIRECT_URL`).
2. Isi `.env` (Prisma CLI) / `.env.local` (Next.js): `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET` (acak >= 32 karakter).
3. Siapkan database (pilih **salah satu**):
   - `npm run db:deploy` - migrasi Prisma `prisma/migrations/20261223000000_init_postgres` (idempotent; aman juga bila tabel sudah dibuat `supabase/schema.sql`), atau
   - tempel `supabase/setup-supabase.sql` di Supabase SQL Editor (schema + seed + 175.200 penjualan + RLS).
4. Isi data: `npm run db:seed` (memakai `DIRECT_URL`; membuat 40 retailer, 12 SKU, 7 akun demo, 420 order, notifikasi, metrik model). Opsional: `npm run ai:sync` untuk metrik + prediksi dari artefak AI.
5. Di Vercel set env (Production & Preview): `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, opsional `AI_SERVICE_URL`, `NEXT_PUBLIC_APP_URL=https://shelfready-delta.vercel.app`, `SHOW_DEMO_ACCOUNTS="false"`. Login `/login` memakai JWT cookie sendiri - tidak perlu callback URL NextAuth/OAuth. Build command: `node scripts/prisma-generate.mjs && next build`.
6. Tanpa `DATABASE_URL` di Vercel, build otomatis memakai SQLite + snapshot demo (`prisma/demo.db.gz`); dengan `DATABASE_URL=postgresql://...`, aplikasi memakai PostgreSQL dan snapshot demo nonaktif. Jangan mengisi `DATABASE_URL` PostgreSQL tanpa `DIRECT_URL` saat menjalankan Prisma CLI (`migrate`/`seed`).

### Opsi C — Layanan AI → Railway / Render
- **Railway:** buat service dari repo yang sama dengan *root directory* `ai-service`.
  - Build: `pip install -r requirements.txt`
  - Start: `uvicorn app:app --host 0.0.0.0 --port $PORT`
  - Model & artefak (`models/model.joblib` ±1,4 MB dan `artifacts/metrics.json`) sudah disertakan di repositori sehingga layanan siap jalan tanpa pelatihan ulang. `artifacts/predictions.json` (8 MB) tidak di-commit karena hanya dipakai untuk sinkronisasi ke database lokal.
  - Tersedia `ai-service/Dockerfile`, `ai-service/railway.json`, `ai-service/render.yaml`, dan `ai-service/Procfile`.
- **Render:** gunakan `ai-service/render.yaml` (Blueprint) atau buat Web Service dengan konfigurasi yang sama.
- Setelah URL publik layanan AI didapat, perbarui `AI_SERVICE_URL` di Vercel (opsional; tanpa itu Vercel memakai fallback "Estimasi Sederhana").

> **Catatan:** Jangan meng-commit `.env` atau kredensial asli. Snapshot `prisma/demo.db.gz` hanya berisi data simulasi. Untuk demo lokal, latih model dengan `npm run ai:train`.

---

## Batasan Proyek

Sesuai PRD, hal-hal berikut **tidak** termasuk cakupan:

- Pembayaran online
- Integrasi ERP/SAP asli
- Optimasi rute kendaraan
- Integrasi logistik pihak ketiga
- Aplikasi mobile native
- Penggunaan data riil Coca-Cola atau data pribadi

Seluruh merek produk yang disebut adalah merek dagang pemiliknya masing-masing dan hanya digunakan untuk keperluan ilustrasi akademik.

---

## Dokumentasi

- [`AGENTS.md`](./AGENTS.md) — panduan kerja AI coding agent
- [`docs/IMPLEMENTATION_PLAN.md`](./docs/IMPLEMENTATION_PLAN.md) — rencana implementasi & definisi KPI
- [`DEVELOPMENT_LOG.md`](./DEVELOPMENT_LOG.md) — log pengembangan tahap 0–9

---

**ShelfReady — Academic Project | Simulated Data | Not an Official Coca-Cola Platform.**
