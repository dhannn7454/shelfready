# DEVELOPMENT_LOG — ShelfReady

Dokumen ini mencatat proses pengembangan ShelfReady oleh AI coding agent per tahap, sebagai bukti proses untuk laporan UAS. Setiap entri memuat: fitur yang dibuat, file yang dibuat/diubah, cara kerja, hasil pengujian, kendala & solusi, serta instruksi menjalankan.

- **Sumber kebutuhan:** `PRD_ShelfReady_Coca-Cola (1).pdf`
- **Rencana kerja:** `docs/IMPLEMENTATION_PLAN.md`
- **Panduan agent:** `AGENTS.md`
- **Lingkungan:** Windows 11, Node.js v24.20.0, npm 11.19.0, Git 2.56.1, Python 3.12.8 (diinstal saat Tahap 0 karena belum tersedia di PATH).

---

## Tahap 0 — Inisialisasi Proyek

**Commit:** `chore: init project` (lihat riwayat git)

### Ringkasan Prompt
> Bertindaklah sebagai Senior Full-Stack Developer, UI/UX Designer, Database Engineer, dan ML Engineer. Baca PRD ShelfReady, periksa struktur folder, buat implementation plan, AGENTS.md, README.md, dan .env.example, lalu kerjakan Tahap 0.

### Fitur / Keluaran
- Membaca seluruh 9 halaman PRD (ekstraksi teks via `pdfjs-dist`) dan merangkum kebutuhan ke `docs/IMPLEMENTATION_PLAN.md`.
- Inisialisasi proyek Next.js 15 + TypeScript + Tailwind CSS + ESLint.
- Konfigurasi tema awal (warna Coca-Cola, font Poppins/Inter, shadow, animasi halus).
- `.env.example` lengkap dengan seluruh variabel yang dibutuhkan (DB, auth, layanan AI, seed).
- `.env` lokal dibuat dari `.env.example` dengan `AUTH_SECRET` acak (tidak di-commit).
- `.gitignore` untuk Node, Next.js, database lokal, model joblib, artefak, dan file lingkungan.
- `AGENTS.md` berisi aturan produk, keamanan, RBAC, state machine order, kontrak AI, konvensi kode, dan workflow.
- `README.md` awal berisi ringkasan fitur, arsitektur, cara menjalankan, akun demo, dan panduan deployment.
- Instalasi Python 3.12.8 lokal dan dependensi layanan AI (`fastapi`, `uvicorn`, `scikit-learn`, `pandas`, `numpy`, `joblib`).

### File yang Dibuat / Diubah
- `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `tailwind.config.ts`, `eslint.config.mjs`
- `.gitignore`, `.env.example` (`.env` lokal tidak di-commit)
- `AGENTS.md`, `README.md`, `DEVELOPMENT_LOG.md`, `docs/IMPLEMENTATION_PLAN.md`
- `ai-service/requirements.txt`

### Cara Kerja
- Proyek memakai App Router Next.js sebagai satu codebase untuk UI dan API (Route Handlers).
- Layanan AI dipisah sebagai FastAPI Python agar pipeline scikit-learn berjalan native dan dapat dideploy terpisah (Railway/Render).
- Rencana implementasi memecah pekerjaan menjadi Tahap 0–9 sesuai PRD Bagian 15, dengan definisi KPI, kontrak API, state machine, dan matriks pengujian yang disepakati sebelum coding fitur.

### Hasil Pengujian
- Ekstraksi PRD: 9 halaman, 21.784 karakter berhasil dibaca.
- `npm run typecheck`, `npm run lint`: dijalankan setelah scaffold dasar tersedia (lihat hasil di bawah).
- Pemeriksaan `git status`: hanya file sumber & konfigurasi yang di-commit; `.env`, `node_modules`, database, dan model tidak masuk repositori.

### Kendala & Solusi
- **Kendala:** `python` tidak ditemukan di PATH (hanya alias Microsoft Store). **Solusi:** mengunduh dan menginstal Python 3.12.8 resmi (installer resmi python.org) secara *per-user* di `%LOCALAPPDATA%\Programs\Python\Python312`; skrip npm tetap memakai `python` sehingga pengguna perlu memastikan Python ada di PATH atau menyesuaikan perintah.
- **Kendala:** ekstraksi PDF dengan pustaka Node perlu penanganan baris. **Solusi:** skrip kecil `pdfjs-dist` dengan penggabungan baris berdasarkan posisi Y.

### Instruksi Menjalankan
```bash
npm install
npm run ai:install
# salin .env.example → .env lalu isi AUTH_SECRET
npm run typecheck
npm run lint
```

---
