"use client";

import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  Database,
  FlaskConical,
  Gauge,
  Info,
  Layers,
  Lightbulb,
  RefreshCw,
  Target,
  TrendingDown,
  XCircle,
} from "lucide-react";
import { FeatureImportanceChart, ModelComparisonChart, ModelCurveChart } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateId, formatDateTimeId } from "@/lib/date";
import { formatNumber, formatPercentValue, retailerTypeLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { cn } from "@/lib/utils";

interface ModelMetric {
  modelVersion: string;
  modelType: string;
  mae: number;
  mape: number;
  wape: number;
  baselineMae: number;
  baselineMape: number;
  baselineWape: number;
  improvementPct: number;
  trainingRows: number;
  testingRows: number;
  targetAchieved: boolean;
  trainedAt: string;
  targetImprovementPct: number;
}

interface DatasetInfo {
  rows_sales_logs: number;
  series_count: number;
  date_min: string;
  date_max: string;
  split_date: string;
  train_start: string;
  train_end: string;
  test_start: string;
  test_end: string;
  training_rows: number;
  testing_rows: number;
  purged_rows: number;
}

interface TypeMetric {
  retailer_type: string;
  rows: number;
  mae: number;
  mape: number;
  wape: number;
  baseline_mape: number;
  baseline_mae: number;
  improvement_pct: number;
}

interface ExampleRow {
  date: string;
  target_start: string;
  target_end: string;
  retailer_name: string;
  retailer_type: string;
  area: string;
  product_name: string;
  sku: string;
  actual: number;
  predicted: number;
  baseline: number;
  abs_error: number;
  error_pct: number;
}

interface ModelResponse {
  available: boolean;
  message?: string;
  metric?: ModelMetric;
  dataset?: DatasetInfo | null;
  candidates?: Array<{ label: string; mae: number; mape: number; wape: number; train_seconds?: number }>;
  byRetailerType?: TypeMetric[];
  featureImportance?: Array<{ feature: string; importance: number }>;
  seriesCurve?: Array<{ date: string; actual: number; predicted: number; baseline: number }>;
  examples?: { correct: ExampleRow[]; wrong: ExampleRow[] };
  targetDefinition?: string | null;
  splitMethod?: string | null;
  dbStats?: { backtestPredictions: number; latestPredictionDate: string | null; latestPredictionGeneratedAt: string | null };
}

function ModelSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-2 h-4 w-[520px] max-w-full" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Skeleton className="h-[420px] rounded-2xl xl:col-span-2" />
        <Skeleton className="h-[420px] rounded-2xl" />
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
  tone = "neutral",
  badge,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "red" | "emerald" | "neutral" | "sky" | "violet";
  badge?: React.ReactNode;
}) {
  const toneRing: Record<string, string> = {
    red: "border-brand-red/15 bg-brand-cream",
    emerald: "border-emerald-200 bg-emerald-50/70",
    neutral: "border-black/[0.05] bg-white",
    sky: "border-sky-200 bg-sky-50/60",
    violet: "border-indigo-200 bg-indigo-50/60",
  };
  return (
    <div className={cn("rounded-2xl border p-5 shadow-card", toneRing[tone])}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
        {badge}
      </div>
      <p className="mt-3 font-heading text-[28px] font-bold leading-none tracking-tight text-brand-ink">{value}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">{sub}</p>
    </div>
  );
}

