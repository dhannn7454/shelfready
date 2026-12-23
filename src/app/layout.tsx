import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/800.css";
import "./globals.css";
import { Toaster } from "sonner";
import { BackgroundMusic } from "@/components/layout/background-music";

export const metadata: Metadata = {
  title: {
    default: "ShelfReady — Predictive Ordering Portal",
    template: "%s · ShelfReady",
  },
  description:
    "ShelfReady adalah portal pemesanan produk Coca-Cola untuk retailer dengan rekomendasi jumlah order berbasis AI. Proyek akademik dengan data simulasi.",
  applicationName: "ShelfReady",
  authors: [{ name: "ShelfReady Academic Project" }],
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F40009",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-background font-sans text-foreground">
        {children}
        <BackgroundMusic />
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            style: {
              fontFamily: "Inter, sans-serif",
              borderRadius: "14px",
              border: "1px solid rgba(23,23,23,0.06)",
            },
          }}
        />
      </body>
    </html>
  );
}
