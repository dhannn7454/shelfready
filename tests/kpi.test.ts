import { describe, expect, it } from "vitest";
import {
  buildOrderTrend,
  computeAdoption,
  computeAvgProcessingMinutes,
  computeOnTimeRate,
  computeOrderVolume,
  computeStatusDistribution,
  computeStockRates,
  csvEscape,
  daysOfCover,
  isCountedOrder,
  meetsTarget,
  toCsv,
  type KpiOrderLike,
} from "@/lib/kpi";

const order = (over: Partial<KpiOrderLike>): KpiOrderLike => ({
  status: "Diterima",
  createdAt: new Date("2026-11-02T02:00:00.000Z"),
  submittedAt: new Date("2026-11-02T02:00:00.000Z"),
  approvedAt: new Date("2026-11-02T02:05:00.000Z"),
  requestedDate: "2026-11-05",
  approvedDate: "2026-11-05",
  deliveredDate: "2026-11-05",
  items: [{ qtyOrdered: 24, qtyRecommended: 24, unitPrice: 5000 }],
  ...over,
});

describe("KPI pesanan", () => {
  it("hanya menghitung status yang telah diajukan sebagai volume", () => {
    expect(isCountedOrder("Draft")).toBe(false);
    expect(isCountedOrder("Dibatalkan")).toBe(false);
    expect(isCountedOrder("Ditolak")).toBe(false);
    for (const s of ["Diajukan", "Disetujui", "Dijadwal Ulang", "Dikirim", "Diterima"]) expect(isCountedOrder(s)).toBe(true);
    const vol = computeOrderVolume([
      order({ status: "Diterima", items: [{ qtyOrdered: 24, qtyRecommended: 24, unitPrice: 5000 }] }),
      order({ status: "Ditolak", items: [{ qtyOrdered: 100, qtyRecommended: 100, unitPrice: 5000 }] }),
      order({ status: "Draft", items: [{ qtyOrdered: 50, qtyRecommended: 50, unitPrice: 5000 }] }),
    ]);
    expect(vol).toEqual({ orders: 1, units: 24, value: 120000 });
  });

  it("ketepatan jadwal: tiba pada/sebelum tanggal diminta dihitung tepat waktu", () => {
    const res = computeOnTimeRate([
      order({ status: "Diterima", requestedDate: "2026-11-05", deliveredDate: "2026-11-05" }),
      order({ status: "Diterima", requestedDate: "2026-11-05", deliveredDate: "2026-11-04" }),
      order({ status: "Diterima", requestedDate: "2026-11-05", deliveredDate: "2026-11-06" }),
      order({ status: "Dikirim", requestedDate: "2026-11-05", deliveredDate: null }),
      order({ status: "Diterima", requestedDate: "2026-11-05", deliveredDate: null }),
    ]);
    expect(res).toEqual({ total: 3, onTime: 2, rate: 2 / 3 });
  });

  it("ketepatan jadwal mengembalikan null bila belum ada pesanan diterima", () => {
    expect(computeOnTimeRate([order({ status: "Diajukan" })]).rate).toBeNull();
  });

  it("rata-rata waktu pemrosesan dihitung dari submittedAt ke approvedAt (menit)", () => {
    const res = computeAvgProcessingMinutes([
      order({ submittedAt: new Date("2026-11-02T02:00:00Z"), approvedAt: new Date("2026-11-02T02:04:00Z") }), // 4
      order({ submittedAt: new Date("2026-11-02T02:00:00Z"), approvedAt: new Date("2026-11-02T02:06:00Z") }), // 6
      order({ submittedAt: null, approvedAt: null }), // dilewati
      order({ submittedAt: new Date("2026-11-02T02:05:00Z"), approvedAt: new Date("2026-11-02T02:04:00Z") }), // tidak valid → dilewati
    ]);
    expect(res.count).toBe(2);
    expect(res.avgMinutes).toBe(5);
  });

  it("adopsi rekomendasi AI dihitung per item yang memiliki rekomendasi > 0", () => {
    const res = computeAdoption([
      order({
        status: "Diajukan",
        items: [
          { qtyOrdered: 48, qtyRecommended: 48, unitPrice: 5000 }, // diikuti
          { qtyOrdered: 72, qtyRecommended: 48, unitPrice: 5000 }, // disesuaikan (naik 1 krat)
          { qtyOrdered: 24, qtyRecommended: 0, unitPrice: 5000 }, // tanpa rekomendasi → diabaikan
        ],
      }),
      order({ status: "Draft", items: [{ qtyOrdered: 24, qtyRecommended: 24, unitPrice: 5000 }] }), // draft diabaikan
      order({ status: "Diterima", items: [{ qtyOrdered: 48, qtyRecommended: 48, unitPrice: 6000 }] }),
    ]);
    expect(res.itemsWithRecommendation).toBe(3);
    expect(res.followed).toBe(2);
    expect(res.adjusted).toBe(1);
    expect(res.adoptionRate).toBeCloseTo(2 / 3, 6);
    // kedekatan: 1, 1 - 24/48 = 0.5, 1 → rata-rata 2.5/3
    expect(res.avgCloseness).toBeCloseTo(2.5 / 3, 6);
  });

  it("distribusi status menghitung seluruh pesanan", () => {
    expect(computeStatusDistribution([{ status: "Diajukan" }, { status: "Diajukan" }, { status: "Draft" }])).toEqual({ Diajukan: 2, Draft: 1 });
  });

  it("buildOrderTrend membuat bucket mingguan & bulanan termasuk yang kosong", () => {
    const orders = [order({ createdAt: new Date("2026-11-04T03:00:00Z"), status: "Disetujui" })]; // Rabu
    const weekly = buildOrderTrend(orders, "2026-11-02", "2026-11-22", "week");
    expect(weekly.length).toBe(3);
    expect(weekly[0]).toMatchObject({ key: "2026-11-02", orders: 1, units: 24, value: 120000 });
    expect(weekly[1]).toMatchObject({ key: "2026-11-09", orders: 0, units: 0, value: 0 });
    const monthly = buildOrderTrend(orders, "2026-10-15", "2026-12-05", "month");
    expect(monthly.map((m) => m.key)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(monthly[1].orders).toBe(1);
  });

  it("computeStockRates menjumlahkan hari-produk dan menghitung rasio", () => {
    const res = computeStockRates([
      { totalDays: 100, stockoutDays: 4, overstockDays: 10 },
      { totalDays: 50, stockoutDays: 1, overstockDays: 5 },
    ]);
    expect(res.totalDays).toBe(150);
    expect(res.stockoutDays).toBe(5);
    expect(res.overstockDays).toBe(15);
    expect(res.stockoutRate).toBeCloseTo(5 / 150, 6);
    expect(res.overstockRate).toBeCloseTo(0.1, 6);
    expect(computeStockRates([]).stockoutRate).toBeNull();
  });

  it("daysOfCover & meetsTarget", () => {
    expect(daysOfCover(24, 6)).toBe(4);
    expect(daysOfCover(0, 0)).toBe(0);
    expect(daysOfCover(5, 0)).toBe(99);
    expect(meetsTarget(0.04, 0.05, true)).toBe(true);
    expect(meetsTarget(0.07, 0.05, true)).toBe(false);
    expect(meetsTarget(0.86, 0.85, false)).toBe(true);
    expect(meetsTarget(null, 0.05, true)).toBeNull();
  });

  it("CSV escape mencegah formula injection dan meng-escape koma/kutip", () => {
    expect(csvEscape("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvEscape("+62812")).toBe("'+62812");
    expect(csvEscape("Warung A, Denpasar")).toBe('"Warung A, Denpasar"');
    expect(csvEscape('Toko "Maju"')).toBe('"Toko ""Maju"""');
    expect(csvEscape("baris\nbaru")).toBe('"baris\nbaru"');
    const csv = toCsv(["A", "B"], [["1", "dua, tiga"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("A,B\r\n1,\"dua, tiga\"\r\n");
  });
});
