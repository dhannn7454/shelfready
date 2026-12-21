"use client";

import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight, Loader2, LogOut, Menu } from "lucide-react";
import { NotificationBell } from "@/components/layout/notification-bell";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL } from "@/lib/constants";
import { initials } from "@/lib/format";
import { ROLE_AREA_LABEL, pageTitleForPath } from "@/lib/nav";
import type { ShellUser } from "@/types";

interface TopbarProps {
  user: ShellUser;
  basePath: string;
  onMenu: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}

export function Topbar({ user, basePath, onMenu, onLogout, loggingOut }: TopbarProps) {
  const pathname = usePathname();
  const title = pageTitleForPath(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-black/5 bg-white/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Buka menu navigasi"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 shadow-sm transition-colors hover:border-brand-red/30 hover:text-brand-red focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40 lg:hidden"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden items-center gap-1.5 text-xs font-medium text-neutral-400 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-red" />
            {ROLE_AREA_LABEL[user.role]}
          </span>
          <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-neutral-300 sm:block" />
          <span className="truncate font-heading text-sm font-semibold text-brand-ink">{title}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {user.role !== "manager" && <NotificationBell basePath={basePath} />}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-xl border border-transparent py-1 pl-1 pr-2 transition-colors hover:border-neutral-200 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40"
              aria-label="Menu pengguna"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient font-heading text-[11px] font-bold text-white shadow-sm">
                {initials(user.name)}
              </span>
              <span className="hidden text-left md:block">
                <span className="block max-w-[150px] truncate text-[13px] font-semibold leading-tight text-brand-ink">{user.name}</span>
                <span className="block text-[10px] leading-tight text-neutral-400">{ROLE_LABEL[user.role]}</span>
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-neutral-400 md:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="pb-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400">Masuk sebagai</span>
              <span className="mt-1 block truncate font-heading text-sm font-semibold text-brand-ink">{user.name}</span>
              <span className="mt-0.5 block truncate text-[11px] font-normal text-neutral-500">{user.email}</span>
            </DropdownMenuLabel>
            <div className="mx-2 mb-1 mt-1 rounded-lg bg-neutral-50 px-2.5 py-2 text-[11px] leading-relaxed text-neutral-500">
              <span className="font-semibold text-neutral-700">{ROLE_LABEL[user.role]}</span>
              {user.retailerName ? (
                <>
                  <br />
                  {user.retailerName}
                  {user.area ? ` · ${user.area}` : ""}
                </>
              ) : null}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-rose-600 focus:bg-rose-50 focus:text-rose-700 [&_svg]:text-rose-500"
              onSelect={(event) => {
                event.preventDefault();
                onLogout();
              }}
              disabled={loggingOut}
            >
              {loggingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
              {loggingOut ? "Keluar…" : "Keluar dari akun"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
