import type { Metadata } from "next";
import { NotificationsView } from "@/components/notifications/notifications-view";

export const metadata: Metadata = { title: "Notifikasi" };

export default function AdminNotificationsPage() {
  return <NotificationsView role="admin" />;
}
