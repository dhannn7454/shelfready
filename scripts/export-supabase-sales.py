#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
export-supabase-sales.py - Ekspor histori penjualan (sales_logs) dari database
SQLite lokal ShelfReady menjadi file SQL batch yang idempotent untuk
Supabase / PostgreSQL.

Pemakaian:
    python scripts/export-supabase-sales.py
    python scripts/export-supabase-sales.py --db prisma/demo.db.gz --batch 1500
    python scripts/export-supabase-sales.py --out supabase/generated --batch 1500

Hasil:
    supabase/generated/sales-0001.sql ... (masing-masing <= --batch baris)
    Setiap file berisi BEGIN; INSERT ... SELECT ... ON CONFLICT DO NOTHING; COMMIT;
    dan merujuk retailer/product lewat natural key (code / sku) sehingga aman
    dijalankan pada database yang ID-nya berbeda (cuid Prisma vs id seed SQL).

Cara menerapkan (contoh dengan psql):
    for f in supabase/generated/sales-*.sql; do
      psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f "$f"
    done

Catatan:
    - Skrip ini hanya MEMBACA SQLite (stdlib sqlite3), tidak butuh Prisma.
    - Data yang diekspor adalah data SIMULASI dari seed lokal.
    - Hanya untuk tabel sales_logs. Master data (users, retailers, products,
      orders, metrik) sudah dicakup supabase/seed.sql atau prisma/seed.ts.
    - File hasil ada di folder yang di-.gitignore; jangan di-commit.
"""

from __future__ import annotations

import argparse
import gzip
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def sql_str(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def ms_to_ts(value) -> str:
    """Konversi created_at SQLite (epoch ms) / string ISO ke timestamp UTC naif."""
    if value is None:
        return "CURRENT_TIMESTAMP"
    if isinstance(value, (int, float)):
        dt = datetime.fromtimestamp(value / 1000.0, tz=timezone.utc)
    else:
        text = str(value).replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(text)
        except ValueError:
            return "CURRENT_TIMESTAMP"
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc)
    return "TIMESTAMP(3) '" + dt.strftime("%Y-%m-%d %H:%M:%S.") + f"{dt.microsecond // 1000:03d}'"


def open_source(db_path: Path) -> tuple[sqlite3.Connection, Path | None]:
    """Buka SQLite; bila .gz, dekompresi ke file sementara."""
    tmp: Path | None = None
    if db_path.suffix == ".gz":
        tmp = Path(tempfile.mkstemp(prefix="shelfready-export-", suffix=".db")[1])
        with gzip.open(db_path, "rb") as src, open(tmp, "wb") as dst:
            shutil.copyfileobj(src, dst)
        db_path = tmp
    if not db_path.exists():
        raise FileNotFoundError(f"Database SQLite tidak ditemukan: {db_path}")
    con = sqlite3.connect(str(db_path))
    return con, tmp


def fetch_rows(con: sqlite3.Connection):
    query = """
        SELECT s.id, r.code, p.sku, s.date, s.qty_sold, s.stock_end, s.promo_flag, s.created_at
        FROM sales_logs s
        JOIN retailers r ON r.id = s.retailer_id
        JOIN products p ON p.id = s.product_id
        ORDER BY s.date, r.code, p.sku
    """
    cur = con.execute(query)
    while True:
        rows = cur.fetchmany(5000)
        if not rows:
            break
        for row in rows:
            yield row


HEADER = """-- ============================================================================
-- ShelfReady - supabase/generated/{name}
-- Diekspor dari SQLite lokal oleh scripts/export-supabase-sales.py
-- Batch {idx}/{total} - {count} baris sales_logs (data SIMULASI).
-- Idempotent: ON CONFLICT (retailer_id, product_id, date) DO NOTHING.
-- Jalankan setelah supabase/schema.sql, supabase/seed.sql, supabase/rls.sql.
-- ============================================================================

BEGIN;

INSERT INTO public.sales_logs (id, retailer_id, product_id, date, qty_sold, stock_end, promo_flag, created_at)
SELECT
  v.id, r.id, p.id, v.date, v.qty_sold, v.stock_end, v.promo_flag, v.created_at
FROM (VALUES
"""

FOOTER = """) AS v(id, retailer_code, product_sku, date, qty_sold, stock_end, promo_flag, created_at)
JOIN public.retailers r ON r.code = v.retailer_code
JOIN public.products p ON p.sku = v.product_sku
ON CONFLICT (retailer_id, product_id, date) DO NOTHING;

