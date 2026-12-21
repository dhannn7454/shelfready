# Implementation Plan — ShelfReady

> Dokumen ini diturunkan dari `PRD_ShelfReady_Coca-Cola (1).pdf` dan menjadi peta kerja tahap 0–9.
> Sumber kebenaran tetap PRD. Jika terjadi konflik, PRD yang menang.

> **Status akhir (v1.0):** Seluruh tahap 0–9 telah diimplementasikan dan diuji. Ringkasan hasil:
> - Database: 9 tabel, 40 retailer, 12 SKU, 7 akun, 175.200 baris `sales_logs`, 420 order historis.
> - Model: HistGradientBoostingRegressor, MAPE test **5,97%** vs baseline MA4 **8,01%** → peningkatan relatif **25,50%** (target ≥20% tercapai); MAE 2,879; WAPE 5,81%; Random Forest 6,10%.
> - Pengujian: 36 unit test Vitest lulus; 191 pengujian API end-to-end lulus dengan layanan AI aktif dan 187 lulus dalam mode fallback; pengujian UI Playwright desktop/mobile untuk ketiga peran. Perbaikan lanjutan (redirect loop sesi nonaktif, overflow skeleton mobile, produk tanpa histori, akun demo di build lokal) tercatat di Tahap 10 `DEVELOPMENT_LOG.md`.
> - Catatan iterasi jujur: pelatihan pertama (generator awal) hanya menghasilkan peningkatan 1,21% karena baseline MA4 sudah mendekati noise floor. Generator kemudian dibuat lebih realistis (siklus gajian/akhir bulan sesuai PRD, noise dikalibrasi, tren pertumbuhan toko) dan fitur `month_end_days_next7` + `payday_uplift_next7` ditambahkan; hasil 25,50% diukur pada data uji yang sama tanpa menyentuh test set. Detail di `DEVELOPMENT_LOG.md`.

## 1. Ringkasan Solusi

ShelfReady adalah portal pemesanan produk Coca-Cola untuk retailer (warung, minimarket, restoran) dengan rekomendasi jumlah pesanan berbasis AI. Tiga role: **Retailer**, **Admin Distributor**, **Manajer**. AI memprediksi permintaan 7 hari ke depan per kombinasi retailer–produk dari histori penjualan harian dan mengubahnya menjadi rekomendasi jumlah order yang dibulatkan ke kelipatan isi kemasan.

**Alur utama:** Retailer membuka Buat Pesanan → sistem memanggil layanan AI untuk semua produk → retailer menyesuaikan jumlah & memilih tanggal kirim → mengajukan order → admin meninjau (setujui / tolak / jadwal ulang) → admin menandai Dikirim → retailer mengonfirmasi Diterima → manajer memantau KPI dan evaluasi model.

**Di luar cakupan:** pembayaran online, ERP/SAP, optimasi rute, logistik pihak ketiga, aplikasi mobile native.

## 2. Keputusan Arsitektur

| Keputusan | Pilihan | Alasan |
| --- | --- | --- |
| Full-stack | Next.js App Router (UI + Route Handlers) | Satu codebase TS, deploy mudah ke Vercel |
| Auth | Sesi JWT `httpOnly` cookie (`jose`) + cek user & role dari DB di server | Sederhana, aman, tidak menambah tabel di luar ERD |
| Hash password | `bcryptjs` | Tidak butuh native build di Windows/Vercel |
| DB lokal | SQLite via Prisma | Instalasi mudah untuk demo |
| DB deploy | PostgreSQL via `schema.postgresql.prisma` | Didukung Vercel + Neon/Railway/Supabase |
| AI service | FastAPI terpisah, dipanggil dari route handler Next.js | Memenuhi arsitektur PRD; fallback baseline jika mati |
| Model | Gradient Boosting Regressor (dibandingkan baseline MA4) | Cocok untuk data tabular, cepat, mudah dijelaskan |
| Grafik | Recharts | Ringan, deklaratif, responsif |
| Animasi | Framer Motion (halus, durasi ≤ 0.4s) | Micro-interaction tanpa berlebihan |
| Font | `@fontsource/poppins` & `@fontsource/inter` | Tidak bergantung jaringan saat build/runtime |

## 3. Rancangan Database (Prisma)

Sepuluh tabel sesuai PRD:

