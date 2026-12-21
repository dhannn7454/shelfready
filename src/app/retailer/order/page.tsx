import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderClient } from "./order-client";

export const metadata: Metadata = {
  title: "Buat Pesanan",
};

export default function RetailerOrderPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/60" />}>
      <OrderClient />
    </Suspense>
  );
}
