"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Loader2,
  PackageCheck,
  RefreshCw,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTimeId } from "@/lib/date";
import { relativeTimeId } from "@/lib/format";
import { apiRequest, useApi } from "@/lib/hooks";
import { notifyNotificationsChanged } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { NotificationDTO } from "@/types";

interface NotificationResponse {
  notifications: NotificationDTO[];
  unreadCount: number;
}

const ICON_BY_TYPE: Record<string, { icon: typeof Bell; className: string }> = {
  order_submitted: { icon: ClipboardList, className: "bg-sky-50 text-sky-600" },
  order_needs_review: { icon: ClipboardList, className: "bg-sky-50 text-sky-600" },
  order_updated: { icon: ClipboardList, className: "bg-violet-50 text-violet-600" },
  order_approved: { icon: CheckCircle2, className: "bg-emerald-50 text-emerald-600" },
  order_rejected: { icon: XCircle, className: "bg-rose-50 text-rose-600" },
  order_rescheduled: { icon: CalendarClock, className: "bg-amber-50 text-amber-600" },
  order_shipped: { icon: Truck, className: "bg-indigo-50 text-indigo-600" },
  order_received: { icon: PackageCheck, className: "bg-brand-red/10 text-brand-red" },
  order_cancelled: { icon: XCircle, className: "bg-stone-100 text-stone-500" },
};

interface NotificationsViewProps {
  role: "retailer" | "admin";
}

export function NotificationsView({ role }: NotificationsViewProps) {
  const ordersBase = role === "admin" ? "/admin/orders" : "/retailer/orders";
  const { data, error, loading, refreshing, refetch } = useApi<NotificationResponse>("/api/notifications?limit=60");
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [localRead, setLocalRead] = useState<Record<string, boolean>>({});

  const notifications = useMemo(() => data?.notifications ?? [], [data]);
  const isRead = (n: NotificationDTO) => n.isRead || Boolean(localRead[n.id]);
  const unreadCount = notifications.filter((n) => !isRead(n)).length;
  const visible = tab === "all" ? notifications : notifications.filter((n) => !isRead(n));

  async function markRead(n: NotificationDTO) {
    if (isRead(n) || busyId) return;
    setBusyId(n.id);
    try {
      await apiRequest("/api/notifications", { method: "PATCH", body: JSON.stringify({ action: "read", id: n.id }) });
      setLocalRead((prev) => ({ ...prev, [n.id]: true }));
      notifyNotificationsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menandai notifikasi.");
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await apiRequest("/api/notifications", { method: "PATCH", body: JSON.stringify({ action: "read-all" }) });
      const next: Record<string, boolean> = {};
      for (const n of notifications) next[n.id] = true;
      setLocalRead(next);
      notifyNotificationsChanged();
      toast.success("Semua notifikasi ditandai sudah dibaca.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menandai semua notifikasi.");
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Notifikasi"
        description="Semua kabar terbaru tentang pesanan dan jadwal pengiriman Anda. Notifikasi baru muncul otomatis di ikon lonceng."
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => void refetch()} disabled={refreshing}>
              {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Muat ulang
            </Button>
            <Button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0 || markingAll}>
              {markingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
              Tandai semua dibaca
            </Button>
          </>
        }
      />

      <div className="surface-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-neutral-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="inline-flex w-fit rounded-xl bg-neutral-100 p-1">
            <button
              type="button"
              onClick={() => setTab("all")}
              className={cn("rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all", tab === "all" ? "bg-white text-brand-ink shadow-sm" : "text-neutral-500 hover:text-neutral-700")}
            >
              Semua ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("unread")}
              className={cn("inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all", tab === "unread" ? "bg-white text-brand-ink shadow-sm" : "text-neutral-500 hover:text-neutral-700")}
            >
              Belum dibaca
              {unreadCount > 0 ? <Badge variant="default" className="px-1.5 py-0 text-[10px] leading-4">{unreadCount}</Badge> : null}
            </button>
          </div>
          <p className="text-[11px] text-neutral-400">
            {unreadCount > 0 ? `${unreadCount} notifikasi belum dibaca` : "Semua notifikasi sudah dibaca"}
          </p>
        </div>

        {loading && !data ? (
          <div className="space-y-1 p-4 sm:p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3.5 rounded-xl p-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="mt-2 h-3.5 w-full max-w-xl" />
                  <Skeleton className="mt-2 h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : error && !data ? (
          <ErrorState message={error} onRetry={() => void refetch()} className="m-5" />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={tab === "unread" ? "Tidak ada notifikasi belum dibaca" : "Belum ada notifikasi"}
            description={
              tab === "unread"
                ? "Semua notifikasi sudah Anda baca. Kabar baru akan muncul di sini."
                : "Notifikasi akan muncul saat pesanan diajukan, disetujui, ditolak, dijadwalkan ulang, dikirim, atau diterima."
            }
          />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {visible.map((n) => {
              const read = isRead(n);
              const meta = ICON_BY_TYPE[n.type] ?? { icon: Bell, className: "bg-neutral-100 text-neutral-500" };
              const Icon = meta.icon;
              return (
                <li key={n.id} className={cn("flex flex-col gap-3 px-4 py-4 transition-colors sm:flex-row sm:items-start sm:px-5", !read ? "bg-brand-red/[0.02]" : "hover:bg-neutral-50/60")}>
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className={cn("mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", meta.className)}>
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn("text-sm text-brand-ink", read ? "font-medium" : "font-semibold")}>{n.title}</p>
                        {!read ? <Badge variant="default" className="px-2 py-0 text-[10px] leading-4">Baru</Badge> : null}
                      </div>
                      <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">{n.message}</p>
                      <p className="mt-1.5 text-[11px] text-neutral-400" title={formatDateTimeId(n.createdAt)}>
                        {relativeTimeId(n.createdAt)} · {formatDateTimeId(n.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 pl-[54px] sm:flex-col sm:items-end sm:pl-0">
                    {n.orderId ? (
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`${ordersBase}?order=${n.orderId}`}>Lihat Pesanan</Link>
                      </Button>
                    ) : null}
                    {!read ? (
                      <Button type="button" size="sm" variant="ghost" onClick={() => void markRead(n)} disabled={busyId === n.id} className="text-xs text-neutral-500 hover:text-brand-red">
                        {busyId === n.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
                        Tandai dibaca
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
