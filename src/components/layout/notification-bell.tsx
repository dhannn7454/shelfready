"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Loader2,
  PackageCheck,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiRequest } from "@/lib/hooks";
import { formatDateTimeId } from "@/lib/date";
import { relativeTimeId } from "@/lib/format";
import { NOTIFICATIONS_CHANGED_EVENT, notifyNotificationsChanged } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { NotificationDTO } from "@/types";

interface NotificationResponse {
  notifications: NotificationDTO[];
  unreadCount: number;
}

const ICON_BY_TYPE: Record<string, { icon: typeof Bell; className: string }> = {
  order_submitted: { icon: ClipboardList, className: "bg-sky-50 text-sky-600" },
  order_needs_review: { icon: ClipboardList, className: "bg-sky-50 text-sky-600" },
  order_approved: { icon: CheckCircle2, className: "bg-emerald-50 text-emerald-600" },
  order_rejected: { icon: XCircle, className: "bg-rose-50 text-rose-600" },
  order_rescheduled: { icon: CalendarClock, className: "bg-amber-50 text-amber-600" },
  order_shipped: { icon: Truck, className: "bg-indigo-50 text-indigo-600" },
  order_received: { icon: PackageCheck, className: "bg-brand-red/10 text-brand-red" },
  order_cancelled: { icon: XCircle, className: "bg-stone-100 text-stone-500" },
};

export function NotificationBell({ basePath }: { basePath: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiRequest<NotificationResponse>("/api/notifications?limit=10");
      setItems(data.notifications);
      setUnread(data.unreadCount);
    } catch {
      if (!silent) toast.error("Gagal memuat notifikasi.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Muat jumlah belum dibaca saat mount, saat event berubah, dan setiap 30 detik.
  useEffect(() => {
    void load(true);
    const onChange = () => void load(true);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChange);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 30000);
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChange);
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (open) void load(true);
  }, [open, load]);

  async function markRead(id: string) {
    try {
      await apiRequest("/api/notifications", { method: "PATCH", body: JSON.stringify({ action: "read", id }) });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnread((u) => Math.max(0, u - 1));
      notifyNotificationsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menandai notifikasi.");
    }
  }

  async function markAllRead() {
    if (unread === 0) return;
    setMarkingAll(true);
    try {
      await apiRequest("/api/notifications", { method: "PATCH", body: JSON.stringify({ action: "read-all" }) });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnread(0);
      notifyNotificationsChanged();
      toast.success("Semua notifikasi ditandai sudah dibaca.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menandai semua notifikasi.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleItemClick(n: NotificationDTO) {
    if (!n.isRead) await markRead(n.id);
    setOpen(false);
    router.push(`${basePath}/notifications`);
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Notifikasi${unread > 0 ? `, ${unread} belum dibaca` : ""}`}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 shadow-sm transition-all duration-200 hover:border-brand-red/30 hover:text-brand-red focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-brand-red px-1 text-[9px] font-bold leading-[14px] text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(380px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3">
          <div>
            <p className="font-heading text-sm font-semibold text-brand-ink">Notifikasi</p>
            <p className="text-[11px] text-neutral-400">
              {unread > 0 ? `${unread} belum dibaca` : "Semua sudah dibaca"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-[11px] text-neutral-500 hover:text-brand-red"
            onClick={(e) => {
              e.preventDefault();
              void markAllRead();
            }}
            disabled={unread === 0 || markingAll}
          >
            {markingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
            Tandai semua dibaca
          </Button>
        </div>

        <div className="scrollbar-slim max-h-[360px] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat notifikasi…
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-400">
                <Bell className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium text-neutral-600">Belum ada notifikasi</p>
              <p className="mt-1 text-xs text-neutral-400">Perubahan status pesanan akan muncul di sini.</p>
            </div>
          ) : (
            <ul className="divide-y divide-neutral-50">
              {items.map((n) => {
                const meta = ICON_BY_TYPE[n.type] ?? { icon: Bell, className: "bg-neutral-100 text-neutral-500" };
                const Icon = meta.icon;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => void handleItemClick(n)}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-neutral-50",
                        !n.isRead && "bg-brand-red/[0.025]"
                      )}
                    >
                      <span className={cn("mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", meta.className)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={cn("text-[13px] leading-snug text-brand-ink", n.isRead ? "font-medium" : "font-semibold")}>
                            {n.title}
                          </span>
                          {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-red" />}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-neutral-500">{n.message}</span>
                        <span className="mt-1 block text-[10px] text-neutral-400" title={formatDateTimeId(n.createdAt)}>
                          {relativeTimeId(n.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-neutral-100 p-2">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push(`${basePath}/notifications`);
            }}
            className="w-full rounded-lg px-3 py-2 text-center text-xs font-semibold text-brand-red transition-colors hover:bg-brand-red/5"
          >
            Lihat semua notifikasi
          </button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
