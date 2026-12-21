"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo, Bubbles, CocaColaWordmark, WaveDivider } from "@/components/brand/logo";
import { ProductVisual, type ProductVisualProduct } from "@/components/product/product-visual";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_HOME, ROLE_LABEL, isRole, type Role } from "@/lib/constants";
import { DISCLAIMER } from "@/lib/constants";
import { apiRequest } from "@/lib/hooks";
import { canAccessPath } from "@/lib/rbac";

const SHOWCASE: Array<ProductVisualProduct & { uid: string; rotate: string; height: string; delay: string }> = [
  { uid: "login-cc", sku: "CC-ORG-390B", name: "Coca-Cola Original", brand: "Coca-Cola", category: "cola", packaging: "botol", unitSize: "390 ml", accent: "#F40009", rotate: "-rotate-6", height: "h-[210px] sm:h-[240px]", delay: "0s" },
  { uid: "login-spr", sku: "SPR-250K", name: "Sprite", brand: "Sprite", category: "sprite", packaging: "kaleng", unitSize: "250 ml", accent: "#0E9F6E", rotate: "rotate-3", height: "h-[190px] sm:h-[216px]", delay: "0.9s" },
  { uid: "login-fanta", sku: "FAN-ORG-390B", name: "Fanta Orange", brand: "Fanta", category: "fanta", packaging: "botol", unitSize: "390 ml", accent: "#F97316", rotate: "-rotate-2", height: "h-[200px] sm:h-[228px]", delay: "1.7s" },
  { uid: "login-zero", sku: "CC-ZRO-250K", name: "Coca-Cola Zero Sugar", brand: "Coca-Cola", category: "cola", packaging: "kaleng", unitSize: "250 ml", accent: "#171717", rotate: "rotate-6", height: "h-[176px] sm:h-[200px]", delay: "0.4s" },
];

const DEMO_ACCOUNTS: Array<{ role: Role; email: string; password: string; icon: typeof Store; hint: string }> = [
  { role: "retailer", email: "retailer1@demo.shelfready.id", password: "Retailer#2026", icon: Store, hint: "Pesan & pantau stok" },
  { role: "admin", email: "admin@demo.shelfready.id", password: "Admin#2026", icon: ShieldCheck, hint: "Proses pesanan" },
  { role: "manager", email: "manager@demo.shelfready.id", password: "Manager#2026", icon: UserRound, hint: "Lihat KPI & model" },
];

interface FieldErrors {
  email?: string;
  password?: string;
}

