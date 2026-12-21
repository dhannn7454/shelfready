import { Check, Clock, PackageCheck, Send, ThumbsUp, Truck, XCircle } from "lucide-react";
import { formatDateId, formatDateTimeId } from "@/lib/date";
import { TRACKING_STEPS, trackingStepIndex } from "@/lib/order-state";
import { cn } from "@/lib/utils";

export interface TimelineOrder {
  status: string;
  requestedDate: string;
  approvedDate: string | null;
  deliveredDate: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  shippedAt: string | null;
  receivedAt: string | null;
  rejectReason?: string | null;
  rescheduleCount?: number;
  createdAt?: string;
}

const STEP_ICONS = [Send, ThumbsUp, Truck, PackageCheck];

function buildStepDetails(order: TimelineOrder): { title: string; date: string | null; description: string }[] {
  return TRACKING_STEPS.map((step, i) => {
    if (i === 0) {
      return {
        title: step.label,
        date: order.submittedAt,
        description:
          order.status === "Dijadwal Ulang" && order.approvedDate
            ? `Diajukan retailer · dijadwalkan ulang ke ${formatDateId(order.approvedDate)}`
            : `Diajukan retailer · minta kirim ${formatDateId(order.requestedDate)}`,
      };
    }
    if (i === 1) {
      return {
        title: step.label,
        date: order.approvedAt,
        description: order.approvedDate ? `Disetujui admin · estimasi kirim ${formatDateId(order.approvedDate)}` : "Menunggu persetujuan admin",
      };
    }
    if (i === 2) {
      return {
        title: step.label,
        date: order.shippedAt,
        description: order.shippedAt ? "Pesanan dalam perjalanan bersama armada distribusi" : "Belum dikirim",
      };
    }
    return {
      title: step.label,
      date: order.receivedAt,
      description: order.receivedAt ? `Diterima retailer${order.deliveredDate ? ` pada ${formatDateId(order.deliveredDate)}` : ""}` : "Menunggu konfirmasi penerimaan dari retailer",
    };
  });
}

