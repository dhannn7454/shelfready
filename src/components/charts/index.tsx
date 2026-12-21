"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { STATUS_META, type OrderStatus } from "@/lib/constants";
import { shortDateLabel } from "@/lib/date";
import { formatCompact, formatNumber, formatPercentValue, statusLabel } from "@/lib/format";

// ─────────────────────────────────────────────────────────────────────────────
// Tooltip kustom
// ─────────────────────────────────────────────────────────────────────────────
interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  fill?: string;
  payload?: Record<string, unknown>;
}

export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  formatter?: (value: number, name: string, entry: TooltipEntry) => string;
  labelFormatter?: (label: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-black/5 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur">
      <p className="mb-1.5 font-heading text-xs font-semibold text-brand-ink">
        {labelFormatter ? labelFormatter(String(label ?? "")) : label}
      </p>
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const name = String(entry.name ?? "");
          const value = Number(entry.value ?? 0);
          return (
            <div key={idx} className="flex items-center justify-between gap-5 text-xs">
              <span className="flex items-center gap-1.5 text-neutral-500">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color ?? entry.fill ?? "#F40009" }} />
                {name}
              </span>
              <span className="font-semibold text-brand-ink">
                {formatter ? formatter(value, name, entry) : formatNumber(value)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const AXIS_TICK = { fontSize: 11, fill: "#737373" };

// ─────────────────────────────────────────────────────────────────────────────
// Retailer — grafik penjualan mingguan
// ─────────────────────────────────────────────────────────────────────────────
export function WeeklySalesChart({ data, height = 230 }: { data: Array<{ label: string; qty: number; date: string }>; height?: number }) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="weeklySalesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F40009" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#F40009" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} dy={8} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} allowDecimals={false} />
          <Tooltip
            cursor={{ stroke: "#F40009", strokeOpacity: 0.2, strokeWidth: 2 }}
            content={<ChartTooltip formatter={(v) => `${formatNumber(v)} unit`} labelFormatter={(l) => `Penjualan ${l}`} />}
          />
          <Area
            type="monotone"
            dataKey="qty"
            name="Unit terjual"
            stroke="#F40009"
            strokeWidth={2.5}
            fill="url(#weeklySalesFill)"
            dot={{ r: 3, fill: "#FFFFFF", stroke: "#F40009", strokeWidth: 2 }}
            activeDot={{ r: 5, fill: "#F40009", stroke: "#FFFFFF", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Retailer — histori penjualan & stok satu produk
// ─────────────────────────────────────────────────────────────────────────────
export function ProductHistoryChart({
  data,
  height = 260,
}: {
  data: Array<{ label: string; qtySold: number; stockEnd: number }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 0, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="historySalesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F40009" stopOpacity={0.26} />
              <stop offset="100%" stopColor="#F40009" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} dy={8} minTickGap={20} />
          <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} allowDecimals={false} />
          <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} allowDecimals={false} />
          <Tooltip
            cursor={{ stroke: "#F40009", strokeOpacity: 0.2 }}
            content={
              <ChartTooltip
                formatter={(v) => `${formatNumber(v)} unit`}
                labelFormatter={(l) => `Tanggal ${l}`}
              />
            }
          />
          <Area yAxisId="left" type="monotone" dataKey="qtySold" name="Terjual" stroke="#F40009" strokeWidth={2.3} fill="url(#historySalesFill)" dot={false} activeDot={{ r: 4 }} />
          <Line yAxisId="right" type="monotone" dataKey="stockEnd" name="Sisa stok" stroke="#171717" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 3.5 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin — volume pesanan per minggu
// ─────────────────────────────────────────────────────────────────────────────
export function AdminVolumeChart({
  data,
  height = 280,
}: {
  data: Array<{ label: string; orders: number; units: number }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 0, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="volumeBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F40009" />
              <stop offset="100%" stopColor="#B90009" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} dy={8} />
          <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} allowDecimals={false} />
          <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={AXIS_TICK} width={46} tickFormatter={(v) => formatCompact(Number(v))} />
          <Tooltip
            cursor={{ fill: "rgba(244,0,9,0.04)" }}
            content={
              <ChartTooltip
                formatter={(v, name) => (name === "Unit" ? `${formatNumber(v)} unit` : `${formatNumber(v)} pesanan`)}
                labelFormatter={(l) => `Minggu mulai ${l}`}
              />
            }
          />
          <Bar yAxisId="left" dataKey="orders" name="Pesanan" fill="url(#volumeBar)" radius={[8, 8, 0, 0]} barSize={26} />
          <Line yAxisId="right" type="monotone" dataKey="units" name="Unit" stroke="#171717" strokeWidth={2.2} dot={{ r: 3, fill: "#171717" }} activeDot={{ r: 5 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Manajer — tren pesanan
// ─────────────────────────────────────────────────────────────────────────────
export function OrderTrendChart({
  data,
  height = 300,
}: {
  data: Array<{ label: string; orders: number; units: number; value: number }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} dy={8} minTickGap={16} />
          <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_TICK} width={42} allowDecimals={false} />
          <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={AXIS_TICK} width={46} tickFormatter={(v) => formatCompact(Number(v))} />
          <Tooltip
            cursor={{ stroke: "#F40009", strokeOpacity: 0.25, strokeWidth: 1.5 }}
            content={
              <ChartTooltip
                formatter={(v, name) => {
                  if (name === "Unit") return `${formatNumber(v)} unit`;
                  if (name === "Nilai") return `Rp${formatNumber(v)}`;
                  return `${formatNumber(v)} pesanan`;
                }}
              />
            }
          />
          <Line yAxisId="left" type="monotone" dataKey="orders" name="Pesanan" stroke="#F40009" strokeWidth={2.6} dot={{ r: 3, fill: "#FFFFFF", stroke: "#F40009", strokeWidth: 2 }} activeDot={{ r: 5 }} />
          <Line yAxisId="right" type="monotone" dataKey="units" name="Unit" stroke="#171717" strokeWidth={2.2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Manajer — penjualan per produk (bar horizontal)
// ─────────────────────────────────────────────────────────────────────────────
/** Tick kategori satu baris (tidak terpotong ke beberapa baris) untuk bar chart horizontal. */
function CategoryTick({
  x,
  y,
  payload,
  maxChars = 28,
  fontSize = 10.5,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
  maxChars?: number;
  fontSize?: number;
}) {
  const full = String(payload?.value ?? "");
  const label = full.length > maxChars ? `${full.slice(0, maxChars - 1)}…` : full;
  return (
    <text x={Number(x) - 4} y={Number(y) + 3.5} textAnchor="end" fill="#525252" fontSize={fontSize}>
      {label}
    </text>
  );
}

export function ProductSalesChart({
  data,
  height = 320,
}: {
  data: Array<{ label: string; qtySold: number; accent: string }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 46, left: 0, bottom: 0 }} barCategoryGap="26%">
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" width={164} tickLine={false} axisLine={false} tick={<CategoryTick maxChars={27} />} interval={0} />
          <Tooltip cursor={{ fill: "rgba(23,23,23,0.035)" }} content={<ChartTooltip formatter={(v) => `${formatNumber(v)} unit terjual`} />} />
          <Bar dataKey="qtySold" name="Unit terjual" radius={[0, 8, 8, 0]} barSize={16} isAnimationActive={false}>
            {data.map((entry, index) => (
              <Cell key={index} fill={entry.accent} fillOpacity={0.9} />
            ))}
            <LabelList dataKey="qtySold" position="right" formatter={(v: unknown) => formatCompact(Number(v))} style={{ fontSize: 11, fill: "#525252", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Manajer — donut distribusi status
// ─────────────────────────────────────────────────────────────────────────────
export function StatusDonutChart({
  data,
  height = 230,
}: {
  data: Array<{ status: string; count: number }>;
  height?: number;
}) {
  const total = data.reduce((s, d) => s + d.count, 0);
  const chartData = data.map((d) => ({
    ...d,
    name: statusLabel(d.status),
    fill: STATUS_META[d.status as OrderStatus]?.color ?? "#A3A3A3",
  }));
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-2">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<ChartTooltip formatter={(v) => `${formatNumber(v)} pesanan`} />} />
            <Pie data={chartData} dataKey="count" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={2.5} stroke="none" startAngle={90} endAngle={-270}>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={entry.fill} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-heading text-[26px] font-bold leading-none text-brand-ink">{formatNumber(total)}</span>
          <span className="mt-1 text-[11px] text-neutral-400">total pesanan</span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-1">
        {chartData.map((d) => (
          <li key={d.status} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2 text-neutral-500">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: d.fill }} />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="shrink-0 font-semibold text-brand-ink">
              {formatNumber(d.count)}
              <span className="ml-1.5 font-normal text-neutral-400">{total > 0 ? `${formatNumber((d.count / total) * 100, 0)}%` : "0%"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Manajer — tren stockout & overstock
// ─────────────────────────────────────────────────────────────────────────────
export function StockoutTrendChart({
  data,
  height = 300,
}: {
  data: Array<{ label: string; stockoutPct: number | null; overstockPct: number | null }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 6, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="stockoutFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F40009" stopOpacity={0.26} />
              <stop offset="100%" stopColor="#F40009" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="overstockFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D97706" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#D97706" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} dy={8} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={48} tickFormatter={(v) => `${formatNumber(Number(v), 0)}%`} />
          <Tooltip content={<ChartTooltip formatter={(v) => formatPercentValue(v, 2)} />} />
          <Area type="monotone" dataKey="overstockPct" name="Overstock" stroke="#D97706" strokeWidth={2.2} fill="url(#overstockFill)" dot={false} connectNulls />
          <Area type="monotone" dataKey="stockoutPct" name="Stockout" stroke="#F40009" strokeWidth={2.4} fill="url(#stockoutFill)" dot={{ r: 2.5, fill: "#FFFFFF", stroke: "#F40009", strokeWidth: 1.8 }} connectNulls />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Perbandingan baseline vs AI (MAPE)
// ─────────────────────────────────────────────────────────────────────────────
export function ModelComparisonChart({
  aiMape,
  baselineMape,
  height = 260,
}: {
  aiMape: number | null;
  baselineMape: number | null;
  height?: number;
}) {
  const data = [
    { name: "Baseline MA 4 minggu", mape: baselineMape ?? 0, fill: "#A3A3A3" },
    { name: "Model AI ShelfReady", mape: aiMape ?? 0, fill: "#F40009" },
  ];
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 28, right: 16, left: 0, bottom: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#525252" }} dy={8} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} tickFormatter={(v) => `${formatNumber(Number(v), 0)}%`} />
          <Tooltip cursor={{ fill: "rgba(23,23,23,0.03)" }} content={<ChartTooltip formatter={(v) => formatPercentValue(v, 2)} />} />
          <Bar dataKey="mape" name="MAPE" radius={[10, 10, 0, 0]} barSize={54} isAnimationActive={false}>
            {data.map((entry, index) => (
              <Cell key={index} fill={entry.fill} />
            ))}
            <LabelList dataKey="mape" position="top" formatter={(v: unknown) => formatPercentValue(Number(v), 2)} style={{ fontSize: 12, fill: "#171717", fontWeight: 700 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Halaman Evaluasi Model — prediksi vs aktual
// ─────────────────────────────────────────────────────────────────────────────
export function ModelCurveChart({
  data,
  height = 330,
}: {
  data: Array<{ date: string; actual: number; predicted: number; baseline: number }>;
  height?: number;
}) {
  const chartData = data.map((d) => ({ ...d, label: shortDateLabel(d.date) }));
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} dy={8} minTickGap={24} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "#737373" }} width={56} tickFormatter={(v) => formatCompact(Number(v))} />
          <Tooltip
            content={
              <ChartTooltip
                formatter={(v) => `${formatNumber(v)} unit`}
                labelFormatter={(l) => `Tanggal prediksi ${l}`}
              />
            }
          />
          <Line type="monotone" dataKey="actual" name="Aktual" stroke="#171717" strokeWidth={2.4} dot={false} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="predicted" name="Prediksi AI" stroke="#F40009" strokeWidth={2.4} dot={false} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="baseline" name="Baseline MA4" stroke="#A3A3A3" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 3 }} />
          <ReferenceLine y={0} stroke="#E5E5E5" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Halaman Evaluasi Model — pentingnya fitur
// ─────────────────────────────────────────────────────────────────────────────
export const FEATURE_LABELS: Record<string, string> = {
  lag_1: "Penjualan hari terakhir (lag 1)",
  lag_7: "Penjualan 7 hari lalu (lag 7)",
  lag_14: "Penjualan 14 hari lalu (lag 14)",
  ma_7: "Rata-rata 7 hari",
  ma_28: "Rata-rata 28 hari",
  trend_ratio: "Rasio tren (MA7 / MA28)",
  stock_ratio: "Rasio stok terhadap penjualan",
  promo_last7: "Hari promo (7 hari terakhir)",
  promo_today: "Promo hari ini",
  dow_target: "Hari dalam minggu (target)",
  is_weekend_target: "Menjelang akhir pekan",
  month_target: "Bulan (target)",
  is_month_end_target: "Akhir bulan (target)",
  holiday_count_next7: "Jumlah hari libur 7 hari ke depan",
  max_holiday_weight_next7: "Bobot libur/Lebaran tertinggi",
  is_lebaran_next7: "Periode Lebaran 7 hari ke depan",
  month_end_days_next7: "Jumlah hari akhir bulan (25–31)",
  payday_uplift_next7: "Efek siklus gajian",
  units_per_case: "Isi per kemasan",
  type_warung: "Tipe retailer: warung",
  type_minimarket: "Tipe retailer: minimarket",
  type_restoran: "Tipe retailer: restoran",
  cat_cola: "Kategori: cola",
  cat_sprite: "Kategori: sprite",
  cat_fanta: "Kategori: fanta",
  cat_water: "Kategori: air mineral",
};

export function FeatureImportanceChart({
  data,
  height = 330,
}: {
  data: Array<{ feature: string; importance: number }>;
  height?: number;
}) {
  const chartData = data.map((d) => ({
    label: FEATURE_LABELS[d.feature] ?? d.feature,
    importance: Number((d.importance * 100).toFixed(2)),
  }));
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} layout="vertical" margin={{ top: 2, right: 44, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" width={200} tickLine={false} axisLine={false} tick={<CategoryTick maxChars={34} fontSize={10} />} interval={0} />
          <Tooltip cursor={{ fill: "rgba(23,23,23,0.035)" }} content={<ChartTooltip formatter={(v) => `${formatNumber(v, 2)}% kontribusi`} />} />
          <Bar dataKey="importance" name="Kontribusi" fill="#F40009" fillOpacity={0.88} radius={[0, 7, 7, 0]} barSize={12} isAnimationActive={false}>
            <LabelList dataKey="importance" position="right" formatter={(v: unknown) => `${formatNumber(Number(v), 1)}%`} style={{ fontSize: 10.5, fill: "#525252", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
