import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOrdersClient } from "./admin-orders-client";

export const metadata: Metadata = { title: "Antrean Pesanan" };

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/60" />}>
      <AdminOrdersClient />
    </Suspense>
  );
}
