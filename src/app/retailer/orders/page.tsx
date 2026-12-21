import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersClient } from "./orders-client";

export const metadata: Metadata = {
  title: "Riwayat Pesanan",
};

export default function RetailerOrdersPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/60" />}>
      <OrdersClient />
    </Suspense>
  );
}
