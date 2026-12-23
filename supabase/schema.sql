-- ============================================================================
-- ShelfReady - supabase/schema.sql
-- Skema PostgreSQL idempotent untuk Supabase / Neon / Railway (data SIMULASI).
--
-- Cara pakai:
--   Supabase : tempel isi file ini di SQL Editor, atau:
--              psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql
--   Neon     : psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql
--
-- Aman dijalankan berulang kali:
--   - CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS
--   - CHECK constraint ditambahkan lewat DO block hanya bila belum ada
--   - Fungsi & trigger memakai CREATE OR REPLACE / DROP TRIGGER IF EXISTS
--
-- Kolom & constraint SELARAS dengan prisma/schema.postgresql.prisma (9 tabel):
--   retailers, products, users, orders, order_items, sales_logs,
--   notifications, predictions, model_metrics
--
-- PENTING:
--   * Pilih SALAH SATU jalur provisioning untuk satu database:
--       (A) file ini (supabase/schema.sql), ATAU
--       (B) `prisma migrate deploy` dengan migrasi PostgreSQL.
--     Jangan menjalankan keduanya di database yang sama.
--   * File ini tidak bergantung pada skema `auth` Supabase sehingga dapat
--     dipakai di PostgreSQL biasa (Neon). Untuk Supabase, WAJIB lanjutkan
--     dengan supabase/rls.sql agar tabel `public` tidak terbuka lewat anon key.
--   * Aturan akses per role (retailer hanya data sendiri, admin tidak boleh
--     "Konfirmasi Diterima", transisi status ilegal -> 409) ditegakkan di
--     backend: src/lib/rbac.ts, src/lib/order-state.ts, src/lib/order-service.ts.
--     Di database, file ini menambahkan pertahanan berlapis: CHECK constraint
--     domain + trigger transisi status pesanan.
--   * Seluruh data di proyek ini adalah data simulasi akademik, bukan resmi
--     The Coca-Cola Company.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Fungsi bantu: maintenance kolom updated_at (UTC, tanpa zona waktu)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  NEW.updated_at := (now() AT TIME ZONE 'UTC');
  RETURN NEW;
END;
$fn$;

