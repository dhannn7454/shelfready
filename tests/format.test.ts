import { describe, expect, it } from "vitest";
import { addDays, dateRange, dayOfWeekMon0, diffDays, formatDateId, todayWIB } from "@/lib/date";
import { formatKrat, formatPercent, formatPercentValue, formatRupiah, formatUnits, stockTone } from "@/lib/format";

describe("Format Rupiah & angka", () => {
  it("formatRupiah memakai titik ribuan tanpa spasi", () => {
    expect(formatRupiah(5500)).toBe("Rp5.500");
    expect(formatRupiah(1250000)).toBe("Rp1.250.000");
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah(-2500)).toBe("-Rp2.500");
  });

  it("format persen membedakan rasio dan poin persen", () => {
    expect(formatPercent(0.1234, 1)).toBe("12,3%");
    expect(formatPercentValue(12.34, 2)).toBe("12,34%");
  });

  it("format krat & unit", () => {
    expect(formatKrat(48, 24)).toBe("2 krat");
    expect(formatKrat(36, 24)).toBe("1,5 krat");
    expect(formatUnits(1250)).toBe("1.250 unit");
  });

  it("stockTone: hijau/kuning/merah sesuai hari cakupan", () => {
    expect(stockTone(0, 5).tone).toBe("critical");
    expect(stockTone(4, 3).tone).toBe("critical"); // 1,33 hari
    expect(stockTone(9, 3).tone).toBe("low"); // 3 hari
    expect(stockTone(30, 5).tone).toBe("safe"); // 6 hari
    expect(stockTone(10, 0).tone).toBe("safe");
  });
});

describe("Utilitas tanggal WIB", () => {
  it("addDays & diffDays konsisten melintasi akhir bulan", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-12-21", "2026-12-24")).toBe(3);
  });

  it("dayOfWeekMon0: Senin=0 ... Minggu=6", () => {
    expect(dayOfWeekMon0("2026-12-21")).toBe(0); // Senin
    expect(dayOfWeekMon0("2026-12-26")).toBe(5); // Sabtu
    expect(dayOfWeekMon0("2026-12-27")).toBe(6); // Minggu
  });

  it("formatDateId berbahasa Indonesia", () => {
    expect(formatDateId("2026-12-21")).toBe("21 Des 2026");
    expect(formatDateId("2026-12-21", { withDay: true })).toBe("Senin, 21 Des 2026");
    expect(formatDateId("2026-08-17", { long: true })).toBe("17 Agustus 2026");
    expect(formatDateId(null)).toBe("-");
  });

  it("dateRange inklusif dan todayWIB berformat YYYY-MM-DD", () => {
    expect(dateRange("2026-12-20", "2026-12-22")).toEqual(["2026-12-20", "2026-12-21", "2026-12-22"]);
    expect(todayWIB()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
