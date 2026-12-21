"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { SiteFooter } from "@/components/layout/site-footer";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { apiRequest } from "@/lib/hooks";
import { NOTIFICATIONS_CHANGED_EVENT } from "@/lib/nav";
import { ROLE_HOME } from "@/lib/constants";
import type { ShellUser } from "@/types";

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const basePath = ROLE_HOME[user.role];
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnread = useCallback(async () => {
    if (user.role === "manager") return;
    try {
      const data = await apiRequest<{ unreadCount: number }>("/api/notifications?unreadCountOnly=1");
      setUnreadCount(data.unreadCount);
    } catch {
      // diamkan: badge bukan fitur kritis
    }
  }, [user.role]);

  useEffect(() => {
    void loadUnread();
    const onChange = () => void loadUnread();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChange);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadUnread();
    }, 30000);
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChange);
      window.clearInterval(timer);
    };
  }, [loadUnread, pathname]);

  // Tutup drawer mobile setiap kali rute berubah
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      toast.success("Anda telah keluar.");
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Gagal keluar. Silakan coba lagi.");
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar desktop */}
      <Sidebar
        user={user}
        unreadCount={unreadCount}
        onLogout={() => void handleLogout()}
        loggingOut={loggingOut}
        className="fixed inset-y-0 left-0 z-40 hidden w-[272px] border-r border-black/5 lg:flex"
      />

      {/* Drawer mobile */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0" title="Menu navigasi ShelfReady">
          <Sidebar
            user={user}
            unreadCount={unreadCount}
            onNavigate={() => setMobileOpen(false)}
            onLogout={() => void handleLogout()}
            loggingOut={loggingOut}
            className="h-full w-full"
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[272px]">
        <Topbar
          user={user}
          basePath={basePath}
          onMenu={() => setMobileOpen(true)}
          onLogout={() => void handleLogout()}
          loggingOut={loggingOut}
        />
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <div className="mx-auto w-full max-w-[1400px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={pathname}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