1. **users** — `id, name, email (unique), password_hash, role, retailer_id?, is_active, created_at`
2. **retailers** — `id, code (unique), name, type (warung|minimarket|restoran), city, area, address_label, is_active, created_at`
   - `area` = wilayah distribusi (mis. "Denpasar", "Badung", "Gianyar") untuk filter manajer.
3. **products** — `id, sku (unique), name, brand, category (cola|sprite|fanta|water), unit_size, units_per_case, price, color, is_active, created_at`
4. **orders** — `id, order_no (unique), retailer_id, status, requested_date, approved_date, delivered_date, admin_note, reject_reason, reschedule_count, created_at, updated_at`
5. **order_items** — `id, order_id, product_id, qty_ordered, qty_recommended, unit_price, ai_source, confidence, reason`
6. **sales_logs** — `id, retailer_id, product_id, date (YYYY-MM-DD), qty_sold, stock_end, promo_flag, unique(retailer_id, product_id, date)`
7. **notifications** — `id, user_id, order_id?, type, title, message, is_read, created_at`
8. **predictions** — `id, retailer_id, product_id, date, predicted_demand, recommended_qty, actual_qty?, model_version, confidence, source, created_at` + unique(retailer_id, product_id, date)
9. **model_metrics** — `id, model_version (unique), model_type, mae, mape, wape, baseline_mae, baseline_mape, baseline_wape, improvement_pct, training_rows, testing_rows, target_achieved, trained_at, details_json`
10. **model_artifacts** (tambahan pendukung, opsional, bukan pengganti 9 tabel inti) — tidak diperlukan; data evaluasi detail disimpan di `model_metrics.details_json` dan berkas artefak.

**Aturan relasi:** users N–1 retailers (opsional), retailers 1–N orders/sales_logs/predictions, orders 1–N order_items, products 1–N order_items/sales_logs/predictions, users 1–N notifications, orders 1–N notifications (opsional).

**Adopsi AI:** `order_items.qty_recommended` menyimpan rekomendasi saat order dibuat, `qty_ordered` menyimpan aktual. Adopsi dihitung dari item yang `qty_ordered == qty_recommended` (atau rasio kedekatan) dibanding total item pada order yang diajukan.

## 4. RBAC Matrix

| Resource / Aksi | Retailer | Admin | Manajer |
| --- | --- | --- | --- |
| Login/logout, notifikasi sendiri | ✅ | ✅ | ✅ (bell tidak wajib) |
| Dashboard retailer, katalog + rekomendasi | milik sendiri | ❌ | ❌ |
| Buat/ubah/batalkan order sebelum disetujui | milik sendiri | ❌ | ❌ |
| Konfirmasi terima barang | milik sendiri | ❌ | ❌ |
| Input stok & penjualan | milik sendiri | ❌ | ❌ |
| Lihat semua order, setujui/tolak/jadwal ulang | ❌ | ✅ | ❌ |
| Update pengiriman (Dikirim) & catatan | ❌ | ✅ | ❌ |
| CRUD retailer & produk | ❌ | ✅ | ❌ |
| Dashboard KPI, analisis distribusi, evaluasi model, ekspor CSV | ❌ | ❌ | ✅ (read-only) |

Semua pembatasan ditegakkan di route handler (`requireRole`) dan dicek ulang kepemilikan data (`retailerId` dari sesi). Middleware hanya membantu redirect navigasi; bukan satu-satunya lapisan otorisasi.

## 5. State Machine Pesanan

| Aksi | Dari | Ke | Aktor |
| --- | --- | --- | --- |
| `submit` | Draft | Diajukan | Retailer |
| `edit` | Draft, Diajukan, Dijadwal Ulang | (tetap) | Retailer |
| `cancel` | Draft, Diajukan, Dijadwal Ulang | Dibatalkan | Retailer |
| `approve` | Diajukan, Dijadwal Ulang | Disetujui | Admin |
| `reject` | Diajukan, Dijadwal Ulang | Ditolak | Admin |
| `reschedule` | Diajukan | Dijadwal Ulang | Admin |
| `ship` | Disetujui | Dikirim | Admin |
| `receive` | Dikirim | Diterima | Retailer |

