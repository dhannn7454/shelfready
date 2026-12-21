# AGENTS.md — Panduan Kerja AI Coding Agent untuk ShelfReady

## 1. Identitas Proyek

- **Nama:** ShelfReady — Predictive Ordering Portal for Coca-Cola Retailers
- **Jenis:** Aplikasi web full-stack dengan fitur AI (prediksi permintaan 7 hari).
- **Konteks:** Proyek akademik UAS mata kuliah AI dalam Bisnis. **Bukan platform resmi Coca-Cola.**
- **Sumber kebenaran:** `PRD_ShelfReady_Coca-Cola (1).pdf` (9 halaman) dan `docs/IMPLEMENTATION_PLAN.md`.
- **Rencana & log:** `docs/IMPLEMENTATION_PLAN.md`, `DEVELOPMENT_LOG.md`.

## 2. Stack Wajib

| Lapisan | Teknologi |
| --- | --- |
| Web (UI + API) | Next.js 15 (App Router, TypeScript), Tailwind CSS, komponen bergaya Shadcn UI, Lucide React, Recharts, Framer Motion |
| Database | Prisma ORM + SQLite (lokal) / PostgreSQL (deployment) |
| AI Service | Python 3.12, FastAPI, scikit-learn, pandas, NumPy, joblib |
| Auth | Cookie sesi `httpOnly` bertanda tangan (JWT via `jose`), password hash `bcryptjs` |
| Validasi | Zod di semua route handler |
| Testing | Vitest (unit) + skrip uji end-to-end API (`npm run test:e2e`) |

## 3. Aturan Produk

1. **Bahasa antarmuka:** seluruh UI, pesan validasi, notifikasi, dan alasan AI memakai **Bahasa Indonesia**.
2. **Mata uang:** selalu format Rupiah (`Rp12.500`) memakai `formatRupiah`.
3. **Data:** 100% dummy/simulasi. Jangan memakai nama orang, nomor telepon, alamat, atau transaksi nyata.
4. **Branding:** Primary `#F40009`, Secondary `#B90009`, Background `#F5F5F5`, Surface `#FFFFFF`, Text `#171717`. Heading Poppins, body Inter. Sidebar merah-putih, kartu rounded dengan soft shadow, aksen gelombang & gelembung. Hindari animasi berlebihan.
5. **Non-goals (jangan dibuat):** pembayaran online, integrasi ERP/SAP, optimasi rute kendaraan, integrasi logistik pihak ketiga, aplikasi mobile native.
6. **Footer global:** `ShelfReady — Academic Project | Simulated Data | Not an Official Coca-Cola Platform.`

## 4. Aturan Keamanan & Data

- Password **tidak pernah** disimpan plaintext; gunakan `bcryptjs` (cost 10).
- Sesi disimpan di cookie `httpOnly`, `sameSite=lax`, `secure` di production. Secret dari `AUTH_SECRET` (min. 32 karakter).
- **RBAC wajib di sisi server** pada setiap route handler dan layout terproteksi:
  - `retailer` hanya boleh mengakses data dengan `retailer_id` miliknya sendiri. Setiap query retailer **wajib** memfilter `retailerId` dari sesi, bukan dari parameter request.
  - `admin` mengelola order, pengiriman, retailer, produk. Tidak boleh mengakses halaman laporan manajer.
  - `manager` hanya baca (GET) untuk dashboard, analisis, evaluasi model, ekspor CSV. Semua request mutasi dari manajer ditolak `403`.
- Semua input divalidasi server-side dengan Zod. Transisi status order yang tidak valid **ditolak backend** (`409`).
- Jangan pernah commit `.env`, API key, atau password asli. Hanya `.env.example` yang di-commit. Password demo seed hanya untuk lokal.
- Jangan menyimpan rekomendasi AI hardcoded. Rekomendasi berasal dari layanan FastAPI; bila gagal → fallback baseline Moving Average 4 minggu dengan label **"Estimasi Sederhana"**.

## 5. Alur Status Pesanan (State Machine)

```
Draft ──submit──▶ Diajukan
Diajukan ──approve──▶ Disetujui
Diajukan ──reject──▶ Ditolak
Diajukan ──reschedule──▶ Dijadwal Ulang
Dijadwal Ulang ──approve──▶ Disetujui
Dijadwal Ulang ──reject──▶ Ditolak
Disetujui ──ship──▶ Dikirim
Dikirim ──receive (retailer)──▶ Diterima
Draft / Diajukan / Dijadwal Ulang ──edit / cancel oleh retailer──▶ Draft / Dibatalkan
```

