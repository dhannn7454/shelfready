/**
 * Seed data dummy ShelfReady.
 * Menjalankan: npm run db:seed
 *
 * Menghasilkan:
 *  - 40 retailer fiktif (warung, minimarket, restoran) di 4 wilayah
 *  - 12 SKU produk
 *  - 7 akun (1 admin, 1 manajer, 5 retailer demo)
 *  - 365 hari × 40 retailer × 12 produk = 175.200 baris sales_logs
 *  - 420 order historis dengan berbagai status + item + notifikasi
 */

import { PrismaClient, type Product, type Retailer } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import { PRODUCTS, RETAILERS } from "./seed-config";
import {
  buildDates,
  buildPromoCalendar,
  generateOrders,
  simulateSeries,
  summarizeSales,
  type SeedOrder,
} from "./generator";
import { addDays, todayWIB } from "../src/lib/date";

// Untuk PostgreSQL (Supabase/Neon), seed memakai koneksi langsung/session (DIRECT_URL) agar
// tidak terkena batas PgBouncer saat delete + createMany 175.200 baris. Di SQLite, DIRECT_URL
// tidak diset sehingga Prisma memakai DATABASE_URL seperti biasa.
const prisma = new PrismaClient(process.env.DIRECT_URL ? { datasourceUrl: process.env.DIRECT_URL } : undefined);

const ADMIN_EMAIL = "admin@demo.shelfready.id";
const MANAGER_EMAIL = "manager@demo.shelfready.id";