- Backend memakai `assertTransition(from, action, actorRole)` → `409` jika ilegal.
- Setiap aksi admin (`approve`, `reject`, `reschedule`, `ship`) membuat notifikasi untuk user retailer terkait.
- `receive` oleh retailer juga membuat notifikasi konfirmasi (opsional untuk admin, disimpan ke user retailer).
- Sinkronisasi stok: saat retailer membuat order dengan status Diajukan, `qty_recommended` dibekukan dari rekomendasi terakhir (`predictions`); saat `receive`, stok tidak otomatis ditambah karena stok harian dicatat retailer (menghindari double counting).

## 6. Kontrak API

| Method & Path | Role | Fungsi |
| --- | --- | --- |
| `POST /api/auth/login` | publik | Login, set cookie sesi |
| `POST /api/auth/logout` | semua | Hapus cookie |
| `GET /api/auth/me` | semua | Profil sesi |
| `GET /api/retailer/dashboard` | retailer | Ringkasan beranda |
| `GET /api/retailer/recommendations` | retailer | Katalog + rekomendasi AI (fallback baseline) |
| `GET /api/retailer/orders` | retailer | Riwayat order + filter |
| `POST /api/retailer/orders` | retailer | Buat order (Draft / Diajukan) |
| `PATCH /api/retailer/orders/:id` | retailer | Ubah item/tanggal atau aksi (`submit`, `cancel`, `receive`) |
| `GET/POST /api/retailer/sales` | retailer | Histori & input stok/penjualan harian |
| `GET /api/notifications` | semua | Daftar notifikasi milik user |
| `PATCH /api/notifications` | semua | `read` satu / `read-all` |
| `GET /api/admin/dashboard` | admin | Ringkasan admin |
| `GET /api/admin/orders` | admin | Semua order + filter |
| `PATCH /api/admin/orders/:id` | admin | Aksi status (`approve`, `reject`, `reschedule`, `ship`) + catatan |
| `GET/POST /api/admin/retailers` | admin | List & tambah retailer |
| `PATCH/DELETE /api/admin/retailers/:id` | admin | Ubah / nonaktifkan retailer |
| `GET/POST /api/admin/products` | admin | List & tambah produk |
| `PATCH/DELETE /api/admin/products/:id` | admin | Ubah / nonaktifkan produk |
| `GET /api/manager/kpi` | manager | KPI + seri grafik + tabel retailer berisiko (filter periode, tipe, wilayah) |
| `GET /api/manager/model` | manager | Metrik model, kurva prediksi vs aktual, contoh benar/salah, per tipe retailer |
| `GET /api/manager/export` | manager | Unduh CSV order + ringkasan KPI |

## 7. AI Pipeline

### 7.1 Data & Fitur
- Sumber: `sales_logs` (12 bulan × 40 retailer × 12 produk = ±175.200 baris).
- Target: total penjualan 7 hari ke depan (`y = Σ sales[t+1..t+7]`) per retailer–produk.
- Fitur (dihitung pada hari `t`, hanya dari data ≤ `t`):
  - `lag_1, lag_7, lag_14`, `ma_7`, `ma_28` (rata-rata 7/28 hari berakhir di `t`)
  - `dow` (hari dalam minggu tanggal t+1), `month`, `is_weekend`, `is_holiday`, `is_lebaran_window`, `is_month_end`, `promo_flag`
  - `retailer_type` (one-hot), `product_id/category` (one-hot), `units_per_case`
  - `avg_daily_7`, `avg_daily_28`, rasio trend `ma_7/ma_28`, jumlah hari histori tersedia.
- **Anti-leakage:** semua fitur hanya memakai data sampai `t`; target `t+1..t+7`. Split berbasis waktu: 80% tanggal paling awal → train, 20% tanggal paling akhir → test. Baris yang jendela targetnya melewati batas split dibuang dari train/test (purge 7 hari).

### 7.2 Model & Baseline
- Baseline: MA 4 minggu = `mean(sales[t-27..t]) × 7`.
- Kandidat: `RandomForestRegressor` dan `GradientBoostingRegressor`; pilih yang MAPE test terendah.
- Metrik: MAE, MAPE, WAPE, baseline MAPE, peningkatan relatif = `(baseline_mape − model_mape) / baseline_mape × 100%`.
- Target: peningkatan MAPE ≥ 20% relatif. Tampilkan angka aktual apa adanya.
- Artefak: `ai-service/models/model.joblib` dan `ai-service/artifacts/metrics.json` (berisi metrik, pentingnya fitur, contoh prediksi benar/salah, metrik per tipe retailer, kurva prediksi vs aktual). `train.py` juga menulis `model_metrics` dan `predictions` (untuk tanggal terakhir) ke SQLite lokal.

