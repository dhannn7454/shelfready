/**
 * Utilitas tanggal ShelfReady.
 * Semua tanggal kalender memakai zona waktu Asia/Jakarta (WIB, UTC+7)
 * dan direpresentasikan sebagai string "YYYY-MM-DD" agar tidak bergeser oleh UTC.
 */

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Mengubah Date (instant) menjadi kunci tanggal WIB "YYYY-MM-DD". */
export function toDateKey(date: Date = new Date()): string {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  return wib.toISOString().slice(0, 10);
}

/** Tanggal hari ini menurut WIB. */
export function todayWIB(): string {
  return toDateKey(new Date());
}

/** Mengubah "YYYY-MM-DD" menjadi Date pada pukul 00:00 UTC (aman untuk aritmetika kalender). */
export function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

/** Menambah/mengurangi hari dari kunci tanggal. */
export function addDays(dateKey: string, days: number): string {
  const d = parseDateKey(dateKey);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Selisih hari (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / DAY_MS);
}

/** 0 = Senin ... 6 = Minggu. */
export function dayOfWeekMon0(dateKey: string): number {
  return (parseDateKey(dateKey).getUTCDay() + 6) % 7;
}

export function isWeekend(dateKey: string): boolean {
  const dow = dayOfWeekMon0(dateKey);
  return dow >= 5;
}

/** Daftar kunci tanggal inklusif dari start sampai end. */
export function dateRange(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  let cur = startKey;
  let guard = 0;
  while (cur <= endKey && guard < 5000) {
    out.push(cur);
    cur = addDays(cur, 1);
    guard += 1;
  }
  return out;
}

const BULAN_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** Format tanggal Indonesia: "21 Des 2026" atau dengan hari "Senin, 21 Des 2026". */
export function formatDateId(key: string | null | undefined, opts?: { withDay?: boolean; long?: boolean }): string {
  if (!key) return "-";
  const d = parseDateKey(key.slice(0, 10));
  if (Number.isNaN(d.getTime())) return "-";
  const day = d.getUTCDate();
  const month = opts?.long ? [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ][d.getUTCMonth()] : BULAN_ID[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  if (opts?.withDay) return `${HARI_ID[d.getUTCDay()]}, ${day} ${month} ${year}`;
  return `${day} ${month} ${year}`;
}

/** Format tanggal + jam WIB: "21 Des 2026, 14.05". */
export function formatDateTimeId(input: string | Date | null | undefined): string {
  if (!input) return "-";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "-";
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const day = wib.getUTCDate();
  const month = BULAN_ID[wib.getUTCMonth()];
  const year = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hh}.${mm}`;
}

/** Awal hari WIB dalam bentuk Date (instant) untuk sebuah kunci tanggal. */
export function startOfDayWIB(dateKey: string): Date {
  return new Date(parseDateKey(dateKey).getTime() - WIB_OFFSET_MS);
}

/** Nama hari Indonesia dari kunci tanggal. */
export function dayNameId(dateKey: string): string {
  return HARI_ID[parseDateKey(dateKey).getUTCDay()];
}

/** Nama bulan Indonesia (0-11). */
export function monthNameId(monthIndex: number): string {
  return [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ][monthIndex] ?? "";
}

/** Label singkat bulan untuk grafik: "Des 2026". */
export function monthKeyLabel(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${BULAN_ID[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Label pendek untuk grafik: "21/12". */
export function shortDateLabel(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
