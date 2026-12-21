import Link from "next/link";
import { cn } from "@/lib/utils";

/** Mark ShelfReady: kotak merah dengan gelombang putih & percikan. */
export function ShelfReadyMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-gradient shadow-lg shadow-brand-red/30",
        className
      )}
    >
      <svg viewBox="0 0 48 48" fill="none" className="h-full w-full" aria-hidden="true">
        <circle cx="31" cy="13" r="3.2" fill="white" fillOpacity="0.35" />
        <circle cx="37" cy="21" r="1.8" fill="white" fillOpacity="0.3" />
        <circle cx="13" cy="17" r="2" fill="white" fillOpacity="0.3" />
        <path d="M0 31c7-5 12-5 19-1s13 4 21-2c3-2.5 6-3.5 8-3v23H0V31Z" fill="white" fillOpacity="0.95" />
        <path d="M0 37c8-4 13-3 20 0s14 3 21-1c3-1.7 5-2 7-1.8V48H0V37Z" fill="white" fillOpacity="0.6" />
        <path d="M12 25c4-6 9-8 14-6" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

interface BrandLogoProps {
  href?: string;
  variant?: "dark" | "light";
  subtitle?: string;
  className?: string;
  compact?: boolean;
}

/** Logo lengkap ShelfReady (mark + nama). */
export function BrandLogo({ href = "/", variant = "dark", subtitle = "Predictive Ordering", className, compact }: BrandLogoProps) {
  const inner = (
    <>
      <ShelfReadyMark className={compact ? "h-10 w-10 rounded-xl" : ""} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-heading text-[19px] font-bold tracking-tight",
            variant === "light" ? "text-white" : "text-brand-ink"
          )}
        >
          ShelfReady
        </span>
        {subtitle ? (
          <span
            className={cn(
              "mt-1 text-[10px] font-semibold uppercase tracking-[0.16em]",
              variant === "light" ? "text-white/70" : "text-neutral-400"
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </>
  );

  if (!href) {
    return <div className={cn("inline-flex items-center gap-3", className)}>{inner}</div>;
  }
  return (
    <Link href={href} className={cn("inline-flex items-center gap-3", className)} aria-label="ShelfReady — Beranda">
      {inner}
    </Link>
  );
}

/** Wordmark bergaya untuk identitas Coca-Cola (teks + pita putih dinamis). */
export function CocaColaWordmark({
  className,
  variant = "light",
  showRibbon = true,
}: {
  className?: string;
  variant?: "light" | "red";
  showRibbon?: boolean;
}) {
  const color = variant === "light" ? "text-white" : "text-brand-red";
  const ribbon = variant === "light" ? "#FFFFFF" : "#F40009";
  return (
    <span className={cn("relative inline-flex flex-col leading-none", className)}>
      <span className={cn("font-heading text-[1em] font-extrabold italic leading-none tracking-[-0.045em]", color)}>
        Coca-Cola
      </span>
      {showRibbon ? (
        <svg viewBox="0 0 220 18" fill="none" className="-mt-[0.12em] h-[0.28em] w-full" aria-hidden="true" preserveAspectRatio="none">
          <path
            d="M4 10C36 2 62 16 98 9c30-6 52-9 84 0 15 4 26 5 34 3-12 5-26 6-42 3-28-5-48-2-78 3-34 6-64-5-92-2-3 0-3-5 0-6Z"
            fill={ribbon}
            fillOpacity="0.95"
          />
          <path d="M118 15c24-5 48-6 76-2" stroke={ribbon} strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      ) : null}
    </span>
  );
}

/** Gelombang putih dekoratif (inspirasi dynamic ribbon). */
export function WaveDivider({ className, flip = false, opacity = 1 }: { className?: string; flip?: boolean; opacity?: number }) {
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 bottom-0", className)} style={{ opacity, transform: flip ? "scaleY(-1)" : undefined }} aria-hidden="true">
      <svg viewBox="0 0 1440 140" preserveAspectRatio="none" className="h-full w-full">
        <path
          d="M0 78C140 30 260 118 420 92c160-26 250-86 400-58 150 28 250 96 400 66 92-18 168-42 220-58v98H0V78Z"
          fill="white"
          fillOpacity="0.14"
        />
        <path
          d="M0 102c150-44 264 22 430 6 170-16 262-62 410-42 154 21 238 68 378 42 86-16 164-34 222-46v78H0v-38Z"
          fill="white"
          fillOpacity="0.22"
        />
        <path
          d="M0 122c150-26 280 14 450 2 170-12 280-40 430-26 152 14 252 44 382 26 72-10 132-20 178-28v44H0v-18Z"
          fill="white"
          fillOpacity="0.95"
        />
      </svg>
    </div>
  );
}

/** Gelembung minuman dekoratif (CSS murni, animasi halus). */
export function Bubbles({ count = 10, className }: { count?: number; className?: string }) {
  const bubbles = Array.from({ length: count }).map((_, i) => {
    const left = (i * 37 + 11) % 100;
    const size = 6 + ((i * 13) % 22);
    const delay = ((i * 7) % 10) * 0.55;
    const duration = 4.2 + ((i * 3) % 5) * 0.7;
    return { left, size, delay, duration, key: i };
  });
  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden="true">
      {bubbles.map((b) => (
        <span
          key={b.key}
          className="absolute bottom-0 rounded-full border border-white/40 bg-white/10"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.size,
            animation: `bubble-rise ${b.duration}s ease-in ${b.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}