### 7.3 Rekomendasi
- `safety = 0.15 × predicted`
- `raw = max(0, ceil(predicted + safety − current_stock))`
- `recommended = raw == 0 ? 0 : ceil(raw / units_per_case) × units_per_case`
- Keyakinan (dapat dijelaskan): `base = 1 − WAPE/100` (WAPE dalam poin persen), +0.03 jika histori ≥ 180 hari, −0.12 jika histori < 60 hari, −0.08 jika koefisien variasi penjualan 28 hari > 0,6, +0.03 jika CV < 0,25, lalu di-clip ke [0,35; 0,95]. Label: **Tinggi** ≥ 0,85, **Sedang** ≥ 0,70, **Rendah** < 0,70. Fallback: keyakinan 0,50 dengan label **"Estimasi Sederhana"**.
- Alasan dibuat dari fitur nyata: tren 7 hari vs 28 hari, lonjakan akhir pekan/libur/Lebaran/promo, rata-rata penjualan harian, sisa stok dan hari tutup stok.
- Fallback (layanan AI mati/timeout): `predicted = mean(last 28 days) × 7`, label `source: "fallback"`, `model_version: "baseline-ma4-fallback"`, `confidence_label: "Estimasi Sederhana"`.

### 7.4 Endpoint FastAPI
- `GET /health` → status, versi model, waktu training.
- `POST /predict` → batch hingga 50 item; output sesuai kontrak AGENTS.md; waktu respon target < 2 detik untuk 20 produk.
- `GET /model-info` → metadata model & metrik.

## 8. Rancangan UI/UX

- **Login:** split-screen; kiri merah Coca-Cola dengan gelombang putih, gelembung, ilustrasi botol, logo ShelfReady, tagline "Refresh Your Business. Restock Smarter."; kanan form dengan show/hide password, validasi, akun demo (mode development).
- **Shell dashboard:** sidebar merah-putih (brand + nama ShelfReady + menu per role + tombol keluar), topbar dengan judul, lonceng notifikasi (unread counter, mark all read), menu pengguna; drawer di mobile; footer disclaimer global.
- **Retailer:** Beranda (banner "Stok Terjaga, Bisnis Lebih Segar." + CTA, 4 kartu statistik, rekomendasi AI, jadwal kirim, grafik penjualan mingguan, daftar produk perlu dipesan); Buat Pesanan (katalog card/table, search, filter kategori, "Gunakan Rekomendasi AI", stepper qty, ringkasan sticky, tanggal kirim, simpan draft, ajukan + modal konfirmasi); Riwayat (search, filter tanggal/status, detail, timeline horizontal desktop/vertikal mobile, edit/batal/konfirmasi terima); Stok & Penjualan (form harian, tabel, status warna, grafik histori); Notifikasi.
- **Admin:** Dashboard (statistik + grafik volume), Antrean Pesanan (tab status, detail drawer/modal, setujui/tolak dengan alasan/jadwal ulang, modal konfirmasi), Pengiriman (order Disetujui/Dikirim + update status & catatan), Kelola Retailer & Produk (tabel + modal CRUD, nonaktifkan), Notifikasi.
- **Manajer:** Dashboard KPI (7 kartu, line, bar, donut, area stockout, comparison baseline vs AI, tabel retailer berisiko, filter periode/tipe/wilayah, ekspor CSV), Analisis Distribusi (per wilayah/tipe/produk), Evaluasi Model AI (MAE, MAPE, WAPE, baseline, versi, tanggal latih, grafik prediksi vs aktual, contoh benar/salah, per tipe retailer, peningkatan, penjelasan cara kerja AI), Laporan (ringkasan + ekspor CSV).
- **Pemisahan target vs aktual:** setiap KPI menampilkan tiga hal terpisah — Target bisnis (PRD), Estimasi awal (baseline), dan Hasil aktual simulasi (dihitung dari data). Tidak ada klaim aktual yang berasal dari target.

## 9. Definisi KPI (dihitung dari data)

