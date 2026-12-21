import { cn } from "@/lib/utils";

export interface ProductVisualProduct {
  sku?: string;
  name: string;
  brand: string;
  category: string;
  packaging: string;
  unitSize: string;
  accent: string;
}

interface ProductVisualProps {
  product: ProductVisualProduct;
  className?: string;
  /** Awalan unik untuk ID gradient (bila produk yang sama dirender lebih dari sekali di halaman). */
  uid?: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (target - c) * t);
  return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function variantLabel(product: ProductVisualProduct): string {
  const name = product.name;
  if (name.includes("Zero")) return "Zero Sugar";
  if (name.includes("Strawberry")) return "Strawberry";
  if (name.includes("Orange")) return "Orange";
  if (product.category === "water") return "Air Mineral";
  if (product.brand === "Coca-Cola") return "Original Taste";
  if (product.brand === "Sprite") return "Lemon-Lime";
  return "";
}

function liquidFor(category: string, name: string): [string, string] {
  if (category === "cola") return name.includes("Zero") ? ["#3F3F46", "#09090B"] : ["#7C2D12", "#2A0A06"];
  if (category === "sprite") return ["#4ADE80", "#047857"];
  if (category === "fanta") return name.includes("Strawberry") ? ["#FB7185", "#9F1239"] : ["#FDBA74", "#C2410C"];
  return ["#E0F2FE", "#38BDF8"];
}

function labelColors(product: ProductVisualProduct): { bg: string; brand: string; sub: string; line: string } {
  if (product.category === "cola" && product.name.includes("Zero")) {
    return { bg: "#111113", brand: "#FFFFFF", sub: "#FCA5A5", line: "#F40009" };
  }
  if (product.category === "cola") {
    return { bg: "#FFFFFF", brand: "#E00008", sub: "#171717", line: "#F40009" };
  }
  if (product.category === "sprite") {
    return { bg: "#FFFFFF", brand: "#047857", sub: "#171717", line: "#0E9F6E" };
  }
  if (product.category === "fanta") {
    const accent = product.name.includes("Strawberry") ? "#BE123C" : "#C2410C";
    return { bg: "#FFFFFF", brand: accent, sub: "#171717", line: accent };
  }
  return { bg: "#FFFFFF", brand: "#0369A1", sub: "#0C4A6E", line: "#0EA5E9" };
}

function displayBrand(product: ProductVisualProduct): string {
  if (product.category === "water") return "Air Mineral";
  if (product.brand === "Coca-Cola") return "Coca-Cola";
  return product.brand;
}

