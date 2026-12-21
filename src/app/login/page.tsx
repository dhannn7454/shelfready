import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginView } from "./login-view";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke ShelfReady — portal pemesanan retailer dengan rekomendasi order berbasis AI.",
};

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const showDemo = process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_ACCOUNTS === "true";
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginView showDemo={showDemo} />
    </Suspense>
  );
}
