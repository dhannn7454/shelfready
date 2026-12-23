-- ============================================================================
-- ShelfReady - supabase/seed-sales.sql
-- Histori penjualan harian skala besar untuk Supabase / PostgreSQL.
--
-- Menghasilkan 175.200 baris = 40 retailer x 12 produk x 365 hari (s.d. hari ini),
-- seluruhnya data SIMULASI deterministik (rumus tetap, bukan acak per eksekusi).
--
-- Idempotent:
--   * INSERT ... SELECT ... ON CONFLICT (retailer_id, product_id, date) DO NOTHING
--   * Di dalam PostgreSQL satu INSERT set-based jauh lebih cepat daripada ribuan
--     INSERT terpisah; tidak perlu memecah per batch.
--   * Dijalankan ulang pada hari yang sama -> 0 baris baru.
--     Dijalankan pada hari berikutnya -> hanya menambah 480 baris (1 hari baru).
--
-- Catatan kejujuran data:
--   * File ini adalah simulasi ringkas berbasis rumus (pola mingguan, musiman akhir
--     tahun, ~3% hari stockout, ~8% hari kelebihan stok) agar dashboard, KPI, dan
--     fallback Moving Average 4 minggu berfungsi tanpa SQLite.
--   * Angka KPI-nya TIDAK identik dengan laporan UAS (yang memakai simulator penuh
--     prisma/generator.ts + snapshot prisma/demo.db.gz).
--   * Untuk data yang identik dengan simulator penuh, gunakan salah satu:
--       (a) npm run db:seed pada database PostgreSQL (prisma/seed.ts), atau
--       (b) `python scripts/export-supabase-sales.py` untuk mengekspor sales_logs
--           dari SQLite lokal menjadi file SQL batch 1.500 baris (supabase/generated/).
--     Jangan mencampur (a)/(b) dengan file ini di tabel yang sama: baris dengan
--     kunci (retailer_id, product_id, date) yang sudah ada tidak akan ditimpa.
--
-- Jalankan setelah supabase/schema.sql dan supabase/seed.sql:
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/seed-sales.sql
-- ============================================================================

BEGIN;

INSERT INTO public.sales_logs (id, retailer_id, product_id, date, qty_sold, stock_end, promo_flag, created_at)
WITH days AS (
  SELECT (CURRENT_DATE - g)::date AS day
  FROM generate_series(0, 364) AS g
),
retailers_x AS (
  SELECT
    r.id,
    r.code,
    CASE r.type WHEN 'minimarket' THEN 1.40 WHEN 'restoran' THEN 0.85 ELSE 1.00 END AS type_factor,
    0.75 + (mod(abs(hashtext(r.code)::bigint), 60)::numeric / 100.0) AS size_factor
  FROM public.retailers r
),
products_x AS (
  SELECT
    p.id,
    p.sku,
    (CASE p.category
       WHEN 'cola' THEN 6.2
       WHEN 'sprite' THEN 5.6
       WHEN 'fanta' THEN 4.4
       ELSE 7.4
     END)
    * CASE WHEN p.unit_size = '1.5 L' THEN 0.60 ELSE 1.00 END AS base_qty
  FROM public.products p
),
raw AS (
  SELECT
    r.id AS retailer_id,
    r.code AS retailer_code,
    p.id AS product_id,
    p.sku AS product_sku,
    d.day,
    r.type_factor * r.size_factor * p.base_qty
      * CASE EXTRACT(ISODOW FROM d.day)
          WHEN 6 THEN 1.18
          WHEN 7 THEN 1.12
          WHEN 5 THEN 1.06
          ELSE 1.00
        END
      * CASE
          WHEN to_char(d.day, 'MM-DD') BETWEEN '12-20' AND '12-31' THEN 1.15
          WHEN to_char(d.day, 'MM-DD') BETWEEN '01-02' AND '01-05' THEN 1.06
          ELSE 1.00
        END
      * (0.72 + 0.56 * (mod(abs(hashtext(r.code || '|' || p.sku || '|' || to_char(d.day, 'YYYY-MM-DD'))::bigint), 1000)::numeric / 1000.0))
      AS expected_qty,
    (mod(abs(hashtext('stock|' || r.code || '|' || p.sku || '|' || to_char(d.day, 'YYYY-MM-DD'))::bigint), 1000)::numeric / 1000.0) AS r_stock,
    (mod(abs(hashtext('stock2|' || r.code || '|' || p.sku || '|' || to_char(d.day, 'YYYY-MM-DD'))::bigint), 1000)::numeric / 1000.0) AS r_stock2,
    (mod(abs(hashtext('promo|' || r.code || '|' || p.sku || '|' || to_char(d.day, 'YYYY-MM-DD'))::bigint), 1000)::numeric / 1000.0) AS r_promo
  FROM retailers_x r
  CROSS JOIN products_x p
  CROSS JOIN days d
),
calc AS (
  SELECT
    raw.*,
    GREATEST(0, round(raw.expected_qty))::int AS qty_sold
  FROM raw
)
SELECT
  'sl_seed_' || c.retailer_code || '_' || c.product_sku || '_' || to_char(c.day, 'YYYYMMDD') AS id,
  c.retailer_id,
  c.product_id,
  to_char(c.day, 'YYYY-MM-DD') AS date,
  c.qty_sold,
  CASE
    -- ~3% hari-produk berakhir dengan stok kosong (stockout).
    WHEN c.r_stock < 0.030 THEN 0
    -- ~8% hari-produk kelebihan stok: > 14 hari penjualan.
    WHEN c.r_stock < 0.110 THEN GREATEST(c.qty_sold, 3) * (15 + floor(c.r_stock2 * 10)::int) + 1
    -- Sisanya: stok akhir setara 1-6 hari penjualan.
    ELSE GREATEST(0, round(GREATEST(c.qty_sold, 1) * (1 + c.r_stock2 * 5)))::int
  END AS stock_end,
  (c.r_promo < 0.06) AS promo_flag,
  (now() AT TIME ZONE 'UTC') AS created_at
FROM calc c
ON CONFLICT (retailer_id, product_id, date) DO NOTHING;

COMMIT;

-- Verifikasi cepat (opsional):
--   SELECT count(*) AS baris,
--          round(100.0 * count(*) FILTER (WHERE stock_end = 0) / count(*), 2) AS stockout_pct
--   FROM public.sales_logs;
--   -- Harapan: 175.200 baris (pada eksekusi pertama) dan stockout_pct sekitar 3%.