export function ProductVisual({ product, className, uid }: ProductVisualProps) {
  const id = `${(uid ?? product.sku ?? product.name).replace(/[^a-zA-Z0-9]/g, "")}-${product.packaging}`;
  const isCan = product.packaging === "kaleng";
  const isZero = product.name.includes("Zero");
  const isWater = product.category === "water";
  const accent = product.accent;
  const [liquidA, liquidB] = liquidFor(product.category, product.name);
  const label = labelColors(product);
  const variant = variantLabel(product);
  const brandText = displayBrand(product);
  const brandSize = brandText.length > 8 ? 13.5 : 16;
  const subBrand = isWater ? "ShelfReady Water" : null;

  if (isCan) {
    return (
      <svg
        viewBox="0 0 160 230"
        role="img"
        aria-label={`${product.name} ${product.unitSize} ${product.packaging}`}
        className={cn("h-full w-auto select-none drop-shadow-sm", className)}
      >
        <defs>
          <linearGradient id={`${id}-can`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={shade(accent, 0.22)} />
            <stop offset="48%" stopColor={accent} />
            <stop offset="100%" stopColor={shade(accent, -0.32)} />
          </linearGradient>
          <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9CA3AF" />
            <stop offset="40%" stopColor="#F3F4F6" />
            <stop offset="100%" stopColor="#9CA3AF" />
          </linearGradient>
        </defs>

        <ellipse cx="80" cy="215" rx="46" ry="7.5" fill="#171717" opacity="0.12" />

        {/* Badan kaleng */}
        <rect x="42" y="34" width="76" height="176" rx="15" fill={`url(#${id}-can)`} />
        <path d="M43 196c10 12 64 12 74 0v6c-10 11-64 11-74 0v-6Z" fill={shade(accent, -0.38)} opacity="0.85" />

        {/* Tutup atas */}
        <ellipse cx="80" cy="37" rx="37" ry="11" fill={`url(#${id}-metal)`} />
        <ellipse cx="80" cy="36" rx="32.5" ry="8.4" fill="#D1D5DB" />
        <ellipse cx="80" cy="37" rx="11" ry="3.6" fill="#9CA3AF" opacity="0.65" />
        <ellipse cx="80" cy="36.4" rx="5" ry="1.6" fill="#6B7280" opacity="0.55" />
        <path d="M43 42c12 8 62 8 74 0" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.2" fill="none" />

        {/* Pita dinamis putih */}
        <path
          d="M42 128c16-17 30 10 48-6 10-9 20-10 28-4v27c-14 12-26-13-44 3-12 10-22 2-32-8v-12Z"
          fill="#FFFFFF"
          fillOpacity={isZero ? 0.94 : 0.9}
        />
        <path
          d="M42 154c18-11 30 11 50-3 12-8 20-8 26-4v9c-10 2-18 10-32 10-16 0-26-12-44-2v-10Z"
          fill="#FFFFFF"
          fillOpacity="0.26"
        />

        {/* Kilau */}
        <rect x="49" y="48" width="7" height="146" rx="3.5" fill={`url(#${id}-sheen)`} opacity="0.75" />
        <rect x="107" y="52" width="3" height="136" rx="1.5" fill="#000000" opacity="0.12" />

        {/* Teks merek */}
        <text
          x="80"
          y={brandText.length > 8 ? 99 : 101}
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Poppins, sans-serif"
          fontWeight="800"
          fontSize={brandSize}
          fontStyle={product.brand === "Coca-Cola" ? "italic" : "normal"}
          letterSpacing={product.brand === "Coca-Cola" ? "-0.6" : "0.1"}
        >
          {brandText}
        </text>
        <text x="80" y="113" textAnchor="middle" fill="#FFFFFF" fillOpacity="0.92" fontFamily="Inter, sans-serif" fontWeight="600" fontSize="7.2" letterSpacing="1.1">
          {variant.toUpperCase()}
        </text>

        {/* Gelembung kecil */}
        <circle cx="58" cy="72" r="2.6" fill="#FFFFFF" fillOpacity="0.28" />
        <circle cx="65" cy="62" r="1.6" fill="#FFFFFF" fillOpacity="0.25" />
        <circle cx="101" cy="72" r="2" fill="#FFFFFF" fillOpacity="0.22" />

        {/* Ukuran & isi */}
        <rect x="62" y="172" width="36" height="18" rx="9" fill="#FFFFFF" fillOpacity="0.16" />
        <text x="80" y="184.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Inter, sans-serif" fontWeight="700" fontSize="8.6">
          {product.unitSize}
        </text>
        <text x="80" y="203" textAnchor="middle" fill="#FFFFFF" fillOpacity="0.72" fontFamily="Inter, sans-serif" fontWeight="600" fontSize="6.4" letterSpacing="0.6">
          {isWater ? "AIR MINERAL" : isZero ? "ZERO SUGAR" : "READY TO DRINK"}
        </text>
      </svg>
    );
  }

  // ── Botol ────────────────────────────────────────────────────────────────
  const wide = product.unitSize.includes("1.5") || product.unitSize.includes("1500");
  const bodyPath = wide
    ? "M68 38C50 48 44 62 44 82V190C44 205 54 214 68 214H92C106 214 116 205 116 190V82C116 62 110 48 92 38Z"
    : "M70 38C56 48 50 62 50 82V190C50 204 59 214 72 214H88C101 214 110 204 110 190V82C110 62 104 48 90 38Z";
  const bx = wide ? 44 : 50;
  const bw = wide ? 72 : 60;
  const lx = wide ? 49 : 55;
  const lw = wide ? 62 : 50;
  const capFill = isWater ? "#0EA5E9" : accent;
  const labelSub = subBrand ?? variant;

  return (
    <svg
      viewBox="0 0 160 230"
      role="img"
      aria-label={`${product.name} ${product.unitSize} ${product.packaging}`}
      className={cn("h-full w-auto select-none drop-shadow-sm", className)}
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={shade(accent, 0.18)} />
          <stop offset="45%" stopColor={accent} />
          <stop offset="100%" stopColor={shade(accent, -0.34)} />
        </linearGradient>
        <linearGradient id={`${id}-liquid`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={shade(liquidA, -0.12)} />
          <stop offset="38%" stopColor={liquidA} />
          <stop offset="100%" stopColor={liquidB} />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={bodyPath} />
        </clipPath>
      </defs>

      <ellipse cx="80" cy="216" rx="46" ry="7" fill="#171717" opacity="0.12" />

      {/* Tutup botol */}
      <rect x="65" y="7" width="30" height="15" rx="4.5" fill={shade(capFill, -0.1)} />
      <rect x="67" y="9" width="4" height="11" rx="1.5" fill="#FFFFFF" opacity="0.22" />
      {[74, 80, 86, 92].map((x) => (
        <line key={x} x1={x} y1="10" x2={x} y2="19" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.2" />
      ))}
      {/* Leher */}
      <rect x="70" y="21" width="20" height="19" rx="3" fill={`url(#${id}-liquid)`} opacity="0.95" />
      <rect x="70" y="21" width="5" height="19" fill="#FFFFFF" opacity="0.16" />

      {/* Badan & cairan */}
      <path d={bodyPath} fill={`url(#${id}-liquid)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <rect x={bx} y="58" width={bw} height="18" fill={shade(accent, 0.25)} opacity="0.3" />
        <ellipse cx="80" cy="62" rx={bw * 0.46} ry="7" fill="#FFFFFF" opacity="0.14" />
        <circle cx="68" cy="74" r="3.2" fill="#FFFFFF" fillOpacity="0.26" />
        <circle cx="92" cy="70" r="2.1" fill="#FFFFFF" fillOpacity="0.24" />
        <circle cx="75" cy="84" r="1.6" fill="#FFFFFF" fillOpacity="0.22" />
        <circle cx="96" cy="82" r="1.4" fill="#FFFFFF" fillOpacity="0.2" />
        <circle cx="62" cy="88" r="1.5" fill="#FFFFFF" fillOpacity="0.2" />
        {/* Kilau kaca */}
        <rect x={lx + 4} y="52" width="6.5" height="150" rx="3.5" fill={`url(#${id}-shine)`} opacity="0.85" />
        <rect x={lx + lw - 7} y="58" width="2.6" height="140" rx="1.3" fill="#000000" opacity="0.14" />
      </g>

      {/* Label */}
      <rect x={lx} y="98" width={lw} height="72" rx="4" fill={label.bg} />
      <rect x={lx} y="98" width={lw} height="3" fill={label.line} opacity="0.95" />
      <rect x={lx} y="167" width={lw} height="3" fill={label.line} opacity="0.95" />

      <text
        x="80"
        y={isWater ? 118 : brandText.length > 8 ? 117 : 120}
        textAnchor="middle"
        fill={label.brand}
        fontFamily={isWater ? "Inter, sans-serif" : "Poppins, sans-serif"}
        fontWeight="800"
        fontSize={isWater ? 9.6 : brandText.length > 8 ? 9.6 : 15}
        fontStyle={product.brand === "Coca-Cola" ? "italic" : "normal"}
        letterSpacing={product.brand === "Coca-Cola" ? "-0.2" : "0"}
      >
        {brandText}
      </text>
      <text
        x="80"
        y="130"
        textAnchor="middle"
        fill={label.sub}
        fillOpacity={isWater ? 0.85 : 0.72}
        fontFamily="Inter, sans-serif"
        fontWeight="600"
        fontSize="5.4"
        letterSpacing="0.35"
      >
        {labelSub.toUpperCase()}
      </text>
      <line x1={80 - 15} y1="139" x2={80 + 15} y2="139" stroke={label.line} strokeOpacity="0.45" strokeWidth="1.2" />
      <text x="80" y="152" textAnchor="middle" fill={label.sub} fontFamily="Inter, sans-serif" fontWeight="700" fontSize="10.2">
        {product.unitSize}
      </text>
      <text x="80" y="162" textAnchor="middle" fill={label.sub} fillOpacity="0.55" fontFamily="Inter, sans-serif" fontWeight="600" fontSize="4.8" letterSpacing="0.45">
        {isWater ? "MINERAL WATER" : "READY TO DRINK"}
      </text>

      {/* Dasar botol */}
      <path d={wide ? "M46 194c8 12 60 12 68 0" : "M52 194c8 11 48 11 56 0"} stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.4" fill="none" />
    </svg>
  );
}

/** Latar gradasi lembut untuk kartu produk berdasarkan kategori. */
export function productBackdrop(product: Pick<ProductVisualProduct, "category" | "accent">): string {
  const a = product.accent;
  return `radial-gradient(120% 90% at 50% 8%, ${a}24 0%, ${a}0D 46%, transparent 72%)`;
}