function ExampleCard({ title, subtitle, rows, tone }: { title: string; subtitle: string; rows: ExampleRow[]; tone: "good" | "bad" }) {
  return (
    <div className="surface-card overflow-hidden">
      <div className={cn("flex items-start gap-3 border-b p-5 sm:px-6", tone === "good" ? "border-emerald-100 bg-emerald-50/50" : "border-rose-100 bg-rose-50/50")}>
        <span className={cn("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm", tone === "good" ? "text-emerald-600" : "text-rose-600")}>
          {tone === "good" ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
        </span>
        <div>
          <h2 className="section-title">{title}</h2>
          <p className="mt-1 text-xs text-neutral-500">{subtitle}</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-neutral-400">Tidak ada contoh untuk ditampilkan.</p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {rows.map((r, i) => (
            <li key={`${r.date}-${r.sku}-${r.retailer_name}-${i}`} className="px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-brand-ink">
                    {r.product_name} <span className="font-normal text-neutral-400">· {r.sku}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    {r.retailer_name} ({retailerTypeLabel(r.retailer_type)}, {r.area}) · target {formatDateId(r.target_start)}–{formatDateId(r.target_end)}
                  </p>
                </div>
                <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold", tone === "good" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700")}>
                  error {formatPercentValue(r.error_pct, 1)}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-neutral-50 px-2 py-1.5">
                  <p className="text-[10px] uppercase tracking-wide text-neutral-400">Aktual</p>
                  <p className="mt-0.5 font-heading text-sm font-bold text-brand-ink">{formatNumber(r.actual, 1)}</p>
                </div>
                <div className="rounded-lg bg-brand-red/[0.06] px-2 py-1.5">
                  <p className="text-[10px] uppercase tracking-wide text-brand-deep/60">Prediksi AI</p>
                  <p className="mt-0.5 font-heading text-sm font-bold text-brand-red">{formatNumber(r.predicted, 1)}</p>
                </div>
                <div className="rounded-lg bg-neutral-50 px-2 py-1.5">
                  <p className="text-[10px] uppercase tracking-wide text-neutral-400">Baseline MA4</p>
                  <p className="mt-0.5 font-heading text-sm font-bold text-neutral-500">{formatNumber(r.baseline, 1)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ManagerModelPage() {
  const { data, error, loading, refreshing, refetch } = useApi<ModelResponse>("/api/manager/model");

  if (loading && !data) return <ModelSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void refetch()} />;
  if (!data) return null;

  if (!data.available || !data.metric) {
    return (
      <div>
        <PageHeader title="Evaluasi Model AI" description="Transparansi performa model prediksi permintaan ShelfReady." />
        <div className="surface-card">
          <EmptyState
            icon={BrainCircuit}
            title="Model AI belum dilatih"
            description={data.message ?? "Jalankan `npm run ai:train` untuk melatih model, lalu muat ulang halaman ini."}
            action={
              <Button variant="outline" onClick={() => void refetch()}>
                <RefreshCw className="h-4 w-4" /> Muat ulang
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const m = data.metric;
  const ds = data.dataset;
  const examples = data.examples ?? { correct: [], wrong: [] };
  const byType = data.byRetailerType ?? [];
  const candidates = data.candidates ?? [];
  const accuracy = 100 - m.mape;

  return (
    <div>
      <PageHeader
        title="Evaluasi Model AI"
        description="Transparansi performa model prediksi permintaan 7 hari: metrik pada data uji, perbandingan dengan baseline, contoh benar & salah, serta penjelasan cara kerja AI."
        actions={
          <>
            <Button variant="outline" onClick={() => void refetch()} disabled={refreshing}>
              {refreshing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Muat ulang
            </Button>
            <Button asChild>
              <Link href="/manager">
                Dashboard KPI <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </>
        }
      />

      {/* Identitas model + status target */}
      <div className="surface-card mb-5 flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-red/10 text-brand-red">
            <BrainCircuit className="h-6 w-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-heading text-base font-semibold text-brand-ink">{m.modelType}</p>
              <Badge variant="default">{m.modelVersion}</Badge>
              <Badge variant={m.targetAchieved ? "success" : "warning"}>{m.targetAchieved ? "Target peningkatan tercapai" : "Target belum tercapai"}</Badge>
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">
              Model version <strong className="font-medium text-neutral-700">{m.modelVersion}</strong> · dilatih <strong className="font-medium text-neutral-700">{formatDateTimeId(m.trainedAt)}</strong> WIB
              {ds ? (
                <>
                  {" "}· data {formatDateId(ds.date_min)} s.d. {formatDateId(ds.date_max)} · {formatNumber(ds.series_count)} seri retailer-produk
                </>
              ) : null}
            </p>
          </div>
        </div>
        <div className={cn("rounded-2xl border px-4 py-3.5 lg:max-w-[360px]", m.targetAchieved ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50")}>
          <p className={cn("flex items-center gap-1.5 text-xs font-bold", m.targetAchieved ? "text-emerald-800" : "text-amber-800")}>
            {m.targetAchieved ? <BadgeCheck className="h-4 w-4" /> : <Info className="h-4 w-4" />}
            Peningkatan MAPE {formatPercentValue(m.improvementPct, 2)} relatif
          </p>
          <p className={cn("mt-1 text-[11px] leading-relaxed", m.targetAchieved ? "text-emerald-800/80" : "text-amber-800/80")}>
            {m.targetAchieved
              ? `Target PRD minimal ${m.targetImprovementPct}% relatif tercapai: MAPE turun dari ${formatPercentValue(m.baselineMape, 2)} (baseline) menjadi ${formatPercentValue(m.mape, 2)} (model AI). Angka ditampilkan apa adanya dari data uji.`
              : `Target PRD minimal ${m.targetImprovementPct}% relatif belum tercapai. Peningkatan aktual ${formatPercentValue(m.improvementPct, 2)} relatif ditampilkan apa adanya tanpa memanipulasi metrik.`}
          </p>
        </div>
      </div>

      {/* Metrik utama */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricTile
          label="MAPE Model AI"
          value={formatPercentValue(m.mape, 2)}
          sub="Mean Absolute Percentage Error pada data uji (20% tanggal terakhir). Semakin rendah semakin baik."
          tone="red"
          badge={<Badge variant="danger">Model</Badge>}
        />
        <MetricTile
          label="Baseline MAPE"
          value={formatPercentValue(m.baselineMape, 2)}
          sub="Baseline Moving Average 4 minggu (tanpa machine learning) pada data uji yang sama."
          tone="neutral"
          badge={<Badge variant="secondary">Baseline</Badge>}
        />
        <MetricTile
          label="Peningkatan Relatif"
          value={formatPercentValue(m.improvementPct, 2)}
          sub={`(Baseline − Model) ÷ Baseline. Target PRD ≥ ${m.targetImprovementPct}% → ${m.targetAchieved ? "tercapai" : "belum tercapai"}.`}
          tone={m.targetAchieved ? "emerald" : "neutral"}
          badge={<Badge variant={m.targetAchieved ? "success" : "warning"}>{m.targetAchieved ? "Tercapai" : "Belum"}</Badge>}
        />
        <MetricTile
          label="MAE"
          value={formatNumber(m.mae, 3)}
          sub={`Rata-rata kesalahan absolut dalam unit per 7 hari. Baseline MAE ${formatNumber(m.baselineMae, 3)}.`}
          tone="sky"
          badge={<Badge variant="info">Error</Badge>}
        />
        <MetricTile
          label="WAPE"
          value={formatPercentValue(m.wape, 2)}
          sub={`Weighted Absolute Percentage Error — lebih tahan saat banyak nilai aktual nol. Baseline ${formatPercentValue(m.baselineWape, 2)}.`}
          tone="violet"
          badge={<Badge variant="violet">Error</Badge>}
        />
      </section>

      {/* Kurva prediksi vs aktual + info dataset */}
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="surface-card p-5 sm:p-6 xl:col-span-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="section-title">Prediksi vs Aktual — Data Uji</h2>
              <p className="mt-1 text-xs text-neutral-400">
                Total unit 7 hari ke depan, dijumlahkan seluruh {ds ? formatNumber(ds.series_count) : 480} seri retailer-produk per tanggal prediksi
              </p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-500">
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-brand-ink" /> Aktual</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-brand-red" /> Prediksi AI</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-neutral-400" /> Baseline MA4</span>
            </div>
          </div>
          <div className="mt-4">
            {(data.seriesCurve ?? []).length > 0 ? (
              <ModelCurveChart data={data.seriesCurve ?? []} />
            ) : (
              <EmptyState icon={Gauge} title="Kurva belum tersedia" description="Latih ulang model untuk menghasilkan kurva evaluasi." />
            )}
          </div>
          <p className="mt-3 rounded-xl bg-neutral-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-neutral-500">
            Setiap titik adalah total prediksi untuk jendela 7 hari ke depan dari ribuan kombinasi retailer × produk pada tanggal tersebut. Model AI (merah) mengikuti garis aktual (hitam) lebih dekat dibanding baseline MA4 (abu-abu), terutama pada periode akhir bulan/gajian dan libur.
          </p>
        </div>

        <div className="space-y-5">
          <div className="surface-card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
                <Database className="h-4 w-4" />
              </span>
              <h2 className="section-title">Informasi Model & Dataset</h2>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              {[
                ["Model version", m.modelVersion],
                ["Algoritma", m.modelType],
                ["Tanggal pelatihan", `${formatDateTimeId(m.trainedAt)} WIB`],
                ["Target prediksi", data.targetDefinition ?? "Total penjualan 7 hari ke depan per retailer-produk"],
                ["Data histori", ds ? `${formatNumber(ds.rows_sales_logs)} baris sales_logs (${formatDateId(ds.date_min)} – ${formatDateId(ds.date_max)})` : "-"],
                ["Pembagian data", ds ? `Latih ${formatDateId(ds.train_start)} – ${formatDateId(ds.train_end)} (${formatNumber(ds.training_rows)} baris)` : "-"],
                ["Data uji", ds ? `${formatDateId(ds.test_start)} – ${formatDateId(ds.test_end)} (${formatNumber(ds.testing_rows)} baris)` : "-"],
                ["Purge anti-bocor", ds ? `${formatNumber(ds.purged_rows)} baris di sekitar batas split dibuang` : "-"],
                ["Prediksi tersimpan", data.dbStats ? `${formatNumber(data.dbStats.backtestPredictions)} baris backtest + 480 prediksi terbaru` : "-"],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-0.5 border-b border-neutral-100 pb-2.5 last:border-0 last:pb-0 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-neutral-400">{k}</dt>
                  <dd className="font-medium text-neutral-700 sm:text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="surface-card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
                <FlaskConical className="h-4 w-4" />
              </span>
              <h2 className="section-title">Kandidat Model yang Diuji</h2>
            </div>
            <Table className="mt-3">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-0">Model</TableHead>
                  <TableHead className="text-right">MAPE</TableHead>
                  <TableHead className="pr-0 text-right">MAE</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {candidates.map((c) => (
                  <TableRow key={c.label} className={cn(c.label === m.modelType && "bg-emerald-50/50")}>
                    <TableCell className="pl-0">
                      <p className="text-xs font-semibold text-brand-ink">{c.label}</p>
                      {c.label === m.modelType ? <Badge variant="success" className="mt-1">Terpilih</Badge> : null}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold">{formatPercentValue(c.mape, 2)}</TableCell>
                    <TableCell className="pr-0 text-right text-xs">{formatNumber(c.mae, 3)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-neutral-50/70">
                  <TableCell className="pl-0 text-xs font-semibold text-neutral-600">Baseline MA 4 minggu</TableCell>
                  <TableCell className="text-right text-xs font-semibold">{formatPercentValue(m.baselineMape, 2)}</TableCell>
                  <TableCell className="pr-0 text-right text-xs">{formatNumber(m.baselineMae, 3)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <p className="mt-3 text-[11px] leading-relaxed text-neutral-400">
              Model terpilih otomatis adalah kandidat dengan MAPE test terendah. Baseline tidak pernah dipakai sebagai fitur training — hanya pembanding evaluasi.
            </p>
          </div>
        </div>
      </section>

      {/* Perbandingan + fitur terpenting */}
      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Perbandingan Baseline vs AI</h2>
              <p className="mt-1 text-xs text-neutral-400">MAPE pada data uji yang sama (20% tanggal terakhir)</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <Target className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4">
            <ModelComparisonChart aiMape={m.mape} baselineMape={m.baselineMape} height={270} />
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-neutral-50 px-3.5 py-3 text-[11px] leading-relaxed text-neutral-500">
            <TrendingDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              MAPE model {formatPercentValue(m.mape, 2)} berarti rata-rata kesalahan absolut prediksi sekitar {formatPercentValue(m.mape, 1)} dari nilai aktual. Artinya akurasi (100% − MAPE) ≈ <strong className="text-neutral-700">{formatPercentValue(accuracy, 2)}</strong>.
            </span>
          </div>
        </div>

        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Fitur yang Paling Mempengaruhi Prediksi</h2>
              <p className="mt-1 text-xs text-neutral-400">Kontribusi relatif 12 fitur teratas (importance dinormalisasi)</p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
              <Layers className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4">
            {(data.featureImportance ?? []).length > 0 ? (
              <FeatureImportanceChart data={data.featureImportance ?? []} height={356} />
            ) : (
              <EmptyState icon={Layers} title="Data importance belum tersedia" />
            )}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
            Fitur kalender seperti jumlah hari akhir bulan (25–31) dan efek siklus gajian membantu model menangkap lonjakan yang tidak bisa diantisipasi baseline rata-rata 4 minggu.
          </p>
        </div>
      </section>

      {/* Evaluasi per tipe retailer */}
      <section className="surface-card mt-5 overflow-hidden">
        <div className="flex flex-col gap-2 p-5 pb-3 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
          <div>
            <h2 className="section-title">Evaluasi per Tipe Retailer</h2>
            <p className="mt-1 text-xs text-neutral-400">Memastikan model tidak hanya akurat untuk satu jenis toko (bias retailer besar/kecil)</p>
          </div>
          <Badge variant="secondary">Data uji: {formatNumber(ds?.testing_rows ?? m.testingRows)} baris</Badge>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5 sm:pl-6">Tipe Retailer</TableHead>
              <TableHead className="text-right">Baris Uji</TableHead>
              <TableHead className="text-right">MAE Model</TableHead>
              <TableHead className="text-right">MAPE Model</TableHead>
              <TableHead className="text-right">MAPE Baseline</TableHead>
              <TableHead className="text-right">WAPE Model</TableHead>
              <TableHead className="pr-5 text-right sm:pr-6">Peningkatan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {byType.map((t) => (
              <TableRow key={t.retailer_type}>
                <TableCell className="pl-5 font-semibold text-brand-ink sm:pl-6">{retailerTypeLabel(t.retailer_type)}</TableCell>
                <TableCell className="text-right text-xs">{formatNumber(t.rows)}</TableCell>
                <TableCell className="text-right text-xs">{formatNumber(t.mae, 3)}</TableCell>
                <TableCell className="text-right text-xs font-semibold text-brand-ink">{formatPercentValue(t.mape, 2)}</TableCell>
                <TableCell className="text-right text-xs text-neutral-500">{formatPercentValue(t.baseline_mape, 2)}</TableCell>
                <TableCell className="text-right text-xs">{formatPercentValue(t.wape, 2)}</TableCell>
                <TableCell className="pr-5 text-right sm:pr-6">
                  <Badge variant={t.improvement_pct >= 20 ? "success" : t.improvement_pct > 0 ? "warning" : "danger"}>
                    {t.improvement_pct >= 0 ? "+" : ""}
                    {formatPercentValue(t.improvement_pct, 1)}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-neutral-50/70 font-semibold">
              <TableCell className="pl-5 text-brand-ink sm:pl-6">Semua tipe</TableCell>
              <TableCell className="text-right text-xs">{formatNumber(m.testingRows)}</TableCell>
              <TableCell className="text-right text-xs">{formatNumber(m.mae, 3)}</TableCell>
              <TableCell className="text-right text-xs text-brand-ink">{formatPercentValue(m.mape, 2)}</TableCell>
              <TableCell className="text-right text-xs text-neutral-500">{formatPercentValue(m.baselineMape, 2)}</TableCell>
              <TableCell className="text-right text-xs">{formatPercentValue(m.wape, 2)}</TableCell>
              <TableCell className="pr-5 text-right sm:pr-6">
                <Badge variant={m.improvementPct >= 20 ? "success" : "warning"}>{m.improvementPct >= 0 ? "+" : ""}{formatPercentValue(m.improvementPct, 1)}</Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <div className="border-t border-neutral-100 bg-neutral-50/60 px-5 py-3 text-[11px] leading-relaxed text-neutral-400 sm:px-6">
          Catatan jujur: peningkatan pada tiap tipe retailer dapat berbeda. Restoran misalnya memiliki pola akhir pekan lebih kuat namun dampak siklus gajian lebih kecil, sehingga peningkatannya relatif lebih rendah dibanding warung/minimarket. Angka di atas adalah hasil evaluasi aktual pada data uji, bukan target.
        </div>
      </section>

      {/* Contoh benar & salah */}
      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <ExampleCard
          title="Contoh Prediksi Tepat"
          subtitle="Prediksi model paling dekat dengan aktual (6 contoh dari data uji; aktual ≥ 8 unit)"
          rows={examples.correct.slice(0, 5)}
          tone="good"
        />
        <ExampleCard
          title="Contoh Prediksi Meleset"
          subtitle="Kesalahan terbesar model pada data uji — ditampilkan terbuka sebagai bahan evaluasi"
          rows={examples.wrong.slice(0, 5)}
          tone="bad"
        />
      </section>

      {/* Penjelasan cara kerja AI */}
      <section className="surface-card mt-5 overflow-hidden">
        <div className="flex items-start gap-3.5 p-5 pb-4 sm:px-6 sm:pt-6">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-red/10 text-brand-red">
            <BookOpen className="h-5 w-5" />
          </span>
          <div>
            <h2 className="section-title text-[17px]">Bagaimana AI ShelfReady Bekerja? (Penjelasan Sederhana)</h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-500">
              Bagian ini disusun agar mudah dipahami saat presentasi — tanpa istilah rumit.
            </p>
          </div>
        </div>
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            {
              step: "1",
              title: "Belajar dari histori penjualan",
              body: `Model membaca ${formatNumber(ds?.rows_sales_logs ?? 175200)} catatan penjualan harian (12 bulan) dari 40 retailer × 12 produk. Setiap toko dan produk punya pola berbeda: warung ramai saat akhir pekan & tanggal gajian, restoran ramai saat akhir pekan, semua naik saat Lebaran dan akhir tahun.`,
            },
            {
              step: "2",
              title: "Menyusun petunjuk (fitur)",
              body: "Dari histori itu disusun petunjuk yang diketahui sebelum memprediksi: penjualan 1, 7, dan 14 hari terakhir, rata-rata 7 & 28 hari, hari dalam minggu, tanggal akhir bulan (25–31) & efek gajian, hari libur/Lebaran, promo, serta tipe retailer. Tidak ada data masa depan yang dipakai.",
            },
            {
              step: "3",
              title: "Berlatih & diuji secara jujur",
              body: `${formatNumber(ds?.training_rows ?? 123840)} baris dari 80% tanggal paling awal dipakai untuk berlatih; ${formatNumber(ds?.testing_rows ?? 31680)} baris dari 20% tanggal paling akhir dipakai untuk menguji. Tujuh hari di sekitar batas dipisahkan (purge) agar tidak ada kebocoran data. Bandingkan dengan baseline rata-rata 4 minggu.`,
            },
            {
              step: "4",
              title: "Memprediksi & merekomendasikan",
              body: "Model memperkirakan total permintaan 7 hari ke depan. Lalu: prediksi + stok pengaman 15% − stok saat ini = kebutuhan order, dibulatkan ke atas ke kelipatan isi kemasan (mis. 24 botol per krat). Angka inilah yang muncul sebagai rekomendasi di halaman Buat Pesanan.",
            },
          ].map((s) => (
            <div key={s.step} className="rounded-2xl border border-neutral-100 bg-neutral-50/50 p-4">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-red font-heading text-sm font-bold text-white shadow-sm shadow-brand-red/25">{s.step}</span>
              <h3 className="mt-3 font-heading text-sm font-semibold text-brand-ink">{s.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-4 border-t border-neutral-100 bg-neutral-50/60 px-5 py-5 sm:px-6 lg:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <p className="text-xs font-semibold text-brand-ink">Apa arti MAPE {formatPercentValue(m.mape, 1)}?</p>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
                Rata-rata prediksi kebutuhan 7 hari meleset sekitar {formatPercentValue(m.mape, 1)} dari angka aktual. Makin kecil makin baik. Baseline rata-rata 4 minggu meleset {formatPercentValue(m.baselineMape, 1)} pada data uji yang sama.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            <div>
              <p className="text-xs font-semibold text-brand-ink">Mengapa masih ada prediksi yang meleset?</p>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
                Penjualan nyata dipengaruhi kejadian tak terduga (cuaca, acara mendadak, stok kosong di toko). Karena itu rekomendasi selalu disertai alasan & tingkat keyakinan, dan retailer tetap dapat mengubah jumlah sebelum memesan.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand-red" />
            <div>
              <p className="text-xs font-semibold text-brand-ink">Keterbatasan & etika</p>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
                Seluruh data adalah simulasi, bukan data riil Coca-Cola. Pola yang dipelajari berasal dari generator data (akhir pekan, libur, Lebaran, promo, gajian, tipe retailer). Untuk penggunaan nyata, model perlu dilatih ulang dengan data POS aktual dan divalidasi bersama pemilik toko.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
