"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo, Bubbles, CocaColaWordmark, WaveDivider } from "@/components/brand/logo";
import { ProductVisual, type ProductVisualProduct } from "@/components/product/product-visual";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_HOME, isRole, type Role } from "@/lib/constants";
import { DISCLAIMER } from "@/lib/constants";
import { apiRequest } from "@/lib/hooks";
import { canAccessPath } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const SHOWCASE: Array<ProductVisualProduct & { uid: string; rotate: string; height: string; delay: string }> = [
  { uid: "login-cc", sku: "CC-ORG-390B", name: "Coca-Cola Original", brand: "Coca-Cola", category: "cola", packaging: "botol", unitSize: "390 ml", accent: "#F40009", rotate: "-rotate-6", height: "h-[210px] sm:h-[240px]", delay: "0s" },
  { uid: "login-spr", sku: "SPR-250K", name: "Sprite", brand: "Sprite", category: "sprite", packaging: "kaleng", unitSize: "250 ml", accent: "#0E9F6E", rotate: "rotate-3", height: "h-[190px] sm:h-[216px]", delay: "0.9s" },
  { uid: "login-fanta", sku: "FAN-ORG-390B", name: "Fanta Orange", brand: "Fanta", category: "fanta", packaging: "botol", unitSize: "390 ml", accent: "#F97316", rotate: "-rotate-2", height: "h-[200px] sm:h-[228px]", delay: "1.7s" },
  { uid: "login-zero", sku: "CC-ZRO-250K", name: "Coca-Cola Zero Sugar", brand: "Coca-Cola", category: "cola", packaging: "kaleng", unitSize: "250 ml", accent: "#171717", rotate: "rotate-6", height: "h-[176px] sm:h-[200px]", delay: "0.4s" },
];

interface DemoAccount {
  role: Role;
  label: string;
  email: string;
  password: string;
}