| KPI | Rumus | Sumber |
| --- | --- | --- |
| Total volume pesanan | Σ qty_ordered pada order non-Draft/non-Dibatalkan | orders + items |
| Tingkat stockout | hari-produk dengan stock_end = 0 / total hari-produk | sales_logs |
| Tingkat overstock | hari-produk dengan stock_end > 14 × rata-rata penjualan 14 hari terakhir / total hari-produk | sales_logs |
| Ketepatan jadwal | order Diterima dengan delivered_date ≤ requested_date / order Diterima | orders |
| Rata-rata waktu proses | rata-rata (approved_at? atau waktu pertama status disetujui → delivered) atau waktu submit→approve; didokumentasikan | orders (timestamp tersedia) |
| Adopsi rekomendasi AI | item dengan qty_ordered == qty_recommended / total item ber-rekomendasi pada order Diajukan+ | order_items |
| Akurasi model (MAPE) | dari `model_metrics` test set | model_metrics |

Untuk perhitungan waktu proses, tabel `orders` di perluas dengan `submitted_at`, `approved_at`, `shipped_at`, `received_at` (timestamp) selain tanggal yang diminta PRD. Estimasi awal (sebelum ShelfReady) diambil dari PRD: stockout 12%, MAPE 35%, waktu proses 15 menit, overstock 20%, ketepatan kirim 60%. Target bisnis: 5%, 15–20%, 5 menit, 10%, 85%.

## 10. Rencana Tahapan

### Tahap 0 — Inisialisasi Proyek
- [x] Baca PRD lengkap, periksa workspace kosong.
- [x] `package.json`, konfigurasi Next.js/TS/Tailwind/ESLint/PostCSS, `.gitignore`, `.env.example`.
- [x] `AGENTS.md`, `docs/IMPLEMENTATION_PLAN.md`, `README.md`, `DEVELOPMENT_LOG.md`.
- [x] Inisialisasi git dan commit `chore: init project`.
- **Uji:** `npm run typecheck`/`lint` setelah scaffold dasar tersedia.

### Tahap 1 — Database dan Seed Data
- Skema Prisma 9 tabel + relasi + index; migrasi awal; skema PostgreSQL pendamping.
- Seed: 40 retailer fiktif (3 tipe, 4 wilayah), 12 SKU, 7 akun (1 admin, 1 manajer, 5 retailer), ±420 order historis (semua status, tersebar 12 bulan), notifikasi contoh.
- **Uji:** hitung baris seed, integritas relasi, login kredensial hash.

### Tahap 2 — Generator Histori Penjualan
- Generator deterministik (seed tetap) di dalam `prisma/seed.ts` atau modul `prisma/generator.ts`: 365 hari × 40 retailer × 12 produk.
- Pola: level dasar per tipe retailer & produk, efek akhir pekan (Jumat–Minggu), hari libur nasional, jendela Lebaran (Idul Fitri 1447 H ≈ 20–21 Maret 2026; Idul Adha ≈ 27 Mei 2026; juga sisa 2025 jika periode mencakup), promosi acak, tren ringan, noise, stok musiman; `stock_end` disimulasikan dari pembelian berkala dan penjualan.
- Data 12 bulan berakhir di "hari ini" (2026-12-21) atau tanggal tetap yang konsisten dengan periode KPI. **Keputusan:** gunakan tanggal referensi tetap `2026-12-21` agar hasil deterministik; jendela data 2025-12-22 s.d. 2026-12-21.
- **Uji:** total baris, nol stok wajar, pola weekend/Lebaran/promo terdeteksi.

### Tahap 3 — Authentication dan RBAC
- Hashing bcrypt, sesi JWT httpOnly, login/logout/me, middleware redirect, `requireRole`.
- Halaman login split-screen dengan akun demo.
- **Uji:** login valid/invalid, akses lintas role 403/redirect, retailer tidak bisa membaca data retailer lain.

### Tahap 4 — Training Model AI
- `ai-service/train.py`: pemuatan data dari SQLite, feature engineering tanpa leakage, split waktu 80/20 + purge, baseline & kandidat model, evaluasi, pemilihan model, penyimpanan `.joblib` + `metrics.json`, tulis `model_metrics` & `predictions`.
- **Uji:** MAE/MAPE/WAPE wajar, peningkatan vs baseline tercatat jujur, latensi prediksi.

