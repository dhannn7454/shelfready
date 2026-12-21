import { handleRouteError, requireRole } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDateTimeId, startOfDayWIB, todayWIB, addDays } from "@/lib/date";
import { formatPercent, formatPercentValue, retailerTypeLabel } from "@/lib/format";
import { toCsv } from "@/lib/kpi";
import { getManagerAnalytics, parseManagerFilter, PERIOD_LABEL, resolvePeriod } from "@/lib/manager-analytics";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvResponse(filename: string, csv: string): Response {
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  try {
    await requireRole("manager");
    const url = new URL(request.url);
    const dataset = url.searchParams.get("dataset") === "kpi" ? "kpi" : "orders";
    const filter = parseManagerFilter({
      period: url.searchParams.get("period"),
      type: url.searchParams.get("type"),
      area: url.searchParams.get("area"),
    });
    const today = todayWIB();
    const period = resolvePeriod(filter.period, today);

    if (dataset === "orders") {
      const where = {
        createdAt: { gte: startOfDayWIB(period.startDate), lt: startOfDayWIB(addDays(period.endDate, 1)) },
        ...(filter.type !== "all" || filter.area !== "all"
          ? {
              retailer: {
                ...(filter.type !== "all" ? { type: filter.type } : {}),
                ...(filter.area !== "all" ? { area: filter.area } : {}),
              },
            }
          : {}),
      };
      const orders = await prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          retailer: { select: { name: true, code: true, type: true, area: true } },
          items: { select: { qtyOrdered: true, unitPrice: true } },
        },
      });

      const headers = [
        "No Pesanan",
        "Tanggal Pesan (WIB)",
        "Retailer",
        "Kode Retailer",
        "Tipe Retailer",
        "Wilayah",
        "Status",
        "Tanggal Diminta",
        "Tanggal Disetujui",
        "Tanggal Diterima",
        "Jumlah Produk",
        "Total Unit",
        "Total Nilai (IDR)",
        "Catatan Admin",
        "Alasan Penolakan",
      ];
      const rows = orders.map((o) => {
        const units = o.items.reduce((s, it) => s + it.qtyOrdered, 0);
        const value = o.items.reduce((s, it) => s + it.qtyOrdered * it.unitPrice, 0);
        return [
          o.orderNo,
          formatDateTimeId(o.createdAt),
          o.retailer.name,
          o.retailer.code,
          retailerTypeLabel(o.retailer.type),
          o.retailer.area,
          o.status,
          o.requestedDate,
          o.approvedDate ?? "",
          o.deliveredDate ?? "",
          o.items.length,
          units,
          value,
          o.adminNote ?? "",
          o.rejectReason ?? "",
        ];
      });

      const csv = toCsv(headers, rows);
      return csvResponse(`shelfready-orders-${filter.period}-${today}.csv`, csv);
    }

    // ── Ringkasan KPI + evaluasi model ─────────────────────────────────────
    const analytics = await getManagerAnalytics(filter);
    const k = analytics.kpis;
    const metric = await prisma.modelMetric.findFirst({ orderBy: { trainedAt: "desc" } });

    const rows: Array<Array<unknown>> = [
      ["ShelfReady — Ringkasan KPI (Data Simulasi)"],
      ["Periode", PERIOD_LABEL[filter.period], `${analytics.filters.startDate} s.d. ${analytics.filters.endDate}`],
      ["Tipe Retailer", filter.type === "all" ? "Semua tipe" : retailerTypeLabel(filter.type)],
      ["Wilayah", filter.area === "all" ? "Semua wilayah" : filter.area],
      ["Dihasilkan", formatDateTimeId(new Date()), "Oleh: " + ROLE_LABEL.manager],
      [],
      ["KPI", "Target bisnis (PRD)", "Estimasi awal (PRD)", "Hasil aktual (simulasi)", "Status", "Catatan"],
      [
        "Total volume pesanan (unit)",
        "-",
        "-",
        k.volume.units,
        "-",
        `${k.volume.orders} pesanan dihitung; nilai Rp${Math.round(k.volume.value).toLocaleString("id-ID")}`,
      ],
      [
        "Tingkat stockout",
        `≤ ${formatPercent(k.stockout.target, 0)}`,
        formatPercent(k.stockout.baseline, 0),
        k.stockout.actual === null ? "-" : formatPercent(k.stockout.actual, 2),
        k.stockout.actual === null ? "-" : k.stockout.achieved ? "Tercapai" : "Belum tercapai",
        `${k.stockout.stockoutDays} dari ${k.stockout.totalDays} hari-produk`,
      ],
      [
        "Tingkat overstock (stok > 14 hari penjualan)",
        `≤ ${formatPercent(k.overstock.target, 0)}`,
        formatPercent(k.overstock.baseline, 0),
        k.overstock.actual === null ? "-" : formatPercent(k.overstock.actual, 2),
        k.overstock.actual === null ? "-" : k.overstock.achieved ? "Tercapai" : "Belum tercapai",
        `${k.overstock.overstockDays} dari ${k.overstock.totalDays} hari-produk`,
      ],
      [
        "Ketepatan jadwal pengiriman",
        `≥ ${formatPercent(k.schedule.target, 0)}`,
        formatPercent(k.schedule.baseline, 0),
        k.schedule.actual === null ? "-" : formatPercent(k.schedule.actual, 1),
        k.schedule.actual === null ? "-" : k.schedule.achieved ? "Tercapai" : "Belum tercapai",
        `${k.schedule.onTime} dari ${k.schedule.total} pesanan diterima tepat waktu`,
      ],
      [
        "Rata-rata waktu pemrosesan pesanan (menit)",
        `≤ ${k.processing.targetMinutes} menit`,
        `${k.processing.baselineMinutes} menit`,
        k.processing.actualMinutes === null ? "-" : k.processing.actualMinutes.toFixed(2),
        k.processing.actualMinutes === null ? "-" : k.processing.achieved ? "Tercapai" : "Belum tercapai",
        `Rata-rata submittedAt → approvedAt; ${k.processing.sampleCount} sampel`,
      ],
      [
        "Tingkat adopsi rekomendasi AI",
        "-",
        "-",
        k.adoption.actual === null ? "-" : formatPercent(k.adoption.actual, 1),
        "-",
        `${k.adoption.followed} dari ${k.adoption.itemsWithRecommendation} item mengikuti rekomendasi; rata-rata kedekatan ${k.adoption.avgCloseness === null ? "-" : formatPercent(k.adoption.avgCloseness, 1)}`,
      ],
      [
        "Akurasi model AI (100% − MAPE)",
        `MAPE ${k.modelAccuracy.targetLowPct}–${k.modelAccuracy.targetHighPct}%`,
        `MAPE ${k.modelAccuracy.baselineMape === null ? "-" : formatPercentValue(k.modelAccuracy.baselineMape, 2)}`,
        k.modelAccuracy.actualAccuracyPct === null ? "-" : `${formatPercentValue(k.modelAccuracy.actualAccuracyPct, 2)} (MAPE ${formatPercentValue(k.modelAccuracy.mape, 2)})`,
        k.modelAccuracy.targetAchieved === null ? "-" : k.modelAccuracy.targetAchieved ? "Tercapai" : "Belum tercapai",
        `Peningkatan MAPE vs baseline: ${k.modelAccuracy.improvementPct === null ? "-" : formatPercentValue(k.modelAccuracy.improvementPct, 2)}`,
      ],
      [],
      ["Evaluasi Model AI"],
      ["Model", "Versi", "Tanggal Pelatihan", "MAE", "MAPE (%)", "WAPE (%)", "Baseline MAPE (%)", "Peningkatan MAPE (%)", "Target Tercapai"],
      metric
        ? [
            metric.modelType,
            metric.modelVersion,
            metric.trainedAt.toISOString(),
            metric.mae,
            metric.mape,
            metric.wape,
            metric.baselineMape,
            metric.improvementPct,
            metric.targetAchieved ? "Ya" : "Tidak",
          ]
        : ["Belum ada model terlatih"],
      [],
      ["Catatan: Target bisnis & estimasi awal berasal dari PRD. Hasil aktual dihitung dari data simulasi (bukan data riil Coca-Cola)."],
    ];

    const csv = toCsv([], rows);
    return csvResponse(`shelfready-kpi-${filter.period}-${today}.csv`, csv);
  } catch (error) {
    return handleRouteError(error);
  }
}
