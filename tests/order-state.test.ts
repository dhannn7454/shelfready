import { describe, expect, it } from "vitest";
import {
  canTransition,
  getAvailableActions,
  OrderTransitionError,
  assertTransition,
  trackingStepIndex,
} from "@/lib/order-state";

describe("State machine pesanan", () => {
  it("Draft dapat diajukan retailer menjadi Diajukan", () => {
    expect(canTransition("Draft", "submit", "retailer")).toEqual({ ok: true, nextStatus: "Diajukan" });
  });

  it("Diajukan tidak dapat langsung diterima (loncat status ditolak)", () => {
    const res = canTransition("Diajukan", "receive", "retailer");
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("tidak dapat diubah");
    expect(() => assertTransition("Diajukan", "receive", "retailer")).toThrow(OrderTransitionError);
  });

  it("Admin dapat menyetujui, menolak, dan menjadwalkan ulang pesanan Diajukan", () => {
    expect(canTransition("Diajukan", "approve", "admin")).toEqual({ ok: true, nextStatus: "Disetujui" });
    expect(canTransition("Diajukan", "reject", "admin")).toEqual({ ok: true, nextStatus: "Ditolak" });
    expect(canTransition("Diajukan", "reschedule", "admin")).toEqual({ ok: true, nextStatus: "Dijadwal Ulang" });
  });

  it("Dijadwal Ulang hanya dapat disetujui atau ditolak, tidak bisa dijadwalkan ulang lagi", () => {
    expect(canTransition("Dijadwal Ulang", "approve", "admin").ok).toBe(true);
    expect(canTransition("Dijadwal Ulang", "reject", "admin").ok).toBe(true);
    expect(canTransition("Dijadwal Ulang", "reschedule", "admin").ok).toBe(false);
  });

  it("Pesanan hanya dapat dikirim setelah Disetujui", () => {
    expect(canTransition("Disetujui", "ship", "admin")).toEqual({ ok: true, nextStatus: "Dikirim" });
    expect(canTransition("Diajukan", "ship", "admin").ok).toBe(false);
    expect(canTransition("Draft", "ship", "admin").ok).toBe(false);
  });

  it("Retailer mengonfirmasi penerimaan hanya saat Dikirim", () => {
    expect(canTransition("Dikirim", "receive", "retailer")).toEqual({ ok: true, nextStatus: "Diterima" });
    expect(canTransition("Disetujui", "receive", "retailer").ok).toBe(false);
  });

  it("Retailer tidak dapat menyetujui pesanan; admin tidak dapat mengajukan pesanan", () => {
    expect(canTransition("Diajukan", "approve", "retailer").ok).toBe(false);
    expect(canTransition("Draft", "submit", "admin").ok).toBe(false);
    expect(canTransition("Draft", "submit", "manager").ok).toBe(false);
  });

  it("Retailer dapat mengubah & membatalkan sebelum disetujui, tetapi tidak setelah Disetujui/Dikirim/Diterima", () => {
    for (const status of ["Draft", "Diajukan", "Dijadwal Ulang"]) {
      expect(canTransition(status, "edit", "retailer")).toEqual({ ok: true, nextStatus: "SAME" });
      expect(canTransition(status, "cancel", "retailer")).toEqual({ ok: true, nextStatus: "Dibatalkan" });
    }
    for (const status of ["Disetujui", "Dikirim", "Diterima", "Ditolak", "Dibatalkan"]) {
      expect(canTransition(status, "edit", "retailer").ok).toBe(false);
      expect(canTransition(status, "cancel", "retailer").ok).toBe(false);
    }
  });

  it("getAvailableActions mengembalikan aksi sesuai peran & status", () => {
    expect(getAvailableActions("Diajukan", "retailer")).toEqual(["edit", "cancel"]);
    expect(getAvailableActions("Diajukan", "admin")).toEqual(["approve", "reject", "reschedule"]);
    expect(getAvailableActions("Draft", "retailer")).toEqual(["submit", "edit", "cancel"]);
    expect(getAvailableActions("Diterima", "admin")).toEqual([]);
    expect(getAvailableActions("Disetujui", "admin")).toEqual(["ship"]);
  });

  it("trackingStepIndex memetakan status ke langkah timeline", () => {
    expect(trackingStepIndex("Draft")).toBe(-1);
    expect(trackingStepIndex("Diajukan")).toBe(0);
    expect(trackingStepIndex("Dijadwal Ulang")).toBe(0);
    expect(trackingStepIndex("Disetujui")).toBe(1);
    expect(trackingStepIndex("Dikirim")).toBe(2);
    expect(trackingStepIndex("Diterima")).toBe(3);
    expect(trackingStepIndex("Ditolak")).toBe(-1);
  });
});