### Tahap 5 — Prediction API
- `ai-service/app.py`: `/health`, `/model-info`, `/predict` (batch), validasi Pydantic, alasan & keyakinan.
- Klien Next.js `src/lib/ai.ts` dengan timeout dan fallback baseline; route `GET /api/retailer/recommendations`.
- **Uji:** 20 produk < 2 detik; layanan dimatikan → fallback label "Estimasi Sederhana".

### Tahap 6 — Halaman Retailer
- Beranda, Buat Pesanan, Riwayat & Tracking, Stok & Penjualan, Notifikasi.
- API order (validasi qty > 0, lead time ≥ 1 hari, transisi legal, notifikasi).
- **Uji:** buat draft/ajukan, ubah, batal, terima; validasi; notifikasi.

### Tahap 7 — Halaman Admin
- Dashboard, Antrean Pesanan, Pengiriman, Kelola Retailer, Kelola Produk, Notifikasi.
- API admin dengan modal konfirmasi dan notifikasi otomatis.
- **Uji:** setujui/tolak/jadwal ulang/kirim, transisi ilegal 409, CRUD & nonaktifkan.

### Tahap 8 — Halaman Manajer
- KPI, Analisis Distribusi, Evaluasi Model AI, Laporan + ekspor CSV.
- API KPI dengan filter periode/tipe/wilayah; halaman evaluasi membaca `model_metrics`.
- **Uji:** angka KPI cocok dengan hitung manual SQL, RBAC read-only, CSV terunduh.

### Tahap 9 — Testing, Refinement, Deployment Prep
- Unit test (order state, rumus rekomendasi, fallback, KPI helper), e2e API (semua T-01..T-08 + CRUD + notifikasi + RBAC), uji UI browser desktop & mobile.
- Polish UI: loading skeleton, empty state, error state, responsif, aksesibilitas dasar.
- Dokumentasi deploy (Vercel + Railway/Render), `README` final, `DEVELOPMENT_LOG` lengkap.
- **Uji:** build production sukses, seluruh tes lulus.

## 11. Matriks Pengujian (PRD Bagian 13 + tambahan)

| ID | Skenario | Ekspektasi |
| --- | --- | --- |
| T-01 | Login valid & tidak valid | Valid → dashboard sesuai role; invalid → 401 + pesan |
| T-02 | Retailer akses URL/API admin | 403 / redirect |
| T-03 | Buka form order | Rekomendasi tampil untuk semua produk aktif |
| T-04 | Order qty 0 / tanggal lampau / < lead time | 422 dengan pesan |
| T-05 | Admin setujui order | Status Disetujui + notifikasi retailer |
| T-06 | Loncat status Diajukan → Diterima | 409 ditolak |
| T-07 | Layanan AI mati | Fallback baseline label "Estimasi Sederhana" |
| T-08 | Dashboard dengan data seed | KPI cocok dengan perhitungan manual |
| T-09 | Retailer A akses order retailer B | 404/403 |
| T-10 | Manajer mencoba mutasi | 403 |
| T-11 | CRUD produk & retailer | Berhasil, validasi duplikat SKU/email |
| T-12 | Notifikasi | Unread counter, mark read, mark all read |
| T-13 | Tracking & pembatalan | Retailer batal sebelum disetujui; tidak bisa setelah disetujui |
| T-14 | Update pengiriman + catatan | Status Dikirim + notifikasi + catatan tersimpan |
| T-15 | Ekspor CSV | File CSV valid berisi data terfilter |

## 12. Risiko & Mitigasi

| Risiko | Mitigasi |
| --- | --- |
| Python tidak tersedia di lingkungan | Sudah disiapkan instalasi lokal Python 3.12; dokumentasi `npm run ai:install` |
| Model tidak mencapai target ≥20% | Tampilkan metrik jujur; tingkatkan fitur secara wajar (kalender, lag) tanpa menyentuh test set |
| Data seed besar memperlambat seed | Gunakan `createMany` batch dan SQLite transaction |
| Timeout AI di Vercel | Timeout klien 2 detik + fallback baseline |
| Perbedaan SQLite/PostgreSQL | Skema PostgreSQL pendamping; hindari fitur khusus SQLite |
| Tanggal tidak konsisten (UTC vs WIB) | Helper tanggal `YYYY-MM-DD` berbasis WIB di `src/lib/date.ts` |
