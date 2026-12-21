import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/constants";
import { LoginView } from "./login-view";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke ShelfReady — portal pemesanan retailer dengan rekomendasi order berbasis AI.",
};

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // Verifikasi sesi ke database (bukan sekadar token): pengguna aktif yang membuka /login
  // langsung diarahkan ke beranda perannya; token kedaluwarsa/dinonaktifkan tetap melihat form login.
  const session = await getSession();
  if (session) redirect(ROLE_HOME[session.role]);

  // Panel "AKUN DEMO" (Isi otomatis) tampil secara default — termasuk pada deployment demo
  // akademik (Vercel production) — dan hanya disembunyikan bila SHOW_DEMO_ACCOUNTS="false".
  const showDemo = process.env.SHOW_DEMO_ACCOUNTS !== "false";
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginView showDemo={showDemo} />
    </Suspense>
  );
}