async function main() {
  const startedAt = Date.now();
  const today = todayWIB();
  const dates = buildDates(today, 365);
  const startDate = dates[0];

  console.log("──────────────────────────────────────────────────────────────");
  console.log("  ShelfReady — Seed Data Simulasi");
  console.log("──────────────────────────────────────────────────────────────");
  console.log(`Tanggal referensi : ${today}`);
  console.log(`Periode penjualan : ${startDate} s.d. ${today} (${dates.length} hari)`);

  // 1. Bersihkan tabel (urutan aman terhadap foreign key)
  console.log("• Membersihkan tabel…");
  await prisma.notification.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.modelMetric.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.salesLog.deleteMany();
  await prisma.user.deleteMany();
  await prisma.product.deleteMany();
  await prisma.retailer.deleteMany();

  // 2. Produk
  console.log("• Membuat 12 produk…");
  const products: Product[] = [];
  for (const p of PRODUCTS) {
    products.push(
      await prisma.product.create({
        data: {
          sku: p.sku,
          name: p.name,
          brand: p.brand,
          category: p.category,
          packaging: p.packaging,
          unitSize: p.unitSize,
          unitsPerCase: p.unitsPerCase,
          price: p.price,
          accent: p.accent,
          description: p.description,
        },
      })
    );
  }

  // 3. Retailer
  console.log("• Membuat 40 retailer fiktif…");
  const retailers: Retailer[] = [];
  for (const r of RETAILERS) {
    retailers.push(
      await prisma.retailer.create({
        data: {
          code: r.code,
          name: r.name,
          type: r.type,
          city: r.city,
          area: r.area,
          addressLabel: r.addressLabel,
          isActive: true,
        },
      })
    );
  }

  // 4. Akun pengguna
  console.log("• Membuat akun admin, manajer, dan 5 retailer demo…");
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin#2026";
  const managerPassword = process.env.SEED_MANAGER_PASSWORD || "Manager#2026";
  const retailerPassword = process.env.SEED_RETAILER_PASSWORD || "Retailer#2026";

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const managerHash = await bcrypt.hash(managerPassword, 10);
  const retailerHash = await bcrypt.hash(retailerPassword, 10);

  const admin = await prisma.user.create({
    data: {
      name: "Raka Adiputra",
      email: ADMIN_EMAIL,
      passwordHash: adminHash,
      role: "admin",
    },
  });

  const manager = await prisma.user.create({
    data: {
      name: "Lestari Wibowo",
      email: MANAGER_EMAIL,
      passwordHash: managerHash,
      role: "manager",
    },
  });

  const demoUserByIndex = new Map<number, { id: string; name: string; email: string }>();
  const demoRetailerIndexes: number[] = [];
  for (let i = 0; i < RETAILERS.length; i++) {
    const acc = RETAILERS[i].demoAccount;
    if (!acc) continue;
    const user = await prisma.user.create({
      data: {
        name: acc.ownerName,
        email: acc.email,
        passwordHash: retailerHash,
        role: "retailer",
        retailerId: retailers[i].id,
      },
    });
    demoUserByIndex.set(acc.index, { id: user.id, name: user.name, email: user.email });
    demoRetailerIndexes.push(i);
  }
  demoRetailerIndexes.sort((a, b) => a - b);

  // 5. Histori penjualan harian (12 bulan)
  console.log("• Membangkitkan 175.200 baris penjualan harian (12 bulan × 40 retailer × 12 produk)…");
  const seriesList = [];
  for (let ri = 0; ri < retailers.length; ri++) {
    const retailerCfg = RETAILERS[ri];
    const promo = buildPromoCalendar(ri, dates);
    for (let pi = 0; pi < products.length; pi++) {
      seriesList.push(
        simulateSeries({
          retailer: retailerCfg,
          retailerIndex: ri,
          product: PRODUCTS[pi],
          productIndex: pi,
          dates,
          promo,
        })
      );
    }
  }

  let pendingRows: Array<{
    retailerId: string;
    productId: string;
    date: string;
    qtySold: number;
    stockEnd: number;
    promoFlag: boolean;
  }> = [];
  let insertedSales = 0;
  const flushSales = async () => {
    if (!pendingRows.length) return;
    await prisma.salesLog.createMany({ data: pendingRows });
    insertedSales += pendingRows.length;
    pendingRows = [];
    if (insertedSales % 25000 < 1500) {
      process.stdout.write(`  … ${insertedSales.toLocaleString("id-ID")} baris\n`);
    }
  };

  for (const s of seriesList) {
    const retailerId = retailers[s.retailerIndex].id;
    const productId = products[s.productIndex].id;
    for (const row of s.rows) {
      pendingRows.push({ retailerId, productId, ...row });
      if (pendingRows.length >= 1500) await flushSales();
    }
  }
  await flushSales();

  const salesSummary = summarizeSales(seriesList);
  console.log(
    `  Total ${insertedSales.toLocaleString("id-ID")} baris | rata-rata penjualan ${salesSummary.avgDaily.toFixed(1)} unit/toko/produk/hari | stockout ${(salesSummary.stockoutRate * 100).toFixed(1)}% | overstock ${(salesSummary.overstockRate * 100).toFixed(1)}%`
  );

  // 6. Order historis
  console.log("• Membuat 420 order historis + item + notifikasi…");
  const generatedOrders: SeedOrder[] = generateOrders({
    today,
    totalOrders: 420,
    demoRetailerIndexes,
  });

  type NotifInput = {
    userId: string;
    orderId: string | null;
    type: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: Date;
  };
  const notifications: NotifInput[] = [];

  const fmt = (dateKey: string) => {
    const [y, m, d] = dateKey.split("-");
    const bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return `${Number(d)} ${bulan[Number(m) - 1]} ${y}`;
  };

  function pushLifecycleNotifications(orderId: string, o: SeedOrder, userId: string, now: number) {
    const isRecent = now - o.createdAt.getTime() < 4 * 24 * 3600_000;
    const base = o.submittedAt ?? o.createdAt;
    if (o.status === "Diajukan" || o.status === "Disetujui" || o.status === "Dijadwal Ulang" || o.status === "Dikirim" || o.status === "Diterima" || o.status === "Ditolak" || o.status === "Dibatalkan") {
      notifications.push({
        userId,
        orderId,
        type: "order_submitted",
        title: "Pesanan diajukan",
        message: `Pesanan ${o.orderNo} telah diajukan dan menunggu peninjauan admin distributor.`,
        isRead: !isRecent && o.status !== "Diajukan",
        createdAt: base,
      });
    }
    if (o.status === "Disetujui" && o.approvedAt) {
      notifications.push({
        userId,
        orderId,
        type: "order_approved",
        title: "Pesanan disetujui",
        message: `Pesanan ${o.orderNo} disetujui. Estimasi pengiriman ${fmt(o.approvedDate ?? o.requestedDate)}.`,
        isRead: !isRecent,
        createdAt: o.approvedAt,
      });
    }
    if (o.status === "Dijadwal Ulang") {
      notifications.push({
        userId,
        orderId,
        type: "order_rescheduled",
        title: "Jadwal pengiriman diubah",
        message: `Pesanan ${o.orderNo} dijadwalkan ulang ke ${fmt(o.approvedDate ?? o.requestedDate)}. ${o.adminNote ?? ""}`.trim(),
        isRead: !isRecent,
        createdAt: new Date(o.createdAt.getTime() + 3 * 3600_000),
      });
    }
    if (o.status === "Ditolak") {
      notifications.push({
        userId,
        orderId,
        type: "order_rejected",
        title: "Pesanan ditolak",
        message: `Pesanan ${o.orderNo} ditolak. Alasan: ${o.rejectReason ?? "Tidak disebutkan."}`,
        isRead: !isRecent,
        createdAt: new Date(o.createdAt.getTime() + 5 * 3600_000),
      });
    }
    if (o.status === "Dibatalkan") {
      notifications.push({
        userId,
        orderId,
        type: "order_cancelled",
        title: "Pesanan dibatalkan",
        message: `Pesanan ${o.orderNo} telah dibatalkan sebelum diproses.`,
        isRead: !isRecent,
        createdAt: new Date(o.createdAt.getTime() + 2 * 3600_000),
      });
    }
    if ((o.status === "Dikirim" || o.status === "Diterima") && o.shippedAt) {
      notifications.push({
        userId,
        orderId,
        type: "order_shipped",
        title: "Pesanan dalam pengiriman",
        message: `Pesanan ${o.orderNo} sedang dalam perjalanan. Estimasi tiba ${fmt(o.approvedDate ?? o.requestedDate)}.`,
        isRead: !(o.status === "Dikirim" && isRecent),
        createdAt: o.shippedAt,
      });
    }
    if (o.status === "Diterima" && o.receivedAt) {
      notifications.push({
        userId,
        orderId,
        type: "order_received",
        title: "Pesanan diterima",
        message: `Pesanan ${o.orderNo} telah dikonfirmasi diterima. Terima kasih telah berbelanja di ShelfReady.`,
        isRead: true,
        createdAt: o.receivedAt,
      });
    }
  }

  const now = Date.now();
  let orderCount = 0;
  for (const o of generatedOrders) {
    const created = await prisma.order.create({
      data: {
        orderNo: o.orderNo,
        retailerId: retailers[o.retailerIndex].id,
        status: o.status,
        requestedDate: o.requestedDate,
        approvedDate: o.approvedDate,
        deliveredDate: o.deliveredDate,
        adminNote: o.adminNote,
        rejectReason: o.rejectReason,
        rescheduleCount: o.rescheduleCount,
        submittedAt: o.submittedAt,
        approvedAt: o.approvedAt,
        shippedAt: o.shippedAt,
        receivedAt: o.receivedAt,
        createdAt: o.createdAt,
        updatedAt: o.receivedAt ?? o.shippedAt ?? o.approvedAt ?? o.submittedAt ?? o.createdAt,
        items: {
          create: o.items.map((it) => ({
            productId: products[it.productIndex].id,
            qtyOrdered: it.qtyOrdered,
            qtyRecommended: it.qtyRecommended,
            unitPrice: it.unitPrice,
            aiSource: it.aiSource,
            confidence: it.confidence,
            reason: it.reason,
          })),
        },
      },
    });
    orderCount += 1;

    // Notifikasi untuk retailer (hanya retailer yang punya akun demo)
    const demoAcc = RETAILERS[o.retailerIndex].demoAccount;
    if (demoAcc) {
      const demoUser = demoUserByIndex.get(demoAcc.index);
      if (demoUser) pushLifecycleNotifications(created.id, o, demoUser.id, now);
    }

    // Notifikasi admin untuk order yang masih Diajukan
    if (o.status === "Diajukan") {
      notifications.push({
        userId: admin.id,
        orderId: created.id,
        type: "order_needs_review",
        title: "Pesanan baru menunggu persetujuan",
        message: `Pesanan ${o.orderNo} dari ${RETAILERS[o.retailerIndex].name} membutuhkan peninjauan.`,
        isRead: false,
        createdAt: o.submittedAt ?? o.createdAt,
      });
    }
  }

  // Notifikasi hanya untuk order yang masih ada; orderId valid.
  if (notifications.length) {
    await prisma.notification.createMany({ data: notifications });
  }

  // 6b. Metrik model AI dari artefak terlatih (ai-service/artifacts/metrics.json, ikut di-commit).
  //     Tanpa ini halaman "Evaluasi Model" menampilkan "Model AI belum dilatih" setelah seed
  //     di database baru (PostgreSQL/Supabase). Prediksi backtest (predictions.json, tidak
  //     di-commit) disinkronkan terpisah oleh scripts/sync-ai-artifacts.ts.
  let seededMetric = false;
  const metricsPath = path.resolve(process.cwd(), "ai-service", "artifacts", "metrics.json");
  if (fs.existsSync(metricsPath)) {
    const metrics = JSON.parse(fs.readFileSync(metricsPath, "utf8")) as {
      model_version: string;
      model_type: string;
      trained_at: string;
      metrics: {
        mae: number;
        mape: number;
        wape: number;
        baseline_mae: number;
        baseline_mape: number;
        baseline_wape: number;
        improvement_pct: number;
        target_achieved: boolean;
      };
      dataset: { training_rows: number; testing_rows: number };
    };
    const metricData = {
      modelType: metrics.model_type,
      mae: metrics.metrics.mae,
      mape: metrics.metrics.mape,
      wape: metrics.metrics.wape,
      baselineMae: metrics.metrics.baseline_mae,
      baselineMape: metrics.metrics.baseline_mape,
      baselineWape: metrics.metrics.baseline_wape,
      improvementPct: metrics.metrics.improvement_pct,
      trainingRows: metrics.dataset.training_rows,
      testingRows: metrics.dataset.testing_rows,
      targetAchieved: metrics.metrics.target_achieved,
      trainedAt: new Date(metrics.trained_at),
      detailsJson: JSON.stringify(metrics),
    };
    await prisma.modelMetric.upsert({
      where: { modelVersion: metrics.model_version },
      create: { modelVersion: metrics.model_version, ...metricData },
      update: metricData,
    });
    seededMetric = true;
  }

  // 7. Ringkasan
  const [salesCount, orderTotal, pendingCount, stockoutAgg] = await Promise.all([
    prisma.salesLog.count(),
    prisma.order.count(),
    prisma.order.count({ where: { status: "Diajukan" } }),
    prisma.salesLog.count({ where: { stockEnd: 0 } }),
  ]);

  const statusGroups = await prisma.order.groupBy({ by: ["status"], _count: { _all: true } });
  const statusSummary = statusGroups
    .map((g) => `${g.status}: ${g._count._all}`)
    .sort()
    .join(" | ");

  console.log("──────────────────────────────────────────────────────────────");
  console.log("  SEED SELESAI");
  console.log(`  Produk        : ${products.length}`);
  console.log(`  Retailer      : ${retailers.length}`);
  console.log(`  Pengguna      : ${7} (1 admin, 1 manajer, 5 retailer)`);
  console.log(`  Sales logs    : ${salesCount.toLocaleString("id-ID")} baris`);
  console.log(`  Hari stockout : ${stockoutAgg.toLocaleString("id-ID")} hari-produk (${((stockoutAgg / salesCount) * 100).toFixed(2)}%)`);
  console.log(`  Order         : ${orderTotal} (${pendingCount} menunggu persetujuan)`);
  console.log(`  Status order  : ${statusSummary}`);
  console.log(`  Notifikasi    : ${notifications.length}`);
  console.log(`  Metrik model  : ${seededMetric ? "1 (dari ai-service/artifacts/metrics.json)" : "tidak ada (artefak tidak ditemukan)"}`);
  console.log(`  Durasi        : ${((Date.now() - startedAt) / 1000).toFixed(1)} detik`);
  console.log("──────────────────────────────────────────────────────────────");
  console.log("  Akun demo (lokal):");
  console.log(`    Admin    : ${ADMIN_EMAIL} / ${adminPassword}`);
  console.log(`    Manajer  : ${MANAGER_EMAIL} / ${managerPassword}`);
  console.log(`    Retailer : retailer1..5@demo.shelfready.id / ${retailerPassword}`);
  console.log("──────────────────────────────────────────────────────────────");
  console.log(`  Periode data: ${addDays(today, -364)} s.d. ${today}`);
  void orderCount;
  void manager;
}

main()
  .catch((err) => {
    console.error("Seed gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