export function LoginView({ showDemo }: { showDemo: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduceMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedDemo, setSelectedDemo] = useState<Role | null>(null);

  function validate(): boolean {
    const next: FieldErrors = {};
    const trimmed = email.trim();
    if (!trimmed) next.email = "Email wajib diisi.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) next.email = "Format email tidak valid.";
    if (!password) next.password = "Password wajib diisi.";
    else if (password.length < 6) next.password = "Password minimal 6 karakter.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: { role: string; name: string }; redirectTo: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const role = isRole(data.user.role) ? data.user.role : null;
      if (!role) throw new Error("Peran pengguna tidak dikenali.");
      const nextPath = searchParams.get("next");
      const target = nextPath && canAccessPath(role, nextPath.split("?")[0]) && nextPath !== "/" && nextPath !== "/login" ? nextPath : ROLE_HOME[role];
      toast.success(`Selamat datang, ${data.user.name.split(" ")[0]}!`);
      router.replace(target);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal masuk. Silakan coba lagi.";
      setFormError(message);
      setSubmitting(false);
    }
  }

  function fillDemo(account: (typeof DEMO_ACCOUNTS)[number]) {
    setEmail(account.email);
    setPassword(account.password);
    setErrors({});
    setFormError(null);
    setSelectedDemo(account.role);
    toast.info(`Akun demo ${ROLE_LABEL[account.role]} terisi. Klik "Masuk ke Dashboard".`);
  }

  const fadeUp = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.06fr_0.94fr]">
      {/* ── Panel kiri: identitas Coca-Cola & ShelfReady ─────────────── */}
      <section className="relative hidden overflow-hidden bg-brand-radial text-white lg:flex lg:flex-col lg:justify-between">
        <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 top-24 h-72 w-72 rounded-full border border-white/10 bg-white/[0.04]" aria-hidden="true" />
        <div className="pointer-events-none absolute right-[-90px] top-[-70px] h-80 w-80 rounded-full border border-white/10 bg-white/[0.06]" aria-hidden="true" />
        <Bubbles count={14} />
        <WaveDivider className="h-36 opacity-90" />

        <div className="relative z-10 flex items-center justify-between gap-4 p-10 pb-0 xl:p-14 xl:pb-0">
          <BrandLogo href="/login" variant="light" subtitle="Predictive Ordering" />
          <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white/85 backdrop-blur-sm">
            Academic Project · Simulated Data
          </span>
        </div>

        <div className="relative z-10 grid flex-1 items-center gap-6 px-10 py-8 xl:px-14">
          <div className="max-w-[560px]">
            <motion.div {...fadeUp}>
              <CocaColaWordmark className="text-[42px] drop-shadow-sm xl:text-[52px]" />
              <h1 className="mt-7 font-heading text-[38px] font-bold leading-[1.08] tracking-tight text-white xl:text-[48px]">
                Refresh Your Business.
                <br />
                <span className="text-white/90">Restock Smarter.</span>
              </h1>
              <p className="mt-5 max-w-[480px] text-[15px] leading-relaxed text-white/80">
                Portal pemesanan retailer dengan rekomendasi jumlah order berbasis AI. Prediksi permintaan tujuh hari ke depan dari histori penjualan dan stok toko Anda — kurangi stok kosong, hindari kelebihan stok.
              </p>
            </motion.div>

            <motion.div
              {...(reduceMotion
                ? {}
                : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, delay: 0.15, ease: [0.22, 1, 0.36, 1] as const } })}
              className="relative mt-8 flex items-end gap-1 pl-1 xl:mt-10 xl:gap-3"
            >
              <div className="pointer-events-none absolute bottom-3 left-1/2 h-40 w-[420px] -translate-x-1/2 rounded-[100%] bg-white/10 blur-2xl" aria-hidden="true" />
              {SHOWCASE.map((p) => (
                <motion.div
                  key={p.uid}
                  className={`relative ${p.height} ${p.rotate} drop-shadow-[0_18px_28px_rgba(0,0,0,0.28)]`}
                  animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
                  transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut", delay: Number(p.delay) }}
                >
                  <ProductVisual product={p} uid={p.uid} className="h-full" />
                </motion.div>
              ))}
            </motion.div>
          </div>
        </div>

        <div className="relative z-10 p-10 pt-0 xl:p-14 xl:pt-0">
          <div className="mb-6 grid max-w-[560px] grid-cols-3 gap-3">
            {[
              { value: "40", label: "Retailer simulasi" },
              { value: "12", label: "SKU produk" },
              { value: "7 hari", label: "Horizon prediksi AI" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                <p className="font-heading text-xl font-bold leading-none">{s.value}</p>
                <p className="mt-1.5 text-[11px] text-white/75">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="max-w-[560px] text-[10px] leading-relaxed text-white/55">{DISCLAIMER}</p>
        </div>
      </section>

      {/* ── Panel kanan: formulir masuk ──────────────────────────────── */}
      <section className="relative flex min-h-screen flex-col bg-[#FCFCFC] px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
        {/* Header merah ringkas untuk mobile/tablet */}
        <div className="bg-brand-radial relative mb-6 overflow-hidden rounded-3xl px-5 pb-9 pt-5 text-white shadow-lift lg:hidden">
          <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <Bubbles count={8} />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <BrandLogo href="/login" variant="light" subtitle="Predictive Ordering" compact />
            <CocaColaWordmark className="text-[22px]" showRibbon={false} />
          </div>
          <p className="relative z-10 mt-5 max-w-sm font-heading text-[22px] font-bold leading-tight">
            Refresh Your Business.
            <br />
            <span className="text-white/85">Restock Smarter.</span>
          </p>
          <WaveDivider className="h-10" />
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-4">
          <motion.div
            {...(reduceMotion
              ? {}
              : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] as const } })}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-red/15 bg-brand-red/[0.06] px-3 py-1 text-[11px] font-semibold text-brand-deep">
              <Sparkles className="h-3.5 w-3.5" />
              Portal Pemesanan Retailer
            </span>
            <h2 className="mt-4 font-heading text-[28px] font-bold leading-tight tracking-tight text-brand-ink sm:text-[32px]">
              Selamat datang kembali
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-500">
              Masuk untuk mengelola stok, pesanan, dan rekomendasi AI toko Anda.
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
              <AnimatePresence initial={false}>
                {formError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: "auto" }}
                    exit={{ opacity: 0, y: -6, height: 0 }}
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="leading-relaxed">{formError}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="nama@toko.id"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                    }}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    className="h-12 pl-10"
                  />
                </div>
                {errors.email && (
                  <p id="email-error" className="text-xs font-medium text-rose-600">
                    {errors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <span className="text-[11px] text-neutral-400">Minimal 6 karakter</span>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Masukkan password Anda"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    className="h-12 pl-10 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p id="password-error" className="text-xs font-medium text-rose-600">
                    {errors.password}
                  </p>
                )}
              </div>

              <Button type="submit" size="lg" className="mt-1 h-12 w-full text-[15px]" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memeriksa akun…
                  </>
                ) : (
                  <>
                    Masuk ke Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            {showDemo && (
              <div className="mt-7 rounded-2xl border border-dashed border-neutral-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-700">Akun demo (mode pengembangan)</p>
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">Klik untuk mengisi</span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const Icon = acc.icon;
                    const active = selectedDemo === acc.role;
                    return (
                      <button
                        key={acc.role}
                        type="button"
                        onClick={() => fillDemo(acc)}
                        className={`group rounded-xl border px-3 py-2.5 text-left transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40 ${
                          active
                            ? "border-brand-red/40 bg-brand-red/[0.05] shadow-sm"
                            : "border-neutral-200 bg-white hover:border-brand-red/30 hover:bg-brand-red/[0.03]"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Icon className={`h-3.5 w-3.5 ${active ? "text-brand-red" : "text-neutral-400 group-hover:text-brand-red"}`} />
                          <span className="text-xs font-semibold text-brand-ink">{ROLE_LABEL[acc.role]}</span>
                        </span>
                        <span className="mt-1 block text-[10px] leading-snug text-neutral-400">{acc.hint}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-[10px] leading-relaxed text-neutral-400">
                  Retailer: <span className="font-medium text-neutral-500">retailer1–retailer5@demo.shelfready.id</span> / Retailer#2026. Seluruh akun memakai data simulasi.
                </p>
              </div>
            )}
          </motion.div>
        </div>

        <div className="mt-6 space-y-1 text-center text-[10px] leading-relaxed text-neutral-400 lg:text-left">
          <p>{DISCLAIMER}</p>
        </div>
      </section>
    </div>
  );
}
