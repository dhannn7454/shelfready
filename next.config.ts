import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  // Sertakan snapshot database demo (SQLite terkompresi) di setiap function agar deployment
  // Vercel dapat berjalan tanpa database eksternal (mode demo).
  outputFileTracingIncludes: {
    "/**/*": ["./prisma/demo.db.gz"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "date-fns"],
  },
};

export default nextConfig;