COMMIT;
"""


def main() -> int:
    parser = argparse.ArgumentParser(description="Ekspor sales_logs SQLite ke file SQL batch untuk Supabase/PostgreSQL.")
    parser.add_argument("--db", default=str(ROOT / "prisma" / "dev.db"), help="Path SQLite sumber (boleh .gz). Default: prisma/dev.db")
    parser.add_argument("--out", default=str(ROOT / "supabase" / "generated"), help="Folder output. Default: supabase/generated")
    parser.add_argument("--batch", type=int, default=1500, help="Jumlah baris per file SQL. Default: 1500")
    parser.add_argument("--keep-days", type=int, default=0, help="Opsional: hanya ekspor N hari terakhir (0 = semua)")
    args = parser.parse_args()

    if args.batch < 1:
        print("--batch harus >= 1", file=sys.stderr)
        return 2

    db_path = Path(args.db)
    if not db_path.is_absolute():
        db_path = ROOT / db_path
    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = ROOT / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    # Bersihkan hasil ekspor sebelumnya agar tidak ada batch basi.
    for old in out_dir.glob("sales-*.sql"):
        old.unlink()

    cutoff: str | None = None
    if args.keep_days > 0:
        from datetime import date as _date, timedelta as _timedelta

        cutoff = (_date.today() - _timedelta(days=args.keep_days - 1)).isoformat()

    con, tmp = open_source(db_path)
    total = 0
    batch_index = 0
    buffer: list[str] = []

    def flush() -> None:
        """Tulis buffer ke file sementara; header final diisi setelah total batch diketahui."""
        nonlocal batch_index, buffer
        if not buffer:
            return
        batch_index += 1
        # File sementara; header final diisi setelah total batch diketahui.
        tmp_path = out_dir / f".sales-{batch_index:04d}.sql.tmp"
        with open(tmp_path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write("\x00PLACEHOLDER\n")
            fh.write(",\n".join(buffer))
            fh.write("\n")
            fh.write(FOOTER)
        buffer = []

    try:
        for (row_id, retailer_code, sku, date, qty_sold, stock_end, promo_flag, created_at) in fetch_rows(con):
            if cutoff is not None and str(date) < cutoff:
                continue
            total += 1
            buffer.append(
                "  ("
                + sql_str(row_id) + ", "
                + sql_str(retailer_code) + ", "
                + sql_str(sku) + ", "
                + sql_str(date) + ", "
                + str(int(qty_sold)) + ", "
                + str(int(stock_end)) + ", "
                + ("true" if promo_flag else "false") + ", "
                + ms_to_ts(created_at)
                + ")"
            )
            if len(buffer) >= args.batch:
                flush()
        flush()
    finally:
        con.close()
        if tmp is not None:
            # Di Windows file sementara kadang masih terkunci sesaat setelah close.
            try:
                tmp.unlink(missing_ok=True)
            except PermissionError:
                pass

    tmp_files = sorted(out_dir.glob(".sales-*.sql.tmp"))
    batch_total = len(tmp_files)

    # Isi header sebenarnya (butuh total batch) lalu rename ke nama final.
    final_files: list[str] = []
    for i, tmp_path in enumerate(tmp_files, start=1):
        name = f"sales-{i:04d}.sql"
        body = tmp_path.read_text(encoding="utf-8")
        body = body[len("\x00PLACEHOLDER\n"):]
        count = sum(1 for line in body.splitlines() if line.startswith("  ('"))
        header = HEADER.format(name=name, idx=i, total=batch_total, count=count)
        with open(tmp_path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(header + body)
        tmp_path.replace(out_dir / name)
        final_files.append(name)

    print(f"Ekspor selesai: {total} baris -> {batch_total} file (batch {args.batch} baris) di {out_dir}")
    if final_files:
        print(f"File pertama: {final_files[0]} | terakhir: {final_files[-1]}")
    print("Terapkan dengan psql (bash):")
    print('  for f in supabase/generated/sales-*.sql; do psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f "$f" || break; done')
    print("Atau PowerShell:")
    print('  Get-ChildItem supabase/generated/sales-*.sql | Sort-Object Name | ForEach-Object { psql $env:DIRECT_URL -v ON_ERROR_STOP=1 -f $_.FullName; if ($LASTEXITCODE -ne 0) { break } }')
    return 0


if __name__ == "__main__":
    sys.exit(main())