/** Visual tracking pesanan: horizontal timeline di desktop, vertikal di smartphone. */
export function OrderTimeline({ order }: { order: TimelineOrder }) {
  // Status khusus: Draft, Dibatalkan, Ditolak
  if (order.status === "Draft") {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3.5">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
        <div className="text-sm text-neutral-600">
          <p className="font-medium text-brand-ink">Pesanan masih berupa draft</p>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">
            Diajukan pertama kali {formatDateTimeId(order.createdAt ?? null)}. Ajukan pesanan agar dapat ditinjau admin distributor.
          </p>
        </div>
      </div>
    );
  }

  if (order.status === "Dibatalkan") {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3.5">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" />
        <div className="text-sm text-stone-600">
          <p className="font-medium text-brand-ink">Pesanan dibatalkan</p>
          <p className="mt-0.5 text-xs leading-relaxed text-stone-500">
            Pesanan dibatalkan oleh retailer sebelum diproses admin. Riwayat tetap tersimpan.
          </p>
        </div>
      </div>
    );
  }

  const rejected = order.status === "Ditolak";
  const stepIndex = rejected ? 0 : trackingStepIndex(order.status);
  const details = buildStepDetails(order);

  // ── Tampilan vertikal (mobile) & daftar langkah untuk Ditolak ──────────
  const verticalSteps = rejected
    ? [
        { ...details[0], state: "done" as const },
        {
          title: "Ditolak",
          date: null,
          description: order.rejectReason ? `Alasan: ${order.rejectReason}` : "Pesanan ditolak oleh admin distributor.",
          state: "failed" as const,
        },
      ]
    : details.map((d, i) => ({
        ...d,
        state: i < stepIndex ? ("done" as const) : i === stepIndex ? ("active" as const) : ("upcoming" as const),
      }));

  return (
    <div>
      {/* Horizontal timeline — tablet & desktop */}
      <div className="hidden sm:block">
        <ol className="relative grid grid-cols-4 gap-2">
          {details.map((step, i) => {
            const done = i < stepIndex || (rejected && i === 0);
            const active = !rejected && i === stepIndex;
            const failed = rejected && i === 0;
            const Icon = failed ? XCircle : STEP_ICONS[i];
            return (
              <li key={step.title} className="relative flex flex-col items-center text-center">
                {i < details.length - 1 ? (
                  <span
                    className={cn(
                      "absolute left-1/2 top-[18px] h-[2px] w-full",
                      i < stepIndex || rejected ? "bg-brand-red" : "bg-neutral-200"
                    )}
                    aria-hidden="true"
                  />
                ) : null}
                <span
                  className={cn(
                    "relative z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors",
                    failed && "border-rose-500 bg-rose-500 text-white",
                    !failed && done && "border-brand-red bg-brand-red text-white",
                    active && "border-brand-red bg-white text-brand-red ring-4 ring-brand-red/10",
                    !failed && !done && !active && "border-neutral-200 bg-white text-neutral-300"
                  )}
                >
                  {done && !failed ? <Check className="h-4 w-4" strokeWidth={2.6} /> : <Icon className="h-4 w-4" />}
                </span>
                <p className={cn("mt-2.5 text-[13px] font-semibold", done || active || failed ? "text-brand-ink" : "text-neutral-400")}>{step.title}</p>
                <p className="mt-0.5 text-[11px] text-neutral-400">
                  {step.date
                    ? formatDateTimeId(step.date)
                    : rejected && i === 0
                      ? formatDateTimeId(order.submittedAt)
                      : active
                        ? "Sedang berlangsung"
                        : "-"}
                </p>
                <p className="mt-1 max-w-[190px] text-[11px] leading-snug text-neutral-400">
                  {rejected && i === 0 ? `Diajukan · minta kirim ${formatDateId(order.requestedDate)}` : step.description}
                </p>
              </li>
            );
          })}
        </ol>
        {rejected ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong className="font-semibold">Pesanan ditolak admin.</strong> {order.rejectReason ?? "Tidak ada alasan yang dicatat."}
            </span>
          </div>
        ) : order.status === "Dijadwal Ulang" && order.approvedDate ? (
          <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-700">
            <Clock className="h-3.5 w-3.5" />
            Admin mengusulkan jadwal pengiriman baru: <strong>{formatDateId(order.approvedDate, { withDay: true })}</strong>. Menunggu persetujuan akhir.
          </div>
        ) : null}
      </div>

      {/* Vertical timeline — smartphone */}
      <ol className="space-y-0 sm:hidden">
        {verticalSteps.map((step, i) => {
          const last = i === verticalSteps.length - 1;
          return (
            <li key={step.title} className="relative flex gap-3.5 pb-5 last:pb-0">
              {!last ? (
                <span
                  className={cn("absolute left-[15px] top-8 h-[calc(100%-24px)] w-[2px]", step.state === "done" ? "bg-brand-red" : "bg-neutral-200")}
                  aria-hidden="true"
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2",
                  step.state === "done" && "border-brand-red bg-brand-red text-white",
                  step.state === "active" && "border-brand-red bg-white text-brand-red ring-4 ring-brand-red/10",
                  step.state === "failed" && "border-rose-500 bg-rose-500 text-white",
                  step.state === "upcoming" && "border-neutral-200 bg-white text-neutral-300"
                )}
              >
                {step.state === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={2.6} /> : step.state === "failed" ? <XCircle className="h-3.5 w-3.5" /> : (() => { const Icon = STEP_ICONS[Math.min(i, 3)]; return <Icon className="h-3.5 w-3.5" />; })()}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className={cn("text-[13px] font-semibold", step.state === "upcoming" ? "text-neutral-400" : "text-brand-ink")}>{step.title}</p>
                <p className="mt-0.5 text-[11px] text-neutral-400">
                  {step.date ? formatDateTimeId(step.date) : step.state === "active" ? "Sedang berlangsung" : "-"}
                </p>
                <p className={cn("mt-1 text-xs leading-relaxed", step.state === "failed" ? "text-rose-600" : "text-neutral-500")}>{step.description}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