-- ----------------------------------------------------------------------------
-- 2. Tabel master
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.retailers (
  id            text         NOT NULL,
  code          text         NOT NULL,
  name          text         NOT NULL,
  type          text         NOT NULL,
  city          text         NOT NULL,
  area          text         NOT NULL,
  address_label text         NOT NULL,
  is_active     boolean      NOT NULL DEFAULT true,
  created_at    timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  updated_at    timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT retailers_pkey PRIMARY KEY (id),
  CONSTRAINT retailers_code_key UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS public.products (
  id             text         NOT NULL,
  sku            text         NOT NULL,
  name           text         NOT NULL,
  brand          text         NOT NULL,
  category       text         NOT NULL,
  packaging      text         NOT NULL,
  unit_size      text         NOT NULL,
  units_per_case integer      NOT NULL,
  price          integer      NOT NULL,
  accent         text         NOT NULL DEFAULT '#F40009',
  description    text         NOT NULL DEFAULT '',
  is_active      boolean      NOT NULL DEFAULT true,
  created_at     timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  updated_at     timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_sku_key UNIQUE (sku)
);

CREATE TABLE IF NOT EXISTS public.users (
  id            text         NOT NULL,
  name          text         NOT NULL,
  email         text         NOT NULL,
  password_hash text         NOT NULL,
  role          text         NOT NULL,
  retailer_id   text,
  is_active     boolean      NOT NULL DEFAULT true,
  created_at    timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  updated_at    timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_retailer_id_fkey FOREIGN KEY (retailer_id)
    REFERENCES public.retailers (id) ON DELETE SET NULL ON UPDATE CASCADE
);

-- ----------------------------------------------------------------------------
-- 3. Pesanan
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id               text         NOT NULL,
  order_no         text         NOT NULL,
  retailer_id      text         NOT NULL,
  status           text         NOT NULL,
  requested_date   text         NOT NULL,
  approved_date    text,
  delivered_date   text,
  admin_note       text,
  reject_reason    text,
  reschedule_count integer      NOT NULL DEFAULT 0,
  submitted_at     timestamp(3),
  approved_at      timestamp(3),
  shipped_at       timestamp(3),
  received_at      timestamp(3),
  created_at       timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  updated_at       timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT orders_pkey PRIMARY KEY (id),
  CONSTRAINT orders_order_no_key UNIQUE (order_no),
  CONSTRAINT orders_retailer_id_fkey FOREIGN KEY (retailer_id)
    REFERENCES public.retailers (id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id              text             NOT NULL,
  order_id        text             NOT NULL,
  product_id      text             NOT NULL,
  qty_ordered     integer          NOT NULL,
  qty_recommended integer          NOT NULL DEFAULT 0,
  unit_price      integer          NOT NULL,
  ai_source       text,
  confidence      double precision,
  reason          text,
  CONSTRAINT order_items_pkey PRIMARY KEY (id),
  CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id)
    REFERENCES public.orders (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id)
    REFERENCES public.products (id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ----------------------------------------------------------------------------
-- 4. Penjualan, notifikasi, prediksi, metrik model
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sales_logs (
  id          text         NOT NULL,
  retailer_id text         NOT NULL,
  product_id  text         NOT NULL,
  date        text         NOT NULL,
  qty_sold    integer      NOT NULL,
  stock_end   integer      NOT NULL,
  promo_flag  boolean      NOT NULL DEFAULT false,
  created_at  timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT sales_logs_pkey PRIMARY KEY (id),
  CONSTRAINT sales_logs_retailer_id_product_id_date_key UNIQUE (retailer_id, product_id, date),
  CONSTRAINT sales_logs_retailer_id_fkey FOREIGN KEY (retailer_id)
    REFERENCES public.retailers (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT sales_logs_product_id_fkey FOREIGN KEY (product_id)
    REFERENCES public.products (id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id         text         NOT NULL,
  user_id    text         NOT NULL,
  order_id   text,
  type       text         NOT NULL,
  title      text         NOT NULL,
  message    text         NOT NULL,
  is_read    boolean      NOT NULL DEFAULT false,
  created_at timestamp(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES public.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT notifications_order_id_fkey FOREIGN KEY (order_id)
    REFERENCES public.orders (id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS public.predictions (
  id               text             NOT NULL,
  retailer_id      text             NOT NULL,
  product_id       text             NOT NULL,
  date             text             NOT NULL,
  predicted_demand double precision NOT NULL,
  recommended_qty  integer          NOT NULL,
  actual_qty       double precision,
  model_version    text             NOT NULL,
  confidence       double precision,
  source           text             NOT NULL DEFAULT 'model',
  created_at       timestamp(3)     NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT predictions_pkey PRIMARY KEY (id),
  CONSTRAINT predictions_retailer_id_product_id_date_key UNIQUE (retailer_id, product_id, date),
  CONSTRAINT predictions_retailer_id_fkey FOREIGN KEY (retailer_id)
    REFERENCES public.retailers (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT predictions_product_id_fkey FOREIGN KEY (product_id)
    REFERENCES public.products (id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS public.model_metrics (
  id              text             NOT NULL,
  model_version   text             NOT NULL,
  model_type      text             NOT NULL,
  mae             double precision NOT NULL,
  mape            double precision NOT NULL,
  wape            double precision NOT NULL,
  baseline_mae    double precision NOT NULL,
  baseline_mape   double precision NOT NULL,
  baseline_wape   double precision NOT NULL,
  improvement_pct double precision NOT NULL,
  training_rows   integer          NOT NULL,
  testing_rows    integer          NOT NULL,
  target_achieved boolean          NOT NULL DEFAULT false,
  trained_at      timestamp(3)     NOT NULL,
  details_json    text             NOT NULL,
  CONSTRAINT model_metrics_pkey PRIMARY KEY (id),
  CONSTRAINT model_metrics_model_version_key UNIQUE (model_version)
);

-- ----------------------------------------------------------------------------
-- 5. Index (selaras dengan @@index pada prisma/schema.postgresql.prisma)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS users_retailer_id_idx         ON public.users (retailer_id);
CREATE INDEX IF NOT EXISTS users_role_idx                ON public.users (role);
CREATE INDEX IF NOT EXISTS retailers_area_idx            ON public.retailers (area);
CREATE INDEX IF NOT EXISTS retailers_type_idx            ON public.retailers (type);
CREATE INDEX IF NOT EXISTS products_category_idx         ON public.products (category);
CREATE INDEX IF NOT EXISTS orders_retailer_id_idx        ON public.orders (retailer_id);
CREATE INDEX IF NOT EXISTS orders_status_idx             ON public.orders (status);
CREATE INDEX IF NOT EXISTS orders_created_at_idx         ON public.orders (created_at);
CREATE INDEX IF NOT EXISTS order_items_order_id_idx      ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_product_id_idx    ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS sales_logs_date_idx           ON public.sales_logs (date);
CREATE INDEX IF NOT EXISTS sales_logs_retailer_id_date_idx ON public.sales_logs (retailer_id, date);
CREATE INDEX IF NOT EXISTS notifications_user_id_is_read_idx ON public.notifications (user_id, is_read);
CREATE INDEX IF NOT EXISTS notifications_created_at_idx  ON public.notifications (created_at);
CREATE INDEX IF NOT EXISTS predictions_date_idx          ON public.predictions (date);

-- ----------------------------------------------------------------------------
-- 6. Aturan domain (CHECK constraint) - idempotent lewat DO block
--    Nilai status/role harus sama persis dengan src/lib/constants.ts.
-- ----------------------------------------------------------------------------
DO $do$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT * FROM (VALUES
      ('users', 'users_role_check',
        'role IN (''retailer'',''admin'',''manager'')'),
      ('users', 'users_retailer_link_check',
        '(role = ''retailer'' AND retailer_id IS NOT NULL) OR role <> ''retailer'''),
      ('retailers', 'retailers_type_check',
        'type IN (''warung'',''minimarket'',''restoran'')'),
      ('retailers', 'retailers_area_check',
        'area IN (''Denpasar'',''Badung'',''Gianyar'',''Tabanan'')'),
      ('products', 'products_units_per_case_check',
        'units_per_case > 0'),
      ('products', 'products_price_check',
        'price >= 0'),
      ('orders', 'orders_status_check',
        'status IN (''Draft'',''Diajukan'',''Disetujui'',''Ditolak'',''Dijadwal Ulang'',''Dikirim'',''Diterima'',''Dibatalkan'')'),
      ('orders', 'orders_reschedule_count_check',
        'reschedule_count >= 0'),
      ('orders', 'orders_date_format_check',
        'requested_date ~ ''^[0-9]{4}-[0-9]{2}-[0-9]{2}$''
         AND (approved_date IS NULL OR approved_date ~ ''^[0-9]{4}-[0-9]{2}-[0-9]{2}$'')
         AND (delivered_date IS NULL OR delivered_date ~ ''^[0-9]{4}-[0-9]{2}-[0-9]{2}$'')'),
      ('order_items', 'order_items_qty_check',
        'qty_ordered > 0 AND qty_recommended >= 0 AND unit_price >= 0'),
      ('order_items', 'order_items_ai_source_check',
        'ai_source IS NULL OR ai_source IN (''model'',''fallback'')'),
      ('order_items', 'order_items_confidence_check',
        'confidence IS NULL OR (confidence >= 0 AND confidence <= 1)'),
      ('sales_logs', 'sales_logs_qty_check',
        'qty_sold >= 0 AND stock_end >= 0'),
      ('sales_logs', 'sales_logs_date_check',
        'date ~ ''^[0-9]{4}-[0-9]{2}-[0-9]{2}$'''),
      ('predictions', 'predictions_date_check',
        'date ~ ''^[0-9]{4}-[0-9]{2}-[0-9]{2}$'''),
      ('predictions', 'predictions_qty_check',
        'predicted_demand >= 0 AND recommended_qty >= 0 AND (actual_qty IS NULL OR actual_qty >= 0)'),
      ('predictions', 'predictions_confidence_check',
        'confidence IS NULL OR (confidence >= 0 AND confidence <= 1)'),
      ('predictions', 'predictions_source_check',
        'source IN (''model'',''fallback'')'),
      ('model_metrics', 'model_metrics_ranges_check',
        'mae >= 0 AND mape >= 0 AND wape >= 0 AND baseline_mae >= 0 AND baseline_mape >= 0 AND baseline_wape >= 0'),
      ('model_metrics', 'model_metrics_rows_check',
        'training_rows >= 0 AND testing_rows >= 0')
    ) AS t(tbl, conname, expr)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = c.conname
        AND conrelid = format('public.%I', c.tbl)::regclass
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s)', c.tbl, c.conname, c.expr);
    END IF;
  END LOOP;
END
$do$;

-- ----------------------------------------------------------------------------
-- 7. Trigger updated_at (idempotent: drop lalu create ulang)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS users_set_updated_at ON public.users;
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS retailers_set_updated_at ON public.retailers;
CREATE TRIGGER retailers_set_updated_at
  BEFORE UPDATE ON public.retailers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS products_set_updated_at ON public.products;
CREATE TRIGGER products_set_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS orders_set_updated_at ON public.orders;
CREATE TRIGGER orders_set_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. State machine status pesanan di level database (pertahanan berlapis)
--    Salinan aturan tunggal dari src/lib/order-state.ts. Backend tetap
--    memvalidasi lebih dulu dan mengembalikan HTTP 409 Conflict.
--    Update yang tidak mengubah status (mis. edit item/catatan) tetap boleh.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_order_status_transition()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'Draft'            AND NEW.status IN ('Diajukan', 'Dibatalkan')) OR
      (OLD.status = 'Diajukan'         AND NEW.status IN ('Disetujui', 'Ditolak', 'Dijadwal Ulang', 'Dibatalkan')) OR
      (OLD.status = 'Dijadwal Ulang'   AND NEW.status IN ('Disetujui', 'Ditolak', 'Dibatalkan')) OR
      (OLD.status = 'Disetujui'        AND NEW.status = 'Dikirim') OR
      (OLD.status = 'Dikirim'          AND NEW.status = 'Diterima')
    ) THEN
      RAISE EXCEPTION 'Transisi status pesanan tidak valid: % -> %', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS orders_enforce_status_transition ON public.orders;
CREATE TRIGGER orders_enforce_status_transition
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_status_transition();

COMMIT;

-- ============================================================================
-- Selesai. Langkah berikutnya:
--   1) supabase/seed.sql        -> master + akun demo + pesanan contoh + metrik
--   2) supabase/seed-sales.sql  -> 175.200 baris penjualan (opsional/alternatif)
--   3) supabase/rls.sql         -> WAJIB untuk Supabase (RLS + revoke anon)
--   4) Prisma: timpa prisma/schema.prisma dengan prisma/schema.postgresql.prisma
--      lalu `npx prisma generate`. Lihat supabase/README.md.
-- ============================================================================