- Status tersimpan: `Draft`, `Diajukan`, `Disetujui`, `Ditolak`, `Dijadwal Ulang`, `Dikirim`, `Diterima`, `Dibatalkan`.
- Transisi yang tidak ada di daftar di atas harus menghasilkan `409 Conflict`.
- Setiap perubahan status oleh admin menghasilkan notifikasi in-app untuk retailer terkait.
- Definisi tunggal transisi ada di `src/lib/order-state.ts` dan dipakai bersama oleh backend, UI, dan tes.

## 6. Arsitektur Folder

```
src/
  app/
    login/                  # split-screen login
    retailer/               # beranda, order, orders, stock, notifications
    admin/                  # dashboard, orders, shipping, retailers, products, notifications
    manager/                # KPI, distribution, model, reports
    api/                    # route handlers (auth, retailer, admin, manager, notifications)
  components/
    ui/                     # primitif gaya Shadcn (button, card, dialog, ...)
    layout/                 # AppShell, Sidebar, Topbar, NotificationBell, Footer
    charts/                 # pembungkus Recharts
    product/                # ilustrasi produk SVG
  lib/                      # prisma, auth, rbac, order-state, recommendation, kpi, format, utils
prisma/
  schema.prisma             # SQLite (lokal)
  schema.postgresql.prisma  # PostgreSQL (deployment)
  seed.ts                   # seed master + histori penjualan + order
ai-service/
  train.py                  # pelatihan baseline + model, evaluasi, simpan .joblib
  app.py                    # FastAPI: /health, /predict, /model-info
  models/                   # model.joblib (tidak di-commit)
  artifacts/                # metrics.json, dsb. (tidak di-commit)
scripts/                    # utilitas & uji e2e
tests/                      # unit test Vitest
```

## 7. Kontrak AI

- `POST /predict` menerima `{ items: [{ retailer_id, product_id, current_stock, as_of_date? }] }` dan mengembalikan per item: `predicted_demand_7d`, `recommended_qty`, `safety_stock`, `confidence` (0–1), `confidence_label`, `reason`, `model_version`, `source` (`model` | `fallback`), serta `model_version`, `latency_ms`.
- Rumus: `Order = max(0, ceil(prediksi 7 hari + 0.15 × prediksi − stok saat ini))`, dibulatkan ke atas ke kelipatan `units_per_case` (hanya jika hasil > 0).
- Model: baseline Moving Average 4 minggu; model utama Gradient Boosting/Random Forest. Split berbasis waktu 80/20. Fitur tidak boleh memakai data masa depan ( semua lag/rolling di-`shift` ).
- Metrik jujur: tampilkan hasil evaluasi apa adanya. Jangan memanipulasi angka.

## 8. Konvensi Kode

- TypeScript strict; hindari `any` kecuali terpaksa.
- Import menggunakan alias `@/*` → `src/*`.
- Komponen UI memakai `cn()` dan varian `cva`; ikon dari `lucide-react`.
- Route handler: `export const runtime = "nodejs"` (Prisma butuh Node runtime), `export const dynamic = "force-dynamic"` untuk route ber-sesi.
- Format respons error konsisten: `{ error: string, details?: unknown }` dengan status HTTP yang tepat (`400`, `401`, `403`, `404`, `409`, `422`, `500`).
- Timezone transaksi: gunakan tanggal kalender `YYYY-MM-DD` (WIB) agar tidak bergeser oleh UTC.
- Tidak ada tombol dekoratif: setiap tombol harus memiliki aksi nyata.

## 9. Perintah Penting

```bash
npm run dev            # web + API (http://localhost:3000)
npm run ai:dev         # layanan AI (http://127.0.0.1:8000)
npm run db:migrate     # migrasi Prisma
npm run db:seed        # seed data dummy
npm run ai:train       # latih model + tulis metrik
npm run test           # unit test
npm run test:e2e       # uji API end-to-end
npm run typecheck      # cek TypeScript
npm run lint           # ESLint
npm run build          # build production
```

## 10. Workflow Pengembangan

1. Kerjakan sesuai tahap di `docs/IMPLEMENTATION_PLAN.md` (Tahap 0–9).
2. Sebelum commit: jalankan `typecheck`, `lint`, dan tes yang relevan.
3. Gunakan **Conventional Commit** (`chore:`, `feat:`, `fix:`, `test:`, `docs:`, `style:`, `refactor:`).
4. Catat ringkasan tiap tahap di `DEVELOPMENT_LOG.md`: fitur, file, cara kerja, hasil uji, kendala & solusi, cara menjalankan.
5. Setelah tiap tahap, jelaskan ke pengguna agar kode dapat dipresentasikan.
