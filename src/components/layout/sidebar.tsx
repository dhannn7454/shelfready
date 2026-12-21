"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Loader2, LogOut, Sparkles } from "lucide-react";
import { BrandLogo, Bubbles, CocaColaWordmark, WaveDivider } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { NAV_BY_ROLE, ROLE_TIP } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/constants";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShellUser } from "@/types";

interface SidebarProps {
  user: ShellUser;
  unreadCount?: number;
  onNavigate?: () => void;
  onLogout?: () => void;
  loggingOut?: boolean;
  className?: string;
}

export function Sidebar({ user, unreadCount = 0, onNavigate, onLogout, loggingOut = false, className }: SidebarProps) {
  const pathname = usePathname();
  const items = NAV_BY_ROLE[user.role];

  return (
    <aside className={cn("flex h-full flex-col overflow-hidden bg-white", className)}>
      {/* Kepala merah dengan identitas Coca-Cola */}
      <div className="relative shrink-0 overflow-hidden bg-brand-radial px-6 pb-12 pt-6 text-white">
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -left-8 top-16 h-24 w-24 rounded-full bg-white/[0.07]" />
        <Bubbles count={7} />
        <div className="relative z-10">
          <CocaColaWordmark className="text-[27px]" />
          <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.2em] text-white/70">
            Retail Distribution Portal
          </p>
        </div>
        <WaveDivider className="h-12" />
      </div>

      {/* Kartu identitas ShelfReady yang mengapung di batas merah-putih */}
      <div className="relative z-10 -mt-7 px-4">
        <div className="flex items-center rounded-2xl border border-black/[0.04] bg-white px-3.5 py-3 shadow-soft">
          <BrandLogo href={user.role === "retailer" ? "/retailer" : user.role === "admin" ? "/admin" : "/manager"} compact />
        </div>
      </div>

      {/* Navigasi */}
      <nav className="scrollbar-slim mt-5 flex-1 overflow-y-auto px-4 pb-3" aria-label="Navigasi utama">
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-400">Menu Utama</p>
        <ul className="space-y-1">
          {items.map((item) => {
            const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            const showBadge = item.showsUnread && unreadCount > 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                    active
                      ? "bg-brand-red text-white shadow-lg shadow-brand-red/25"
                      : "text-neutral-600 hover:bg-brand-red/[0.05] hover:text-brand-red"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:scale-105",
                      active ? "text-white" : "text-neutral-400 group-hover:text-brand-red"
                    )}
                    strokeWidth={active ? 2.2 : 2}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {showBadge ? (
                    <span
                      className={cn(
                        "inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                        active ? "bg-white text-brand-red" : "bg-brand-red text-white"
                      )}
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : active ? (
                    <ChevronRight className="h-4 w-4 text-white/80" />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Tips kontekstual sesuai peran */}
        <div className="relative mt-6 overflow-hidden rounded-2xl border border-brand-red/10 bg-brand-cream p-4">
          <div className="pointer-events-none absolute -bottom-8 -right-6 h-24 w-24 rounded-full bg-brand-red/[0.06]" />
          <div className="relative flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-brand-red shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="font-heading text-xs font-semibold text-brand-ink">Tips ShelfReady</p>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">{ROLE_TIP[user.role]}</p>
            </div>
          </div>
        </div>
      </nav>

      {/* Kartu pengguna & tombol keluar */}
      <div className="shrink-0 border-t border-black/5 bg-white px-4 pb-4 pt-3">
        <div className="flex items-center gap-3 rounded-xl px-1 py-1">
          <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient font-heading text-xs font-bold text-white shadow-sm">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-brand-ink">{user.name}</p>
            <p className="truncate text-[11px] text-neutral-400">
              {ROLE_LABEL[user.role]}
              {user.retailerName ? ` · ${user.retailerName}` : ""}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full justify-start gap-2 border-neutral-200 text-neutral-600 hover:border-brand-red/30 hover:bg-brand-red/5 hover:text-brand-red"
          onClick={onLogout}
          disabled={loggingOut}
        >
          {loggingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
          {loggingOut ? "Keluar…" : "Keluar"}
        </Button>
        <p className="mt-3 text-center text-[10px] text-neutral-400">ShelfReady v1.0 · Data Simulasi</p>
      </div>
    </aside>
  );
}