/** Tiga akun demo — satu untuk setiap peran (Retailer, Admin Distributor, Manajer). */
const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: "retailer", label: "Retailer", email: "retailer1@demo.shelfready.id", password: "Retailer#2026" },
  { role: "admin", label: "Admin Distributor", email: "admin@demo.shelfready.id", password: "Admin#2026" },
  { role: "manager", label: "Manajer", email: "manager@demo.shelfready.id", password: "Manager#2026" },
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
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  function fillDemo(account: DemoAccount) {
    setEmail(account.email);
    setPassword(account.password);
    setErrors({});
    setFormError(null);
    setSelectedDemo(account.email);
    toast.info(`Akun demo ${account.label} terisi. Klik "Masuk ke Dashboard".`);
  }

  async function copyCredential(text: string, key: string) {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard tidak tersedia");
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success("Kredensial disalin ke clipboard.");
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      toast.error("Gagal menyalin otomatis. Silakan salin manual dari kotak kredensial.");
    }
  }

  const fadeUp = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <div className="relative min-h-screen bg-[#F7F6F4] lg:h-screen lg:overflow-hidden lg:bg-[#171717]">
      {/* ===== Latar hero penuh (desktop): identitas Coca-Cola & ShelfReady ===== */}
      <section className="bg-brand-radial relative hidden h-screen min-h-screen overflow-hidden text-white lg:block">
        <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 top-24 h-72 w-72 rounded-full border border-white/10 bg-white/[0.04]" aria-hidden="true" />
        <div className="pointer-events-none absolute right-[-90px] top-[-70px] h-80 w-80 rounded-full border border-white/10 bg-white/[0.06]" aria-hidden="true" />
        <Bubbles count={14} />
        <WaveDivider className="h-36 opacity-90" />

        <div className="relative z-10 flex h-full flex-col justify-between lg:pr-[460px] xl:pr-[510px]">
          <div className="flex items-center justify-between gap-4 p-8 pb-0 xl:p-12 xl:pb-0">
            <BrandLogo href="/login" variant="light" subtitle="Predictive Ordering" />
            <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white/85 backdrop-blur-sm">
              Academic Project · Simulated Data
            </span>
          </div>

          <div className="grid flex-1 items-center gap-6 px-8 py-6 xl:px-12">
            <div className="max-w-[520px]">
              <motion.div {...fadeUp}>
                <CocaColaWordmark className="text-[40px] drop-shadow-sm xl:text-[48px]" />
                <h1 className="mt-6 font-heading text-[34px] font-bold leading-[1.08] tracking-tight text-white xl:text-[44px]">
                  Refresh Your Business.
                  <br />
                  <span className="text-white/90">Restock Smarter.</span>
                </h1>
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

          <div className="p-8 pt-0 xl:p-12 xl:pt-0">
            <div className="mb-5 grid max-w-[520px] grid-cols-3 gap-3">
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
            <p className="max-w-[520px] text-[10px] leading-relaxed text-white/55">{DISCLAIMER}</p>
          </div>
        </div>
      </section>

      {/* ===== Header merah ringkas untuk mobile/tablet ===== */}
      <div className="bg-brand-radial relative mx-3 mt-3 overflow-hidden rounded-3xl px-5 pb-12 pt-5 text-white shadow-lift sm:mx-4 sm:mt-4 lg:hidden">
        <div className="bg-bubble-pattern pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <Bubbles count={8} />
        <div className="relative z-10 flex items-center justify-between gap-3">
          <BrandLogo href="/login" variant="light" subtitle="Predictive Ordering" compact />
          <CocaColaWordmark className="text-[22px]" showRibbon={false} />
        </div>
        <p className="relative z-10 mt-4 max-w-sm font-heading text-[20px] font-bold leading-tight">
          Refresh Your Business.
          <br />
          <span className="text-white/85">Restock Smarter.</span>
        </p>
        <WaveDivider className="h-10" />
      </div>

      {/* ===== Pop-up login (mengambang di kanan pada desktop, kartu di mobile) ===== */}
      <section
        aria-label="Formulir masuk"
        className="relative z-30 mx-auto -mt-10 w-full max-w-[430px] px-3 pb-5 sm:-mt-12 sm:px-4 lg:absolute lg:right-8 lg:top-1/2 lg:my-0 lg:w-[430px] lg:max-w-none lg:-translate-y-1/2 lg:px-0 lg:py-0 xl:right-12 xl:w-[450px]"
      >
        <motion.div
          {...(reduceMotion
            ? {}
            : {
                initial: { opacity: 0, y: 16, scale: 0.98 },
                animate: { opacity: 1, y: 0, scale: 1 },
                transition: { duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] as const },
              })}
          className="rounded-[26px] border border-white/70 bg-white/[0.97] p-5 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.5)] ring-1 ring-black/[0.04] backdrop-blur-xl [scrollbar-width:thin] sm:p-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:overscroll-contain"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-red/15 bg-brand-red/[0.06] px-2.5 py-0.5 text-[10.5px] font-semibold text-brand-deep">
            <Sparkles className="h-3.5 w-3.5" />
            Portal Pemesanan Retailer
          </span>
          <h2 className="mt-3 font-heading text-[24px] font-bold leading-tight tracking-tight text-brand-ink sm:text-[26px]">
            Selamat datang kembali
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-500">
            Masuk untuk mengelola stok, pesanan, dan rekomendasi AI toko Anda.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
            <AnimatePresence initial={false}>
              {formError && (
                <motion.div
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  exit={{ opacity: 0, y: -6, height: 0 }}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700"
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
                    setSelectedDemo(null);
                    if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                  }}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  className="h-11 pl-10"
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
                <span className="text-[10.5px] text-neutral-400">Minimal 6 karakter</span>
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
                    setSelectedDemo(null);
                    if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                  }}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  className="h-11 pl-10 pr-11"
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

            <Button type="submit" size="lg" className="mt-1 h-11 w-full text-sm" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memeriksa akun...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Masuk ke Dashboard
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          {/* Panel akun demo (ringkas) — 3 akun: Retailer, Admin Distributor, Manajer */}
          {showDemo && (
            <div className="mt-5 rounded-2xl border border-dashed border-neutral-300 bg-[#F8F7F4] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-[15px] font-extrabold uppercase tracking-wide text-brand-ink">Akun Demo</h3>
                <span className="shrink-0 rounded-md border border-neutral-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  Data Dummy
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
                Klik <span className="font-semibold text-neutral-600">Isi otomatis</span> atau salin kredensialnya.
              </p>

              <ul className="mt-3 space-y-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const active = selectedDemo === acc.email;
                  const emailKey = `email-${acc.email}`;
                  const passKey = `pass-${acc.email}`;
                  return (
                    <li
                      key={acc.email}
                      className={cn(
                        "rounded-xl border bg-white p-2.5 transition-all duration-200",
                        active ? "border-brand-red/45 shadow-sm ring-2 ring-brand-red/10" : "border-neutral-200 hover:border-neutral-300"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-md border border-neutral-300 bg-neutral-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-600">
                          {acc.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => fillDemo(acc)}
                          aria-label={`Isi otomatis akun ${acc.label}`}
                          className={cn(
                            "inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 text-[10.5px] font-bold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40 active:scale-[0.98]",
                            active
                              ? "border-brand-red bg-brand-red text-white shadow-sm shadow-brand-red/25 hover:bg-brand-deep"
                              : "border-neutral-300 bg-white text-neutral-800 hover:border-brand-red hover:text-brand-red"
                          )}
                        >
                          {active ? (
                            <>
                              <Check className="h-3 w-3" /> Terisi otomatis
                            </>
                          ) : (
                            "Isi otomatis"
                          )}
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyCredential(acc.email, emailKey)}
                          title="Klik untuk menyalin email"
                          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[10.5px] text-neutral-700 transition-colors hover:border-brand-red/30 hover:bg-brand-red/[0.04] hover:text-brand-red focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40"
                        >
                          <span className="truncate">{acc.email}</span>
                          {copiedKey === emailKey ? <Check className="h-3 w-3 shrink-0 text-emerald-600" /> : <Copy className="h-3 w-3 shrink-0 text-neutral-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyCredential(acc.password, passKey)}
                          title="Klik untuk menyalin password"
                          className="inline-flex items-center gap-1.5 rounded-md border border-brand-red/15 bg-brand-red/[0.06] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-brand-deep transition-colors hover:border-brand-red/35 hover:bg-brand-red/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/40"
                        >
                          {acc.password}
                          {copiedKey === passKey ? <Check className="h-3 w-3 shrink-0 text-emerald-600" /> : <Copy className="h-3 w-3 shrink-0 text-brand-red/60" />}
                        </button>
                      </div>

                      {active ? (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-600">
                          <Check className="h-3 w-3 shrink-0" /> Form terisi — klik &ldquo;Masuk ke Dashboard&rdquo;.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <p className="mt-3 border-t border-neutral-200 pt-2.5 text-[10.5px] leading-relaxed text-neutral-500">
                Hanya untuk penilaian proyek — data simulasi, bukan untuk produksi.
              </p>
            </div>
          )}
        </motion.div>

        <p className="mt-3 px-3 text-center text-[10px] leading-relaxed text-neutral-400 lg:hidden">{DISCLAIMER}</p>
      </section>
    </div>
  );
}
