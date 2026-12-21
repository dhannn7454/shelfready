/**
 * Uji API end-to-end ShelfReady (black-box terhadap server yang berjalan).
 *
 * Jalankan:
 *   npm run test:e2e
 *
 * Prasyarat:
 *   - `npm run dev` berjalan di http://localhost:3000
 *   - Database sudah di-seed (`npm run db:seed`)
 *   - Layanan AI boleh hidup (mode model) atau mati (mode fallback) — tes menyesuaikan otomatis.
 *
 * Script ini membuat data uji (order, produk & retailer sementara yang dinonaktifkan lagi).
 * Setelah selesai, jalankan `npm run db:seed && npm run ai:train` bila ingin mengembalikan data demo bersih.
 */

const BASE_URL = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const WIB_OFFSET = 7 * 60 * 60 * 1000;

function todayWIB(): string {
  return new Date(Date.now() + WIB_OFFSET).toISOString().slice(0, 10);
}
function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

let passed = 0;
const failures: string[] = [];
function section(title: string) {
  console.log(`\n── ${title} ──────────────────────────────────────────────`);
}
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✗ ${name}${detail !== undefined ? ` → ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}` : ""}`);
  }
}

interface ApiResult<T = any> {
  status: number;
  ok: boolean;
  data: T;
  text: string;
  headers: Headers;
}

class Client {
  cookie = "";
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async req<T = any>(method: string, path: string, body?: unknown, opts?: { redirect?: RequestRedirect; raw?: boolean }): Promise<ApiResult<T>> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: opts?.redirect ?? "follow",
    });
    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const first = sc.split(";")[0];
      if (first.startsWith("shelfready_session=")) {
        this.cookie = first.endsWith("=") ? "" : first;
      }
    }
    const text = await res.text();
    let data: any = null;
    if (!opts?.raw) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    return { status: res.status, ok: res.ok, data, text, headers: res.headers };
  }
  async login(email: string, password: string) {
    return this.req("POST", "/api/auth/login", { email, password });
  }
}

async function main() {
  console.log("══════════════════════════════════════════════════════════════");
  console.log("  ShelfReady — Uji API End-to-End");
  console.log(`  Target: ${BASE_URL} · ${new Date().toISOString()}`);
  console.log("══════════════════════════════════════════════════════════════");

  const today = todayWIB();
  const anon = new Client("anon");
  const retailer1 = new Client("retailer1");
  const retailer2 = new Client("retailer2");
  const admin = new Client("admin");
  const manager = new Client("manager");
  const temp = new Client("temp");

  // ── Kesiapan server ────────────────────────────────────────────────────
  section("0. Kesiapan server");
  const health = await anon.req("GET", "/login", undefined, { redirect: "manual", raw: true });
  check("Halaman /login merespons 200", health.status === 200, `status ${health.status}`);

  // ── 1. Autentikasi (T-01) ──────────────────────────────────────────────
  section("1. Autentikasi (T-01)");
  const badPass = await anon.req("POST", "/api/auth/login", { email: "retailer1@demo.shelfready.id", password: "salah-sekali" });
  check("Login password salah ditolak 401", badPass.status === 401, badPass.data);
  check("Pesan galat login tidak membocorkan detail akun", typeof badPass.data?.error === "string" && badPass.data.error.toLowerCase().includes("salah"), badPass.data?.error);
  const unknownEmail = await anon.req("POST", "/api/auth/login", { email: "tidak.ada@demo.shelfready.id", password: "Retailer#2026" });
  check("Login email tidak terdaftar ditolak 401", unknownEmail.status === 401, unknownEmail.data);
  const invalidEmail = await anon.req("POST", "/api/auth/login", { email: "bukan-email", password: "x" });
  check("Validasi format email 422", invalidEmail.status === 422, invalidEmail.data);

  const loginR1 = await retailer1.login("retailer1@demo.shelfready.id", "Retailer#2026");
  check("Login retailer1 berhasil & cookie sesi diberikan", loginR1.status === 200 && retailer1.cookie.length > 20 && loginR1.data?.user?.role === "retailer", loginR1.data);
  check("Redirect retailer ke /retailer", loginR1.data?.redirectTo === "/retailer", loginR1.data?.redirectTo);
  const loginR2 = await retailer2.login("retailer2@demo.shelfready.id", "Retailer#2026");
  check("Login retailer2 berhasil", loginR2.status === 200, loginR2.data);
  const loginAdmin = await admin.login("admin@demo.shelfready.id", "Admin#2026");
  check("Login admin berhasil & redirect /admin", loginAdmin.status === 200 && loginAdmin.data?.redirectTo === "/admin", loginAdmin.data);
  const loginManager = await manager.login("manager@demo.shelfready.id", "Manager#2026");
  check("Login manajer berhasil & redirect /manager", loginManager.status === 200 && loginManager.data?.redirectTo === "/manager", loginManager.data);

  const meR1 = await retailer1.req("GET", "/api/auth/me");
  check("GET /api/auth/me mengembalikan retailer yang benar", meR1.status === 200 && meR1.data?.user?.email === "retailer1@demo.shelfready.id" && meR1.data?.user?.retailerId, meR1.data);
  const meNoAuth = await anon.req("GET", "/api/auth/me");
  check("GET /api/auth/me tanpa sesi → 401", meNoAuth.status === 401, meNoAuth.data);

  // Logout & sesi
  await temp.login("retailer2@demo.shelfready.id", "Retailer#2026");
  check("Sesi sementara aktif", temp.cookie.length > 20);
  const logout = await temp.req("POST", "/api/auth/logout");
  check("Logout berhasil menghapus cookie", logout.status === 200 && temp.cookie === "", { status: logout.status, cookie: temp.cookie });
  const meAfterLogout = await temp.req("GET", "/api/auth/me");
  check("Akses setelah logout → 401", meAfterLogout.status === 401, meAfterLogout.data);

  // ── 2. RBAC & proteksi rute (T-02) ─────────────────────────────────────
  section("2. RBAC & proteksi rute (T-02)");
  for (const path of ["/api/retailer/dashboard", "/api/retailer/recommendations", "/api/retailer/orders", "/api/notifications", "/api/admin/dashboard", "/api/manager/kpi", "/api/manager/model", "/api/manager/export"]) {
    const r = await anon.req("GET", path);
    check(`Tanpa sesi: GET ${path} → 401`, r.status === 401, `status ${r.status}`);
  }
  const anonOrder = await anon.req("POST", "/api/retailer/orders", { requestedDate: addDays(today, 2), items: [] });
  check("Tanpa sesi: POST /api/retailer/orders → 401", anonOrder.status === 401, anonOrder.status);

  const r1Admin = await retailer1.req("GET", "/api/admin/dashboard");
  check("Retailer → /api/admin/dashboard ditolak 403", r1Admin.status === 403, r1Admin.data);
  const r1OrdersAdmin = await retailer1.req("GET", "/api/admin/orders");
  check("Retailer → /api/admin/orders ditolak 403", r1OrdersAdmin.status === 403);
  const r1Kpi = await retailer1.req("GET", "/api/manager/kpi");
  check("Retailer → /api/manager/kpi ditolak 403", r1Kpi.status === 403);
  const r1Retailers = await retailer1.req("GET", "/api/admin/retailers");
  check("Retailer → /api/admin/retailers ditolak 403", r1Retailers.status === 403);

  const adminKpi = await admin.req("GET", "/api/manager/kpi");
  check("Admin → /api/manager/kpi ditolak 403", adminKpi.status === 403);
  const adminModel = await admin.req("GET", "/api/manager/model");
  check("Admin → /api/manager/model ditolak 403", adminModel.status === 403);
  const adminRetailerDash = await admin.req("GET", "/api/retailer/dashboard");
  check("Admin → /api/retailer/dashboard ditolak 403", adminRetailerDash.status === 403);
  const adminCreateOrder = await admin.req("POST", "/api/retailer/orders", { requestedDate: addDays(today, 2), items: [] });
  check("Admin → POST /api/retailer/orders ditolak 403", adminCreateOrder.status === 403);

  const mgrKpi = await manager.req("GET", "/api/manager/kpi");
  check("Manajer → GET /api/manager/kpi diizinkan 200", mgrKpi.status === 200, mgrKpi.data);
  const mgrModel = await manager.req("GET", "/api/manager/model");
  check("Manajer → GET /api/manager/model diizinkan 200", mgrModel.status === 200, mgrModel.data);
  const mgrRetailerDash = await manager.req("GET", "/api/retailer/dashboard");
  check("Manajer → /api/retailer/dashboard ditolak 403", mgrRetailerDash.status === 403);
  const mgrAdminDash = await manager.req("GET", "/api/admin/dashboard");
  check("Manajer → /api/admin/dashboard ditolak 403", mgrAdminDash.status === 403);
  const mgrCreateOrder = await manager.req("POST", "/api/retailer/orders", { requestedDate: addDays(today, 2), items: [] });
  check("Manajer → POST /api/retailer/orders ditolak 403 (read-only)", mgrCreateOrder.status === 403);
  const mgrCreateProduct = await manager.req("POST", "/api/admin/products", { sku: "MGR-001", name: "X", brand: "Y", category: "cola", packaging: "botol", unitSize: "250 ml", unitsPerCase: 24, price: 5000, accent: "#F40009" });
  check("Manajer → mutasi produk ditolak 403 (read-only)", mgrCreateProduct.status === 403);

  // Redirect halaman (middleware)
  const r1ToAdminPage = await retailer1.req("GET", "/admin", undefined, { redirect: "manual", raw: true });
  check("Retailer membuka /admin dialihkan (307/308)", [307, 308].includes(r1ToAdminPage.status) && (r1ToAdminPage.headers.get("location") ?? "").includes("/retailer"), { status: r1ToAdminPage.status, location: r1ToAdminPage.headers.get("location") });
  const anonToRetailerPage = await anon.req("GET", "/retailer", undefined, { redirect: "manual", raw: true });
  check("Tanpa sesi membuka /retailer dialihkan ke /login", [307, 308].includes(anonToRetailerPage.status) && (anonToRetailerPage.headers.get("location") ?? "").includes("/login"), { status: anonToRetailerPage.status, location: anonToRetailerPage.headers.get("location") });
  const mgrToAdminPage = await manager.req("GET", "/admin/orders", undefined, { redirect: "manual", raw: true });
  check("Manajer membuka /admin/orders dialihkan ke /manager", [307, 308].includes(mgrToAdminPage.status) && (mgrToAdminPage.headers.get("location") ?? "").endsWith("/manager"), { status: mgrToAdminPage.status, location: mgrToAdminPage.headers.get("location") });
  const r1ToLoginPage = await retailer1.req("GET", "/login", undefined, { redirect: "manual", raw: true });
  check("Pengguna login membuka /login dialihkan ke beranda peran", [307, 308].includes(r1ToLoginPage.status) && (r1ToLoginPage.headers.get("location") ?? "").includes("/retailer"), { status: r1ToLoginPage.status, location: r1ToLoginPage.headers.get("location") });
  const mgrToLoginPage = await manager.req("GET", "/login", undefined, { redirect: "manual", raw: true });
  check("Manajer aktif membuka /login dialihkan ke /manager", [307, 308].includes(mgrToLoginPage.status) && (mgrToLoginPage.headers.get("location") ?? "").endsWith("/manager"), { status: mgrToLoginPage.status, location: mgrToLoginPage.headers.get("location") });

  // ── 3. Rekomendasi AI / fallback (T-03, T-07) ──────────────────────────
  section("3. Rekomendasi AI & fallback (T-03 / T-07)");
  // Pemanasan: kompilasi rute di mode dev & muat model AI ke memori (tidak dihitung sebagai latensi).
  // Bila layanan AI sedang cold-start, tunggu hingga siap (maks 4 percobaan); bila tetap gagal, tes berjalan dalam mode fallback.
  for (let attempt = 0; attempt < 4; attempt++) {
    const warm = await retailer1.req("GET", "/api/retailer/recommendations");
    if (warm.status === 200 && warm.data?.meta?.fallback === false) break;
    await new Promise((resolve) => setTimeout(resolve, 900));
  }
  const recStart = Date.now();
  const recRes = await retailer1.req("GET", "/api/retailer/recommendations");
  const recElapsed = Date.now() - recStart;
  check("GET /api/retailer/recommendations → 200", recRes.status === 200 && Array.isArray(recRes.data?.products), recRes.data);
  const products = (recRes.data?.products ?? []) as any[];
  const meta = recRes.data?.meta ?? {};
  const aiDown = Boolean(meta.fallback);
  console.log(`  ℹ Mode rekomendasi: ${aiDown ? "FALLBACK (layanan AI tidak aktif)" : `MODEL AI (${meta.modelVersion})`} · ${products.length} produk · ${meta.latencyMs} ms`);
  const coreSkus = ["CC-ORG-390B", "CC-ORG-250K", "SPR-250K", "FAN-STR-250K", "FAN-ORG-250K", "AQU-600B"];
  check("Katalog aktif memuat seluruh SKU inti", coreSkus.every((sku) => products.some((p) => p.sku === sku)), products.map((p) => p.sku));
  check("Minimal 12 produk aktif tampil", products.length >= 12, products.length);
  check("Setiap produk memiliki rekomendasi lengkap (qty, keyakinan, alasan, prediksi)", products.length > 0 && products.every((p) => p.recommendation && typeof p.recommendation.recommendedQty === "number" && p.recommendation.reason.length > 20 && typeof p.recommendation.predictedDemand7d === "number" && typeof p.recommendation.confidence === "number"));
  check("Rekomendasi dibulatkan ke kelipatan isi kemasan", products.every((p) => p.recommendation.recommendedQty % p.unitsPerCase === 0), products.filter((p) => p.recommendation.recommendedQty % p.unitsPerCase !== 0).map((p) => p.sku));
  if (aiDown) {
    check("Fallback: meta.source = fallback & semua item berlabel 'Estimasi Sederhana'", meta.source === "fallback" && products.every((p) => p.recommendation.source === "fallback" && p.recommendation.confidenceLabel === "Estimasi Sederhana"), { meta, labels: products.map((p) => p.recommendation.confidenceLabel) });
    check("Fallback: alasan menyebut estimasi sederhana", products.every((p) => p.recommendation.reason.toLowerCase().includes("estimasi sederhana")));
  } else {
    check("Model: meta.source = model & versi model terisi", meta.source === "model" && typeof meta.modelVersion === "string" && meta.modelVersion.length > 3, meta);
    check("Model: minimal satu produk direkomendasikan untuk dipesan", products.some((p) => p.recommendation.recommendedQty > 0), products.map((p) => [p.sku, p.recommendation.recommendedQty]));
    check("Model: label keyakinan salah satu dari Tinggi/Sedang/Rendah", products.every((p) => ["Tinggi", "Sedang", "Rendah"].includes(p.recommendation.confidenceLabel)), products.map((p) => p.recommendation.confidenceLabel));
    check("Model: alasan rekomendasi menyebut angka prediksi/stok", products.every((p) => /\d/.test(p.recommendation.reason)));
  }
  check("Waktu respons rekomendasi (termasuk fallback) wajar (< 2000 ms)", recElapsed < 2000, `${recElapsed} ms`);
  if (!aiDown) {
    check("Latensi internal layanan AI < 2000 ms untuk 12 produk", Number(meta.latencyMs) < 2000, meta.latencyMs);
    // Verifikasi rumus rekomendasi terhadap respons layanan AI (toleransi pembulatan 1 krat)
    const formulaOk = products.every((p) => {
      const rec = p.recommendation;
      const need = Math.max(0, Math.ceil(rec.predictedDemand7d + 0.15 * rec.predictedDemand7d - p.stock));
      const expected = need === 0 ? 0 : Math.ceil(need / p.unitsPerCase) * p.unitsPerCase;
      return Math.abs(expected - rec.recommendedQty) <= p.unitsPerCase;
    });
    check("Rumus order = max(0, ceil(prediksi + 15% − stok)) dibulatkan ke krat terpenuhi", formulaOk, products.map((p) => ({ sku: p.sku, pred: p.recommendation.predictedDemand7d, stock: p.stock, rec: p.recommendation.recommendedQty })));
  }

  // Dashboard retailer
  const dashR1 = await retailer1.req("GET", "/api/retailer/dashboard");
  check("GET /api/retailer/dashboard → 200 dengan field lengkap", dashR1.status === 200 && dashR1.data?.retailer?.name === "Warung Segar Mekar" && Array.isArray(dashR1.data?.weeklySales) && Array.isArray(dashR1.data?.needToOrder), dashR1.data);
  check("Dashboard retailer: 7 titik penjualan mingguan", dashR1.data?.weeklySales?.length === 7, dashR1.data?.weeklySales?.length);
  check("Dashboard retailer: total stok & rekomendasi berupa angka", typeof dashR1.data?.stats?.totalStock === "number" && typeof dashR1.data?.stats?.aiRecommendedUnits === "number");
  check("Dashboard retailer: nextDelivery null atau objek lengkap", dashR1.data?.nextDelivery === null || (typeof dashR1.data?.nextDelivery?.orderNo === "string" && typeof dashR1.data?.nextDelivery?.date === "string"));

  // ── 4. Validasi pembuatan order (T-04) ─────────────────────────────────
  section("4. Validasi pembuatan order (T-04)");
  const pA = products.find((p) => p.sku === "CC-ORG-390B") ?? products[0];
  const pB = products.find((p) => p.sku !== pA.sku) ?? products[1];
  const itemA = { productId: pA.id, qtyOrdered: pA.unitsPerCase * 2, qtyRecommended: pA.recommendation.recommendedQty, aiSource: pA.recommendation.source, confidence: pA.recommendation.confidence, reason: pA.recommendation.reason };
  const itemB = { productId: pB.id, qtyOrdered: pB.unitsPerCase, qtyRecommended: pB.recommendation.recommendedQty, aiSource: pB.recommendation.source, confidence: pB.recommendation.confidence, reason: pB.recommendation.reason };
  check("Produk uji tersedia untuk skenario order", Boolean(pA?.id && pB?.id));

  const qtyZero = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [{ ...itemA, qtyOrdered: 0 }] });
  check("Jumlah 0 ditolak 422", qtyZero.status === 422, qtyZero.data);
  check("Pesan validasi jumlah > 0 jelas", typeof qtyZero.data?.error === "string" && qtyZero.data.error.toLowerCase().includes("lebih dari 0"), qtyZero.data?.error);
  const qtyNeg = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [{ ...itemA, qtyOrdered: -5 }] });
  check("Jumlah negatif ditolak 422", qtyNeg.status === 422, qtyNeg.data);
  const qtyFloat = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [{ ...itemA, qtyOrdered: 2.5 }] });
  check("Jumlah desimal ditolak 422", qtyFloat.status === 422, qtyFloat.data);
  const noItems = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [] });
  check("Daftar item kosong ditolak 422", noItems.status === 422, noItems.data);
  const dupItems = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [itemA, itemA] });
  check("Produk duplikat dalam satu order ditolak 422", dupItems.status === 422, dupItems.data);
  const pastDate = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, -1), items: [itemA] });
  check("Tanggal lampau ditolak 422", pastDate.status === 422, pastDate.data);
  const todayDate = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: today, items: [itemA] });
  check("Tanggal hari ini ditolak (lead time minimal 1 hari) 422", todayDate.status === 422, todayDate.data);
  check("Pesan validasi lead time menyebut minimal H+1", typeof todayDate.data?.error === "string" && todayDate.data.error.toLowerCase().includes("minimal"), todayDate.data?.error);
  const badProduct = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [{ ...itemA, productId: "produk-tidak-ada" }] });
  check("Produk tidak dikenal ditolak 422", badProduct.status === 422, badProduct.data);
  const badDate = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: "2026-02-31", items: [itemA] });
  check("Tanggal tidak valid (31 Feb) ditolak 422", badDate.status === 422, badDate.data);

  // ── 5. Buat draft, ubah, ajukan, isolasi retailer ──────────────────────
  section("5. Buat draft, ubah, ajukan & isolasi data retailer");
  const draftRes = await retailer1.req("POST", "/api/retailer/orders", { action: "draft", requestedDate: addDays(today, 2), items: [itemA] });
  check("POST draft → 201 status Draft", draftRes.status === 201 && draftRes.data?.order?.status === "Draft" && draftRes.data?.order?.submittedAt === null, draftRes.data);
  const draftId = draftRes.data?.order?.id;
  const draftNo = draftRes.data?.order?.orderNo ?? "";
  check("Nomor pesanan berformat SR-YYYY-NNNN", /^SR-\d{4}-\d{4}$/.test(draftNo), draftNo);
  check("Harga satuan diambil dari database (bukan dari client)", draftRes.data?.order?.items?.[0]?.unitPrice === pA.price, { server: draftRes.data?.order?.items?.[0]?.unitPrice, catalog: pA.price });
  check("Total draft = jumlah × harga satuan", draftRes.data?.order?.total === itemA.qtyOrdered * pA.price, draftRes.data?.order?.total);

  const editDraft = await retailer1.req("PATCH", `/api/retailer/orders/${draftId}`, { action: "edit", requestedDate: addDays(today, 3), items: [{ ...itemA, qtyOrdered: pA.unitsPerCase * 3 }, itemB] });
  check("Ubah draft (qty & tanggal) → 200, total diperbarui", editDraft.status === 200 && editDraft.data?.order?.status === "Draft" && editDraft.data?.order?.items?.length === 2 && editDraft.data?.order?.total === pA.unitsPerCase * 3 * pA.price + itemB.qtyOrdered * pB.price && editDraft.data?.order?.requestedDate === addDays(today, 3), editDraft.data);
  check("qtyRecommended tersimpan di order_items", editDraft.data?.order?.items?.some((it: any) => typeof it.qtyRecommended === "number"), editDraft.data?.order?.items);

  // Isolasi retailer (T-09)
  const r2ReadR1 = await retailer2.req("GET", `/api/retailer/orders/${draftId}`);
  check("Retailer2 tidak dapat membaca order retailer1 (404)", r2ReadR1.status === 404, r2ReadR1.data);
  const r2PatchR1 = await retailer2.req("PATCH", `/api/retailer/orders/${draftId}`, { action: "cancel" });
  check("Retailer2 tidak dapat mengubah order retailer1 (404)", r2PatchR1.status === 404, r2PatchR1.data);
  const r2List = await retailer2.req("GET", "/api/retailer/orders?limit=200");
  check("Daftar order retailer2 tidak memuat order retailer1", r2List.status === 200 && !(r2List.data?.orders ?? []).some((o: any) => o.id === draftId || o.retailerId === meR1.data?.user?.retailerId), r2List.status);
  const r2SearchR1 = await retailer2.req("GET", `/api/retailer/orders?q=${encodeURIComponent(draftNo)}`);
  check("Pencarian order retailer2 dengan nomor order retailer1 tidak membocorkan data", r2SearchR1.status === 200 && (r2SearchR1.data?.orders ?? []).length === 0, r2SearchR1.data);

  const submitDraft = await retailer1.req("PATCH", `/api/retailer/orders/${draftId}`, { action: "submit" });
  check("Ajukan draft via PATCH → 200 status Diajukan", submitDraft.status === 200 && submitDraft.data?.order?.status === "Diajukan" && submitDraft.data?.order?.submittedAt, submitDraft.data);
  const submitAgain = await retailer1.req("PATCH", `/api/retailer/orders/${draftId}`, { action: "submit" });
  check("Mengajukan ulang order yang sudah Diajukan ditolak 409", submitAgain.status === 409, submitAgain.data);
  const earlyReceive = await retailer1.req("PATCH", `/api/retailer/orders/${draftId}`, { action: "receive" });
  check("Konfirmasi terima saat Diajukan ditolak 409", earlyReceive.status === 409, earlyReceive.data);

  // ── 6. Alur admin lengkap (T-05, T-06) ─────────────────────────────────
  section("6. Alur persetujuan, pengiriman & penerimaan (T-05 / T-06)");
  const orderAId = draftId;
  check("Admin melihat order baru di antrean (status Antrean)", await admin.req("GET", "/api/admin/orders?status=Antrean&limit=500").then((r) => r.status === 200 && (r.data?.orders ?? []).some((o: any) => o.id === orderAId)));

  const shipTooEarly = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "ship" });
  check("Admin mengirim order yang belum disetujui ditolak 409", shipTooEarly.status === 409, shipTooEarly.data);
  const rescheduleNoDate = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "reschedule" });
  check("Jadwal ulang tanpa tanggal ditolak 422", rescheduleNoDate.status === 422, rescheduleNoDate.data);
  const rejectNoReason = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "reject" });
  check("Tolak tanpa alasan ditolak 422", rejectNoReason.status === 422, rejectNoReason.data);

  // Notifikasi sebelum approve
  const notifRetBefore = await retailer1.req("GET", "/api/notifications?limit=100");
  const notifAdminBefore = await admin.req("GET", "/api/notifications?limit=100");
  check("Notifikasi 'Pesanan diajukan' dibuat untuk retailer", notifRetBefore.status === 200 && (notifRetBefore.data?.notifications ?? []).some((n: any) => n.orderId === orderAId && n.type === "order_submitted"), notifRetBefore.status);
  check("Notifikasi 'pesanan baru menunggu persetujuan' dibuat untuk admin", notifAdminBefore.status === 200 && (notifAdminBefore.data?.notifications ?? []).some((n: any) => n.orderId === orderAId && n.type === "order_needs_review"), notifAdminBefore.status);

  const approve = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "approve", note: "Disetujui oleh tes E2E." });
  check("Admin menyetujui order → 200 status Disetujui", approve.status === 200 && approve.data?.order?.status === "Disetujui" && approve.data?.order?.approvedAt && approve.data?.order?.approvedDate === addDays(today, 3), approve.data);
  check("Persetujuan mengirim notifikasi ke retailer", approve.data?.notificationSent === true, approve.data);
  const notifAfterApprove = await retailer1.req("GET", "/api/notifications?limit=100");
  check("Notifikasi 'Pesanan disetujui' muncul untuk retailer", (notifAfterApprove.data?.notifications ?? []).some((n: any) => n.orderId === orderAId && n.type === "order_approved" && !n.isRead), notifAfterApprove.data?.notifications?.slice(0, 3));
  const approveTwice = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "approve" });
  check("Menyetujui ulang order Disetujui ditolak 409", approveTwice.status === 409, approveTwice.data);

  const editApproved = await retailer1.req("PATCH", `/api/retailer/orders/${orderAId}`, { action: "edit", requestedDate: addDays(today, 4) });
  check("Retailer tidak dapat mengubah order setelah Disetujui (409)", editApproved.status === 409, editApproved.data);
  const cancelApproved = await retailer1.req("PATCH", `/api/retailer/orders/${orderAId}`, { action: "cancel" });
  check("Retailer tidak dapat membatalkan order setelah Disetujui (409)", cancelApproved.status === 409, cancelApproved.data);
  const jumpToReceived = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "receive" });
  check("Loncat status Disetujui → Diterima ditolak backend (422/409)", [409, 422].includes(jumpToReceived.status), jumpToReceived.status);

  const ship = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "ship", note: "Armada pagi, tes E2E." });
  check("Admin menandai Dikirim + catatan → 200", ship.status === 200 && ship.data?.order?.status === "Dikirim" && ship.data?.order?.shippedAt && (ship.data?.order?.adminNote ?? "").includes("Armada pagi"), ship.data);
  check("Pengiriman mengirim notifikasi ke retailer", ship.data?.notificationSent === true);
  const shipTwice = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "ship" });
  check("Mengirim ulang order Dikirim ditolak 409", shipTwice.status === 409, shipTwice.data);
  const adminReceive = await admin.req("PATCH", `/api/admin/orders/${orderAId}`, { action: "receive" });
  check("Admin tidak dapat mengonfirmasi Diterima (hanya retailer)", [409, 422].includes(adminReceive.status), adminReceive.status);

  const receive = await retailer1.req("PATCH", `/api/retailer/orders/${orderAId}`, { action: "receive" });
  check("Retailer konfirmasi Diterima → 200 status Diterima", receive.status === 200 && receive.data?.order?.status === "Diterima" && receive.data?.order?.receivedAt && receive.data?.order?.deliveredDate === today, receive.data);
  const receiveTwice = await retailer1.req("PATCH", `/api/retailer/orders/${orderAId}`, { action: "receive" });
  check("Konfirmasi terima dua kali ditolak 409", receiveTwice.status === 409, receiveTwice.data);
  const notifAfterReceive = await retailer1.req("GET", "/api/notifications?limit=100");
  check("Notifikasi 'Pesanan dalam pengiriman' & 'Pesanan diterima' tercatat", (notifAfterReceive.data?.notifications ?? []).some((n: any) => n.orderId === orderAId && n.type === "order_shipped") && (notifAfterReceive.data?.notifications ?? []).some((n: any) => n.orderId === orderAId && n.type === "order_received"));

  // Order B: jadwal ulang → setujui
  const orderB = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [itemB] });
  const orderBId = orderB.data?.order?.id;
  check("Order B dibuat dengan status Diajukan", orderB.status === 201 && orderB.data?.order?.status === "Diajukan");
  const newDate = addDays(today, 5);
  const reschedule = await admin.req("PATCH", `/api/admin/orders/${orderBId}`, { action: "reschedule", rescheduleDate: newDate, note: "Kapasitas armada penuh, tes E2E." });
  check("Admin menjadwalkan ulang → 200 status Dijadwal Ulang + tanggal baru", reschedule.status === 200 && reschedule.data?.order?.status === "Dijadwal Ulang" && reschedule.data?.order?.approvedDate === newDate && reschedule.data?.order?.rescheduleCount === 1, reschedule.data);
  check("Notifikasi perubahan jadwal terkirim", reschedule.data?.notificationSent === true && (await retailer1.req("GET", "/api/notifications?limit=100")).data?.notifications?.some((n: any) => n.orderId === orderBId && n.type === "order_rescheduled"));
  const reschedulePast = await admin.req("PATCH", `/api/admin/orders/${orderBId}`, { action: "reschedule", rescheduleDate: addDays(today, -1) });
  check("Jadwal ulang ke tanggal lampau ditolak", [409, 422].includes(reschedulePast.status), reschedulePast.status);
  const approveB = await admin.req("PATCH", `/api/admin/orders/${orderBId}`, { action: "approve" });
  check("Admin menyetujui order Dijadwal Ulang → Disetujui dengan tanggal hasil jadwal ulang", approveB.status === 200 && approveB.data?.order?.status === "Disetujui" && approveB.data?.order?.approvedDate === newDate, approveB.data);

  // Order C: tolak
  const orderC = await retailer1.req("POST", "/api/retailer/orders", { action: "submit", requestedDate: addDays(today, 2), items: [itemA] });
  const orderCId = orderC.data?.order?.id;
  const reject = await admin.req("PATCH", `/api/admin/orders/${orderCId}`, { action: "reject", rejectReason: "Stok distributor belum tersedia (tes E2E)." });
  check("Admin menolak order dengan alasan → 200 status Ditolak", reject.status === 200 && reject.data?.order?.status === "Ditolak" && (reject.data?.order?.rejectReason ?? "").includes("Stok distributor"), reject.data);
  check("Notifikasi penolakan terkirim", reject.data?.notificationSent === true && (await retailer1.req("GET", "/api/notifications?limit=100")).data?.notifications?.some((n: any) => n.orderId === orderCId && n.type === "order_rejected"));
  const editRejected = await retailer1.req("PATCH", `/api/retailer/orders/${orderCId}`, { action: "edit", requestedDate: addDays(today, 4) });
  check("Order Ditolak tidak dapat diubah retailer (409)", editRejected.status === 409, editRejected.data);

  // Order D: draft → batal
  const orderD = await retailer1.req("POST", "/api/retailer/orders", { action: "draft", requestedDate: addDays(today, 2), items: [itemB] });
  const orderDId = orderD.data?.order?.id;
  const cancelD = await retailer1.req("PATCH", `/api/retailer/orders/${orderDId}`, { action: "cancel" });
  check("Retailer membatalkan draft → 200 status Dibatalkan", cancelD.status === 200 && cancelD.data?.order?.status === "Dibatalkan", cancelD.data);
  const submitCancelled = await retailer1.req("PATCH", `/api/retailer/orders/${orderDId}`, { action: "submit" });
  check("Order Dibatalkan tidak dapat diajukan kembali (409)", submitCancelled.status === 409, submitCancelled.data);

  // ── 7. Pencatatan stok & penjualan (FR-08) ─────────────────────────────
  section("7. Stok & penjualan harian (input AI)");
  const salesGet = await retailer1.req("GET", "/api/retailer/sales?days=30");
  check("GET /api/retailer/sales → 200 berisi produk & log", salesGet.status === 200 && Array.isArray(salesGet.data?.products) && Array.isArray(salesGet.data?.logs) && salesGet.data.logs.length > 0, salesGet.status);
  const salesProduct = salesGet.data?.products?.[0];
  const logFuture = await retailer1.req("POST", "/api/retailer/sales", { productId: salesProduct.id, date: addDays(today, 1), qtySold: 5, stockEnd: 10 });
  check("Catat penjualan tanggal masa depan ditolak 422", logFuture.status === 422, logFuture.data);
  const logNegative = await retailer1.req("POST", "/api/retailer/sales", { productId: salesProduct.id, date: today, qtySold: -1, stockEnd: 10 });
  check("Penjualan negatif ditolak 422", logNegative.status === 422, logNegative.data);
  const logOld = await retailer1.req("POST", "/api/retailer/sales", { productId: salesProduct.id, date: addDays(today, -40), qtySold: 5, stockEnd: 10 });
  check("Pencatatan > 30 hari ke belakang ditolak 422", logOld.status === 422, logOld.data);
  const logOk1 = await retailer1.req("POST", "/api/retailer/sales", { productId: salesProduct.id, date: today, qtySold: 7, stockEnd: 21, promoFlag: true });
  check("Catat stok & penjualan hari ini → 201", logOk1.status === 201 && logOk1.data?.log?.qtySold === 7 && logOk1.data?.log?.stockEnd === 21, logOk1.data);
  const logOk2 = await retailer1.req("POST", "/api/retailer/sales", { productId: salesProduct.id, date: today, qtySold: 9, stockEnd: 19, promoFlag: false });
  check("Mencatat ulang produk & tanggal sama memperbarui data (upsert)", logOk2.status === 201 && logOk2.data?.log?.qtySold === 9 && logOk2.data?.log?.stockEnd === 19, logOk2.data);
  const salesAfter = await retailer1.req("GET", "/api/retailer/sales?days=30");
  const todayLogs = (salesAfter.data?.logs ?? []).filter((l: any) => l.productId === salesProduct.id && l.date === today);
  check("Hanya ada satu log per produk per tanggal setelah upsert", todayLogs.length === 1 && todayLogs[0].qtySold === 9 && todayLogs[0].stockEnd === 19, todayLogs);
  const r2Sales = await retailer2.req("GET", "/api/retailer/sales?days=30");
  check("Log retailer1 tidak terlihat di data retailer2 (isolasi)", r2Sales.status === 200 && !(r2Sales.data?.logs ?? []).some((l: any) => l.id === logOk1.data?.log?.id));

  // ── 8. Notifikasi (FR-07, US-11) ───────────────────────────────────────
  section("8. Notifikasi: unread counter, mark read, mark all read");
  const notifList = await retailer1.req("GET", "/api/notifications?limit=100");
  check("GET /api/notifications → daftar + unreadCount", notifList.status === 200 && Array.isArray(notifList.data?.notifications) && typeof notifList.data?.unreadCount === "number" && notifList.data.unreadCount > 0, { count: notifList.data?.unreadCount });
  const unreadItem = (notifList.data?.notifications ?? []).find((n: any) => !n.isRead);
  check("Ada notifikasi belum dibaca untuk diuji", Boolean(unreadItem));
  const beforeUnread = notifList.data.unreadCount;
  const countOnly = await retailer1.req("GET", "/api/notifications?unreadCountOnly=1");
  check("Endpoint unreadCountOnly mengembalikan angka yang sama", countOnly.status === 200 && countOnly.data?.unreadCount === beforeUnread, countOnly.data);
  if (unreadItem) {
    const markOne = await retailer1.req("PATCH", "/api/notifications", { action: "read", id: unreadItem.id });
    check("Tandai satu notifikasi dibaca → unread berkurang 1", markOne.status === 200 && markOne.data?.unreadCount === beforeUnread - 1, markOne.data);
    const crossUser = await retailer2.req("PATCH", "/api/notifications", { action: "read", id: unreadItem.id });
    check("Retailer2 tidak dapat menandai notifikasi milik retailer1 (404)", crossUser.status === 404, { status: crossUser.status, data: crossUser.data });
  }
  const markAll = await retailer1.req("PATCH", "/api/notifications", { action: "read-all" });
  check("Tandai semua dibaca → unreadCount 0", markAll.status === 200 && markAll.data?.unreadCount === 0, markAll.data);
  const afterAll = await retailer1.req("GET", "/api/notifications?unreadCountOnly=1");
  check("Unread counter retailer1 menjadi 0", afterAll.data?.unreadCount === 0, afterAll.data);
  const adminNotif = await admin.req("GET", "/api/notifications?limit=5");
  check("Admin memiliki notifikasi (antrean pesanan baru)", adminNotif.status === 200 && adminNotif.data?.notifications?.length > 0);

  // ── 9. CRUD Produk (admin) ─────────────────────────────────────────────
  section("9. CRUD Produk (admin)");
  const uniqueSku = `E2E-${Date.now().toString(36).toUpperCase()}`.slice(0, 20);
  const newProductPayload = { sku: uniqueSku, name: "Produk Uji E2E", brand: "ShelfReady Lab", category: "cola", packaging: "kaleng", unitSize: "250 ml", unitsPerCase: 24, price: 7000, accent: "#F40009", description: "Produk sementara untuk pengujian." };
  const createProduct = await admin.req("POST", "/api/admin/products", newProductPayload);
  check("Admin menambah produk → 201", createProduct.status === 201 && createProduct.data?.product?.sku === uniqueSku && createProduct.data?.product?.isActive === true, createProduct.data);
  const productId = createProduct.data?.product?.id;
  const dupSku = await admin.req("POST", "/api/admin/products", newProductPayload);
  check("SKU duplikat ditolak 409", dupSku.status === 409, dupSku.data);
  const badPrice = await admin.req("POST", "/api/admin/products", { ...newProductPayload, sku: `${uniqueSku}-X`.slice(0, 20), price: 100 });
  check("Harga tidak wajar (< Rp500) ditolak 422", badPrice.status === 422, badPrice.data);
  const badCategory = await admin.req("POST", "/api/admin/products", { ...newProductPayload, sku: `${uniqueSku}-Y`.slice(0, 20), category: "teh" });
  check("Kategori tidak dikenal ditolak 422", badCategory.status === 422, badCategory.data);
  const patchProduct = await admin.req("PATCH", `/api/admin/products/${productId}`, { price: 7500, description: "Diperbarui oleh E2E." });
  check("Admin mengubah produk → 200 harga & deskripsi berubah", patchProduct.status === 200 && patchProduct.data?.product?.price === 7500 && patchProduct.data?.product?.description === "Diperbarui oleh E2E.", patchProduct.data);
  const dupPatchSku = await admin.req("PATCH", `/api/admin/products/${productId}`, { sku: "CC-ORG-390B" });
  check("Ubah SKU menjadi milik produk lain ditolak 409", dupPatchSku.status === 409, dupPatchSku.data);
  const adminProducts = await admin.req("GET", "/api/admin/products");
  check("Produk baru tampil di daftar admin", adminProducts.status === 200 && (adminProducts.data?.products ?? []).some((p: any) => p.id === productId && p.price === 7500));
  const recBeforeDeactivate = await retailer1.req("GET", "/api/retailer/recommendations");
  check("Produk baru aktif tampil di katalog retailer", (recBeforeDeactivate.data?.products ?? []).some((p: any) => p.id === productId), "tidak ditemukan");
  const newProductRec = (recBeforeDeactivate.data?.products ?? []).find((p: any) => p.id === productId)?.recommendation;
  check(
    "Produk baru tanpa histori: rekomendasi 0 dengan penjelasan 'belum ada histori penjualan'",
    Boolean(newProductRec) && newProductRec.recommendedQty === 0 && /belum ada histori penjualan/i.test(newProductRec.reason),
    newProductRec
  );
  const deactivateProduct = await admin.req("DELETE", `/api/admin/products/${productId}`);
  check("Admin menonaktifkan produk → 200 isActive false", deactivateProduct.status === 200 && deactivateProduct.data?.product?.isActive === false, deactivateProduct.data);
  const recAfterDeactivate = await retailer1.req("GET", "/api/retailer/recommendations");
  check("Produk nonaktif hilang dari katalog retailer", !(recAfterDeactivate.data?.products ?? []).some((p: any) => p.id === productId));
  const reactivateProduct = await admin.req("PATCH", `/api/admin/products/${productId}`, { isActive: false });
  check("PATCH isActive=false tetap berfungsi (nonaktif)", reactivateProduct.status === 200 && reactivateProduct.data?.product?.isActive === false);

  // ── 10. CRUD Retailer (admin) ──────────────────────────────────────────
  section("10. CRUD Retailer (admin)");
  const suffix = Date.now().toString(36);
  const accountEmail = `e2e.${suffix}@demo.shelfready.id`;
  const createRetailer = await admin.req("POST", "/api/admin/retailers", { name: "Toko Uji E2E", type: "minimarket", city: "Kota Denpasar", area: "Denpasar", addressLabel: "Blok Uji No. 1, Denpasar", accountName: "Pengelola Uji", accountEmail, accountPassword: "E2eTest#2026" });
  check("Admin menambah retailer + akun → 201", createRetailer.status === 201 && createRetailer.data?.retailer?.name === "Toko Uji E2E" && /^RTL-\d{3}$/.test(createRetailer.data?.retailer?.code ?? ""), createRetailer.data);
  const testRetailerId = createRetailer.data?.retailer?.id;
  const newRetailerClient = new Client("retailer-baru");
  const loginNew = await newRetailerClient.login(accountEmail, "E2eTest#2026");
  check("Akun retailer baru dapat login", loginNew.status === 200 && loginNew.data?.user?.role === "retailer", loginNew.data);
  const newDash = await newRetailerClient.req("GET", "/api/retailer/dashboard");
  check("Retailer baru melihat dashboard kosong sendiri (bukan data toko lain)", newDash.status === 200 && newDash.data?.retailer?.name === "Toko Uji E2E" && newDash.data?.stats?.totalStock === 0 && newDash.data?.stats?.activeOrders === 0, { stats: newDash.data?.stats });
  check("Retailer baru tanpa histori: tidak ada produk yang ditandai kritis/perlu dipesan", (newDash.data?.stats?.riskCount ?? -1) === 0 && (newDash.data?.needToOrder ?? []).length === 0, { riskCount: newDash.data?.stats?.riskCount, needToOrder: newDash.data?.needToOrder?.length });
  const dupAccount = await admin.req("POST", "/api/admin/retailers", { name: "Toko Duplikat", type: "warung", city: "Kota Denpasar", area: "Denpasar", addressLabel: "Blok Uji No. 2", accountName: "Nama Uji", accountEmail, accountPassword: "E2eTest#2026" });
  check("Email akun duplikat ditolak 409", dupAccount.status === 409, dupAccount.data);
  const badRetailer = await admin.req("POST", "/api/admin/retailers", { name: "AB", type: "warung", city: "D", area: "Denpasar", addressLabel: "X" });
  check("Validasi data retailer tidak lengkap ditolak 422", badRetailer.status === 422, badRetailer.data);
  const patchRetailer = await admin.req("PATCH", `/api/admin/retailers/${testRetailerId}`, { name: "Toko Uji E2E Diperbarui", area: "Badung" });
  check("Admin mengubah data retailer → 200", patchRetailer.status === 200 && patchRetailer.data?.retailer?.name === "Toko Uji E2E Diperbarui" && patchRetailer.data?.retailer?.area === "Badung", patchRetailer.data);
  const deactivateRetailer = await admin.req("DELETE", `/api/admin/retailers/${testRetailerId}`);
  check("Admin menonaktifkan retailer → 200 isActive false", deactivateRetailer.status === 200 && deactivateRetailer.data?.retailer?.isActive === false, deactivateRetailer.data);
  const loginDeactivated = await new Client("deactivated").login(accountEmail, "E2eTest#2026");
  check("Akun retailer nonaktif tidak dapat login (403)", loginDeactivated.status === 403 || loginDeactivated.status === 401, loginDeactivated.data);
  const oldSessionAfterDeactivate = await newRetailerClient.req("GET", "/api/retailer/dashboard");
  check("Sesi lama retailer nonaktif langsung tidak berlaku (401)", oldSessionAfterDeactivate.status === 401, oldSessionAfterDeactivate.status);
  const pageAfterDeactivate = await newRetailerClient.req("GET", "/retailer", undefined, { redirect: "manual", raw: true });
  check("Halaman /retailer dengan sesi nonaktif dialihkan ke /login", [307, 308].includes(pageAfterDeactivate.status) && (pageAfterDeactivate.headers.get("location") ?? "").includes("/login"), { status: pageAfterDeactivate.status, location: pageAfterDeactivate.headers.get("location") });
  const loginAfterDeactivate = await newRetailerClient.req("GET", "/login", undefined, { redirect: "manual", raw: true });
  check("Halaman /login dengan sesi nonaktif menampilkan form (200, tidak redirect loop)", loginAfterDeactivate.status === 200, { status: loginAfterDeactivate.status, location: loginAfterDeactivate.headers.get("location") });
  const reactivateRetailer = await admin.req("PATCH", `/api/admin/retailers/${testRetailerId}`, { isActive: true });
  check("Admin mengaktifkan kembali retailer → 200", reactivateRetailer.status === 200 && reactivateRetailer.data?.retailer?.isActive === true, reactivateRetailer.data);
  const loginReactivated = await new Client("reactivated").login(accountEmail, "E2eTest#2026");
  check("Akun retailer aktif kembali dapat login", loginReactivated.status === 200, loginReactivated.data);
  await admin.req("DELETE", `/api/admin/retailers/${testRetailerId}`); // bersihkan: nonaktifkan lagi
  const adminRetailers = await admin.req("GET", "/api/admin/retailers");
  check("Admin melihat daftar retailer lengkap (≥ 40)", adminRetailers.status === 200 && (adminRetailers.data?.retailers ?? []).length >= 40);

  // ── 11. Dashboard admin ────────────────────────────────────────────────
  section("11. Dashboard admin");
  const adminDash = await admin.req("GET", "/api/admin/dashboard");
  check("GET /api/admin/dashboard → 200 dengan statistik lengkap", adminDash.status === 200 && typeof adminDash.data?.stats?.totalOrders === "number" && typeof adminDash.data?.stats?.pending === "number" && typeof adminDash.data?.stats?.activeRetailers === "number");
  check("Grafik volume pesanan berisi 8 minggu", Array.isArray(adminDash.data?.weeklyVolume) && adminDash.data.weeklyVolume.length === 8, adminDash.data?.weeklyVolume?.length);
  check("Antrean pratinjau berisi order Diajukan/Dijadwal Ulang", Array.isArray(adminDash.data?.queuePreview) && adminDash.data.queuePreview.every((o: any) => ["Diajukan", "Dijadwal Ulang"].includes(o.status)));
  check("Total pesanan = jumlah seluruh status", adminDash.data?.stats?.totalOrders === (adminDash.data?.statusDistribution ?? []).reduce((s: number, x: any) => s + x.count, 0), adminDash.data?.stats);
  const adminOrders = await admin.req("GET", "/api/admin/orders?limit=500");
  check("GET /api/admin/orders memuat semua order (≤ 500)", adminOrders.status === 200 && adminOrders.data?.orders?.length >= 420, adminOrders.data?.total);
  const filterOrders = await admin.req("GET", "/api/admin/orders?type=restoran&area=Badung&limit=500");
  check("Filter order admin (tipe + wilayah) bekerja", filterOrders.status === 200 && (filterOrders.data?.orders ?? []).every((o: any) => o.retailerType === "restoran" && o.retailerArea === "Badung"));

  // ── 12. KPI Manajer & ekspor CSV (T-08, US-12) ─────────────────────────
  section("12. KPI Manajer, filter & ekspor CSV (T-08)");
  const kpi = await manager.req("GET", "/api/manager/kpi?period=90d&type=all&area=all");
  check("GET /api/manager/kpi → 200 dengan struktur KPI lengkap", kpi.status === 200 && kpi.data?.kpis?.volume && kpi.data?.kpis?.stockout && kpi.data?.kpis?.overstock && kpi.data?.kpis?.schedule && kpi.data?.kpis?.processing && kpi.data?.kpis?.adoption && kpi.data?.kpis?.modelAccuracy, kpi.data);
  const kpiData = kpi.data;
  check("KPI stockout & overstock berupa rasio 0–1", typeof kpiData.kpis.stockout.actual === "number" && kpiData.kpis.stockout.actual >= 0 && kpiData.kpis.stockout.actual <= 1 && typeof kpiData.kpis.overstock.actual === "number" && kpiData.kpis.overstock.actual >= 0 && kpiData.kpis.overstock.actual <= 1, { stockout: kpiData.kpis.stockout, overstock: kpiData.kpis.overstock });
  check("KPI ketepatan jadwal & waktu proses berupa angka wajar", (kpiData.kpis.schedule.actual === null || (kpiData.kpis.schedule.actual >= 0 && kpiData.kpis.schedule.actual <= 1)) && (kpiData.kpis.processing.actualMinutes === null || kpiData.kpis.processing.actualMinutes > 0), { schedule: kpiData.kpis.schedule, processing: kpiData.kpis.processing });
  check("KPI adopsi AI dihitung dari item ber-rekomendasi", kpiData.kpis.adoption.itemsWithRecommendation > 0 && kpiData.kpis.adoption.followed + kpiData.kpis.adoption.adjusted === kpiData.kpis.adoption.itemsWithRecommendation, kpiData.kpis.adoption);
  check("Volume pesanan 90 hari > 0", kpiData.kpis.volume.units > 0 && kpiData.kpis.volume.orders > 0);
  check("Seri grafik tersedia: tren pesanan, tren stok, penjualan produk, distribusi status", Array.isArray(kpiData.orderTrend) && kpiData.orderTrend.length > 0 && kpiData.stockTrend.length > 0 && kpiData.salesByProduct.length > 0 && kpiData.statusDistribution.length > 0, { ot: kpiData.orderTrend?.length, st: kpiData.stockTrend?.length, sp: kpiData.salesByProduct?.length });
  check("Filter periode 90d → tanggal mulai = hari ini − 89", kpiData.filters.startDate === addDays(today, -89) && kpiData.filters.endDate === today, kpiData.filters);
  check("Distribusi wilayah/tipe/kategori/top retailer terisi", kpiData.distribution.byArea.length > 0 && kpiData.distribution.byType.length > 0 && kpiData.distribution.byCategory.length > 0 && kpiData.distribution.topRetailers.length > 0);
  const kpiFiltered = await manager.req("GET", "/api/manager/kpi?period=90d&type=warung&area=Denpasar");
  check("Filter tipe=warung & wilayah=Denpasar diterapkan", kpiFiltered.status === 200 && kpiFiltered.data?.distribution?.byType?.every((t: any) => t.type === "warung") && kpiFiltered.data?.distribution?.byArea?.every((a: any) => a.area === "Denpasar"), kpiFiltered.data?.distribution);
  check("Volume terfilter ≤ volume tanpa filter (periode sama)", kpiFiltered.data.kpis.volume.units <= kpiData.kpis.volume.units, { filtered: kpiFiltered.data.kpis.volume.units, all: kpiData.kpis.volume.units });
  const kpi30 = await manager.req("GET", "/api/manager/kpi?period=30d&type=all&area=all");
  check("Filter periode 30d → tanggal mulai = hari ini − 29 & bucket mingguan", kpi30.status === 200 && kpi30.data?.filters?.startDate === addDays(today, -29) && kpi30.data?.filters?.granularity === "week", kpi30.data?.filters);
  const kpiAll = await manager.req("GET", "/api/manager/kpi?period=all&type=minimarket&area=Gianyar");
  check("Kombinasi filter lain (all, minimarket, Gianyar) → 200", kpiAll.status === 200 && kpiAll.data?.filters?.granularity === "month");

  // Konsistensi KPI stok dengan hitungan manual SQL-like: stockoutDays / totalDays = actual
  const s = kpiData.kpis.stockout;
  check("KPI stockout = stockoutDays / totalDays (konsisten)", s.actual === null || Math.abs(s.actual - s.stockoutDays / s.totalDays) < 1e-9, s);
  const o = kpiData.kpis.overstock;
  check("KPI overstock = overstockDays / totalDays (konsisten)", o.actual === null || Math.abs(o.actual - o.overstockDays / o.totalDays) < 1e-9, o);
  const sc = kpiData.kpis.schedule;
  check("KPI ketepatan jadwal = onTime / total (konsisten)", sc.actual === null || Math.abs(sc.actual - sc.onTime / sc.total) < 1e-9, sc);

  section("13. Evaluasi Model AI");
  const model = await manager.req("GET", "/api/manager/model");
  check("GET /api/manager/model → 200 available", model.status === 200 && model.data?.available === true && model.data?.metric, model.data);
  const met = model.data.metric;
  check("Metrik model lengkap: MAE, MAPE, WAPE, baseline, versi, tanggal latih", [met.mae, met.mape, met.wape, met.baselineMae, met.baselineMape, met.baselineWape, met.improvementPct].every((v: any) => typeof v === "number") && Boolean(met.modelVersion) && Boolean(met.trainedAt), met);
  const expectedImprovement = ((met.baselineMape - met.mape) / met.baselineMape) * 100;
  check("improvementPct konsisten dengan (baseline − model) / baseline", Math.abs(expectedImprovement - met.improvementPct) < 0.05, { expected: expectedImprovement, actual: met.improvementPct });
  check("targetAchieved jujur: true hanya bila peningkatan ≥ 20%", met.targetAchieved === (met.improvementPct >= 20), { improvementPct: met.improvementPct, targetAchieved: met.targetAchieved });
  check("Dataset split berbasis waktu (train 80% awal, test 20% akhir)", model.data?.dataset && model.data.dataset.train_end < model.data.dataset.test_start && model.data.dataset.test_end === "2026-12-14", model.data?.dataset);
  check("Metrik per tipe retailer tersedia (warung, minimarket, restoran)", (model.data?.byRetailerType ?? []).length === 3, model.data?.byRetailerType);
  check("Kurva prediksi vs aktual, feature importance, contoh benar & salah tersedia", (model.data?.seriesCurve ?? []).length > 20 && (model.data?.featureImportance ?? []).length > 5 && (model.data?.examples?.correct ?? []).length >= 5 && (model.data?.examples?.wrong ?? []).length >= 5, { curve: model.data?.seriesCurve?.length, fi: model.data?.featureImportance?.length });
  check("Backtest predictions tersimpan di database", model.data?.dbStats?.backtestPredictions > 1000, model.data?.dbStats);

  section("14. Ekspor CSV");
  const csvOrders = await manager.req("GET", "/api/manager/export?dataset=orders&period=90d&type=all&area=all", undefined, { raw: true });
  check("Ekspor pesanan CSV → 200 text/csv + attachment", csvOrders.status === 200 && (csvOrders.headers.get("content-type") ?? "").includes("text/csv") && (csvOrders.headers.get("content-disposition") ?? "").includes("attachment"), { status: csvOrders.status, ct: csvOrders.headers.get("content-type") });
  check("CSV pesanan berisi header & baris data", csvOrders.text.includes("No Pesanan") && csvOrders.text.includes("Total Nilai (IDR)") && csvOrders.text.split("\r\n").length > 5, csvOrders.text.slice(0, 200));
  const csvBytesRes = await fetch(`${BASE_URL}/api/manager/export?dataset=orders&period=90d&type=all&area=all`, { headers: { Cookie: manager.cookie } });
  const csvBytes = new Uint8Array(await csvBytesRes.arrayBuffer());
  check("CSV memakai BOM UTF-8", csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf, [csvBytes[0], csvBytes[1], csvBytes[2]]);
  const csvKpi = await manager.req("GET", "/api/manager/export?dataset=kpi&period=90d&type=all&area=all", undefined, { raw: true });
  check("Ekspor KPI CSV → 200 dan memuat bagian KPI + Evaluasi Model", csvKpi.status === 200 && csvKpi.text.includes("Ringkasan KPI") && csvKpi.text.includes("Evaluasi Model AI") && csvKpi.text.includes("Tingkat stockout") && csvKpi.text.includes("Baseline MAPE"), csvKpi.status);
  const csvForbidden = await retailer1.req("GET", "/api/manager/export?dataset=orders");
  check("Retailer tidak dapat mengekspor laporan manajer (403)", csvForbidden.status === 403, csvForbidden.status);

  // ── Ringkasan ──────────────────────────────────────────────────────────
  console.log("\n══════════════════════════════════════════════════════════════");
  console.log(`  HASIL: ${passed} lulus, ${failures.length} gagal`);
  if (aiDown) console.log("  Mode: layanan AI tidak aktif (fallback baseline diuji)");
  else console.log("  Mode: layanan AI aktif (model diuji)");
  if (failures.length > 0) {
    console.log("  Gagal:");
    for (const f of failures) console.log(`   - ${f}`);
  }
  console.log("══════════════════════════════════════════════════════════════");
  process.exit(failures.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("\nE2E test error fatal:", err);
  process.exit(1);
});
