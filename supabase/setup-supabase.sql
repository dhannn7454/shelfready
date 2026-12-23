-- ============================================================================
-- ShelfReady - setup-supabase.sql  (SATU FILE SIAP TEMPEL)
-- Jalankan SEKALI TEMPEL di Supabase -> SQL Editor -> Run.
-- Isi: schema (9 tabel + trigger) -> seed master/akun/order/metrik -> 175.200
--      baris sales_logs -> RLS + policy per role.
-- Idempotent: aman dijalankan ulang (IF NOT EXISTS / ON CONFLICT / OR REPLACE).
-- Data 100% SIMULASI. Password akun demo: Admin#2026 / Manager#2026 / Retailer#2026.
-- File ini dihasilkan dari: schema.sql + seed.sql + seed-sales.sql + rls.sql
-- ============================================================================

-- ======================= 1/4  SCHEMA ========================================
BEGIN;
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  NEW.updated_at := (now() AT TIME ZONE 'UTC');
  RETURN NEW;
END;
$fn$;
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

-- ======================= 2/4  SEED MASTER + CONTOH =========================
BEGIN;
INSERT INTO public.products (id, sku, name, brand, category, packaging, unit_size, units_per_case, price, accent, description, is_active, created_at, updated_at) VALUES
  ('prd_seed_aqu_1500b', 'AQU-1500B', 'Air Mineral', 'ShelfReady Water', 'water', 'botol', '1.5 L', 12, 6500, '#0EA5E9', 'Ukuran keluarga untuk hidangan bersama.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_aqu_600b', 'AQU-600B', 'Air Mineral', 'ShelfReady Water', 'water', 'botol', '600 ml', 24, 3500, '#0EA5E9', 'Air mineral murni, teman setia setiap hari.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_cc_org_250k', 'CC-ORG-250K', 'Coca-Cola Original', 'Coca-Cola', 'cola', 'kaleng', '250 ml', 24, 6500, '#F40009', 'Praktis, dingin, siap dinikmati.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_cc_org_390b', 'CC-ORG-390B', 'Coca-Cola Original', 'Coca-Cola', 'cola', 'botol', '390 ml', 24, 5500, '#F40009', 'Klasik, segar, dan tak tergantikan.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_cc_zro_250k', 'CC-ZRO-250K', 'Coca-Cola Zero Sugar', 'Coca-Cola', 'cola', 'kaleng', '250 ml', 24, 7000, '#171717', 'Zero sugar dalam kemasan kaleng.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_cc_zro_390b', 'CC-ZRO-390B', 'Coca-Cola Zero Sugar', 'Coca-Cola', 'cola', 'botol', '390 ml', 24, 6000, '#171717', 'Rasa Coca-Cola tanpa gula.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_fan_org_250k', 'FAN-ORG-250K', 'Fanta Orange', 'Fanta', 'fanta', 'kaleng', '250 ml', 24, 6000, '#F97316', 'Jeruk menyegarkan, favorit sejuta orang.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_fan_org_390b', 'FAN-ORG-390B', 'Fanta Orange', 'Fanta', 'fanta', 'botol', '390 ml', 24, 5000, '#F97316', 'Ledakan rasa jeruk di setiap botol.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_fan_str_250k', 'FAN-STR-250K', 'Fanta Strawberry', 'Fanta', 'fanta', 'kaleng', '250 ml', 24, 6000, '#E11D48', 'Manis, segar, penuh warna.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_fan_str_390b', 'FAN-STR-390B', 'Fanta Strawberry', 'Fanta', 'fanta', 'botol', '390 ml', 24, 5000, '#E11D48', 'Stroberi ceria untuk setiap suasana.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_spr_250k', 'SPR-250K', 'Sprite', 'Sprite', 'sprite', 'kaleng', '250 ml', 24, 6000, '#0E9F6E', 'Segar, berkilau, tanpa henti.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('prd_seed_spr_390b', 'SPR-390B', 'Sprite', 'Sprite', 'sprite', 'botol', '390 ml', 24, 5000, '#0E9F6E', 'Kesegaran maksimal di setiap tegukan.', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00')
ON CONFLICT (sku) DO UPDATE SET
  name = EXCLUDED.name, brand = EXCLUDED.brand, category = EXCLUDED.category,
  packaging = EXCLUDED.packaging, unit_size = EXCLUDED.unit_size,
  units_per_case = EXCLUDED.units_per_case, price = EXCLUDED.price,
  accent = EXCLUDED.accent, description = EXCLUDED.description,
  is_active = EXCLUDED.is_active, updated_at = (now() AT TIME ZONE 'UTC');
INSERT INTO public.retailers (id, code, name, type, city, area, address_label, is_active, created_at, updated_at) VALUES
  ('rtl_seed_001', 'RTL-001', 'Warung Segar Mekar', 'warung', 'Kota Denpasar', 'Denpasar', 'Blok A No. 12, Denpasar Selatan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_002', 'RTL-002', 'Minimarket Cahaya Pagi', 'minimarket', 'Kota Denpasar', 'Denpasar', 'Blok B No. 4, Denpasar Barat', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_003', 'RTL-003', 'Warung Surya Kencana', 'warung', 'Kota Denpasar', 'Denpasar', 'Blok C No. 21, Denpasar Timur', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_004', 'RTL-004', 'Warung Bumi Asri', 'warung', 'Kota Denpasar', 'Denpasar', 'Blok D No. 7, Denpasar Utara', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_005', 'RTL-005', 'Toko Sinar Harapan', 'minimarket', 'Kota Denpasar', 'Denpasar', 'Blok E No. 18, Denpasar Selatan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_006', 'RTL-006', 'Warung Taman Sari', 'warung', 'Kota Denpasar', 'Denpasar', 'Blok F No. 3, Denpasar Barat', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_007', 'RTL-007', 'Minimarket Bintang Timur', 'minimarket', 'Kota Denpasar', 'Denpasar', 'Blok G No. 9, Denpasar Timur', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_008', 'RTL-008', 'Warung Sari Rasa', 'warung', 'Kota Denpasar', 'Denpasar', 'Blok H No. 15, Denpasar Utara', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_009', 'RTL-009', 'Warung Cendana Wangi', 'warung', 'Kota Denpasar', 'Denpasar', 'Blok I No. 2, Denpasar Selatan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_010', 'RTL-010', 'Toko Kembar Jaya', 'minimarket', 'Kota Denpasar', 'Denpasar', 'Blok J No. 11, Denpasar Barat', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_011', 'RTL-011', 'Rumah Makan Dapur Pagi', 'restoran', 'Kota Denpasar', 'Denpasar', 'Blok K No. 6, Denpasar Timur', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_012', 'RTL-012', 'Kedai Kopi Sudut Kota', 'restoran', 'Kota Denpasar', 'Denpasar', 'Blok L No. 8, Denpasar Selatan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_013', 'RTL-013', 'Rumah Makan Rasa Alam', 'restoran', 'Mangupura', 'Badung', 'Blok M No. 5, Kuta Utara', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_014', 'RTL-014', 'Warung Pantai Sari', 'warung', 'Mangupura', 'Badung', 'Blok N No. 14, Kuta', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_015', 'RTL-015', 'Minimarket Samudra Mart', 'minimarket', 'Mangupura', 'Badung', 'Blok O No. 2, Kuta Selatan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_016', 'RTL-016', 'Warung Jingga Bahari', 'warung', 'Mangupura', 'Badung', 'Blok P No. 19, Mengwi', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_017', 'RTL-017', 'Toko Matahari Terbit', 'minimarket', 'Mangupura', 'Badung', 'Blok Q No. 7, Abiansemal', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_018', 'RTL-018', 'Warung Bumi Lestari', 'warung', 'Mangupura', 'Badung', 'Blok R No. 10, Petang', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_019', 'RTL-019', 'Resto Tepi Sawah', 'restoran', 'Mangupura', 'Badung', 'Blok S No. 1, Mengwi', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_020', 'RTL-020', 'Warung Segar Mandiri', 'warung', 'Mangupura', 'Badung', 'Blok T No. 16, Kuta Utara', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_021', 'RTL-021', 'Kafe Senja Ubud', 'restoran', 'Mangupura', 'Badung', 'Blok U No. 3, Kuta Selatan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_022', 'RTL-022', 'Toko Anugerah Pagi', 'minimarket', 'Mangupura', 'Badung', 'Blok V No. 12, Mengwi', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_023', 'RTL-023', 'Warung Dapur Lestari', 'warung', 'Gianyar', 'Gianyar', 'Blok W No. 9, Gianyar', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_024', 'RTL-024', 'Warung Sawah Hijau', 'warung', 'Gianyar', 'Gianyar', 'Blok X No. 4, Sukawati', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_025', 'RTL-025', 'Minimarket Puri Asri', 'minimarket', 'Gianyar', 'Gianyar', 'Blok Y No. 21, Ubud', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_026', 'RTL-026', 'Warung Ukir Sari', 'warung', 'Gianyar', 'Gianyar', 'Blok Z No. 6, Tampaksiring', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_027', 'RTL-027', 'Rumah Makan Gunung Sari', 'restoran', 'Gianyar', 'Gianyar', 'Blok AA No. 2, Tegallalang', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_028', 'RTL-028', 'Toko Pelangi Timur', 'minimarket', 'Gianyar', 'Gianyar', 'Blok AB No. 13, Blahbatuh', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_029', 'RTL-029', 'Warung Anyelir Putih', 'warung', 'Gianyar', 'Gianyar', 'Blok AC No. 8, Sukawati', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_030', 'RTL-030', 'Kafe Taman Ukir', 'restoran', 'Gianyar', 'Gianyar', 'Blok AD No. 5, Ubud', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_031', 'RTL-031', 'Warung Melati Ayu', 'warung', 'Gianyar', 'Gianyar', 'Blok AE No. 17, Gianyar', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_032', 'RTL-032', 'Toko Pelita Asri', 'minimarket', 'Tabanan', 'Tabanan', 'Blok AF No. 10, Tabanan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_033', 'RTL-033', 'Warung Padi Menguning', 'warung', 'Tabanan', 'Tabanan', 'Blok AG No. 3, Kediri', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_034', 'RTL-034', 'Warung Bukit Hijau', 'warung', 'Tabanan', 'Tabanan', 'Blok AH No. 15, Penebel', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_035', 'RTL-035', 'Minimarket Sari Wangi', 'minimarket', 'Tabanan', 'Tabanan', 'Blok AI No. 7, Marga', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_036', 'RTL-036', 'Warung Embun Pagi', 'warung', 'Tabanan', 'Tabanan', 'Blok AJ No. 12, Baturiti', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_037', 'RTL-037', 'Rumah Makan Padi Wangi', 'restoran', 'Tabanan', 'Tabanan', 'Blok AK No. 4, Tabanan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_038', 'RTL-038', 'Toko Sumber Rezeki', 'minimarket', 'Tabanan', 'Tabanan', 'Blok AL No. 19, Kerambitan', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_039', 'RTL-039', 'Warung Sejuk Asri', 'warung', 'Tabanan', 'Tabanan', 'Blok AM No. 6, Selemadeg', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'),
  ('rtl_seed_040', 'RTL-040', 'Kafe Lereng Sawah', 'restoran', 'Tabanan', 'Tabanan', 'Blok AN No. 1, Baturiti', true, TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, type = EXCLUDED.type, city = EXCLUDED.city, area = EXCLUDED.area,
  address_label = EXCLUDED.address_label, is_active = EXCLUDED.is_active,
  updated_at = (now() AT TIME ZONE 'UTC');
INSERT INTO public.users (id, name, email, password_hash, role, retailer_id, is_active, created_at, updated_at)
SELECT v.id, v.name, v.email, v.password_hash, v.role, r.id, true,
       TIMESTAMP(3) '2026-12-21 00:00:00', TIMESTAMP(3) '2026-12-21 00:00:00'
FROM (VALUES
  ('usr_seed_admin', 'Raka Adiputra', 'admin@demo.shelfready.id', '$2b$10$fE2.iiNDuW2Am3SARe0T7.k3MWC/6EpSTafsP71vk6L4pO6eTXNf6', 'admin', NULL),
  ('usr_seed_manager', 'Lestari Wibowo', 'manager@demo.shelfready.id', '$2b$10$jxBmeemhtVqGr76kSz2Kue7d4BxO2qXIM9E8s4Qe9YMJ4O6H1jsOC', 'manager', NULL),
  ('usr_seed_retailer1', 'Ni Kadek Ari Wulandari', 'retailer1@demo.shelfready.id', '$2b$10$iFfcK7AAzRPm0YtqtoiRL.MG5aC4aCIklGF1dQo9HqaM/jkA9lhke', 'retailer', 'RTL-001'),
  ('usr_seed_retailer2', 'I Putu Adi Mahendra', 'retailer2@demo.shelfready.id', '$2b$10$iFfcK7AAzRPm0YtqtoiRL.MG5aC4aCIklGF1dQo9HqaM/jkA9lhke', 'retailer', 'RTL-002'),
  ('usr_seed_retailer3', 'I Gede Surya Darma', 'retailer3@demo.shelfready.id', '$2b$10$iFfcK7AAzRPm0YtqtoiRL.MG5aC4aCIklGF1dQo9HqaM/jkA9lhke', 'retailer', 'RTL-013'),
  ('usr_seed_retailer4', 'Ni Luh Putu Ratna Sari', 'retailer4@demo.shelfready.id', '$2b$10$iFfcK7AAzRPm0YtqtoiRL.MG5aC4aCIklGF1dQo9HqaM/jkA9lhke', 'retailer', 'RTL-023'),
  ('usr_seed_retailer5', 'I Made Bayu Saputra', 'retailer5@demo.shelfready.id', '$2b$10$iFfcK7AAzRPm0YtqtoiRL.MG5aC4aCIklGF1dQo9HqaM/jkA9lhke', 'retailer', 'RTL-032')
) AS v(id, name, email, password_hash, role, retailer_code)
LEFT JOIN public.retailers r ON r.code = v.retailer_code
ON CONFLICT (email) DO UPDATE SET
  name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role,
  retailer_id = EXCLUDED.retailer_id, is_active = true,
  updated_at = (now() AT TIME ZONE 'UTC');
INSERT INTO public.orders (id, order_no, retailer_id, status, requested_date, approved_date, delivered_date, admin_note, reject_reason, reschedule_count, submitted_at, approved_at, shipped_at, received_at, created_at, updated_at)
SELECT v.id, v.order_no, r.id, v.status, v.requested_date, v.approved_date, v.delivered_date,
       v.admin_note, v.reject_reason, v.reschedule_count, v.submitted_at, v.approved_at,
       v.shipped_at, v.received_at, v.created_at, v.updated_at
FROM (VALUES
  ('ord_seed_9001', 'SR-2026-9001', 'RTL-001', 'Diterima', '2026-12-15', '2026-12-16', '2026-12-16', 'Diverifikasi. Pengiriman sesuai jadwal yang diminta.', NULL::text, 0, TIMESTAMP(3) '2026-12-14 02:10:00', TIMESTAMP(3) '2026-12-14 02:15:00', TIMESTAMP(3) '2026-12-16 00:30:00', TIMESTAMP(3) '2026-12-16 03:00:00', TIMESTAMP(3) '2026-12-14 02:05:00', TIMESTAMP(3) '2026-12-16 03:00:00'),
  ('ord_seed_9002', 'SR-2026-9002', 'RTL-001', 'Dikirim', '2026-12-22', '2026-12-22', NULL::text, 'Pesanan sedang dalam perjalanan bersama armada distribusi wilayah.', NULL::text, 0, TIMESTAMP(3) '2026-12-21 01:00:00', TIMESTAMP(3) '2026-12-21 01:06:00', TIMESTAMP(3) '2026-12-22 00:45:00', NULL::timestamp(3), TIMESTAMP(3) '2026-12-21 00:55:00', TIMESTAMP(3) '2026-12-22 00:45:00'),
  ('ord_seed_9003', 'SR-2026-9003', 'RTL-001', 'Diajukan', '2026-12-27', NULL::text, NULL::text, NULL::text, NULL::text, 0, TIMESTAMP(3) '2026-12-22 04:20:00', NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-22 04:15:00', TIMESTAMP(3) '2026-12-22 04:20:00'),
  ('ord_seed_9004', 'SR-2026-9004', 'RTL-001', 'Draft', '2026-12-29', NULL::text, NULL::text, NULL::text, NULL::text, 0, NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-22 09:00:00', TIMESTAMP(3) '2026-12-22 09:00:00'),
  ('ord_seed_9005', 'SR-2026-9005', 'RTL-001', 'Dijadwal Ulang', '2026-12-24', '2026-12-27', NULL::text, 'Kapasitas armada pada tanggal yang diminta penuh. Dijadwalkan ulang ke tanggal yang tertera.', NULL::text, 1, TIMESTAMP(3) '2026-12-20 02:00:00', NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-20 01:55:00', TIMESTAMP(3) '2026-12-20 05:00:00'),
  ('ord_seed_9006', 'SR-2026-9006', 'RTL-001', 'Ditolak', '2026-12-20', NULL::text, NULL::text, 'Mohon ajukan pesanan baru pada tanggal yang tersedia.', 'Jadwal pengiriman pada tanggal yang diminta sudah penuh.', 0, TIMESTAMP(3) '2026-12-19 03:00:00', NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-19 02:55:00', TIMESTAMP(3) '2026-12-19 08:00:00'),
  ('ord_seed_9007', 'SR-2026-9007', 'RTL-001', 'Dibatalkan', '2026-12-23', NULL::text, NULL::text, NULL::text, NULL::text, 0, TIMESTAMP(3) '2026-12-19 06:05:00', NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-19 06:00:00', TIMESTAMP(3) '2026-12-19 08:05:00'),
  ('ord_seed_9008', 'SR-2026-9008', 'RTL-002', 'Diajukan', '2026-12-28', NULL::text, NULL::text, NULL::text, NULL::text, 0, TIMESTAMP(3) '2026-12-22 03:00:00', NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-22 02:55:00', TIMESTAMP(3) '2026-12-22 03:00:00'),
  ('ord_seed_9009', 'SR-2026-9009', 'RTL-002', 'Disetujui', '2026-12-26', '2026-12-26', NULL::text, 'Disetujui. Mohon pastikan ruang penyimpanan tersedia.', NULL::text, 0, TIMESTAMP(3) '2026-12-21 05:00:00', TIMESTAMP(3) '2026-12-21 05:04:00', NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-21 04:55:00', TIMESTAMP(3) '2026-12-21 05:04:00'),
  ('ord_seed_9010', 'SR-2026-9010', 'RTL-013', 'Dikirim', '2026-12-23', '2026-12-23', NULL::text, 'Barang sudah dimuat ke kendaraan pengiriman pagi ini.', NULL::text, 0, TIMESTAMP(3) '2026-12-21 02:00:00', TIMESTAMP(3) '2026-12-21 02:06:00', TIMESTAMP(3) '2026-12-23 00:30:00', NULL::timestamp(3), TIMESTAMP(3) '2026-12-21 01:55:00', TIMESTAMP(3) '2026-12-23 00:30:00'),
  ('ord_seed_9011', 'SR-2026-9011', 'RTL-023', 'Disetujui', '2026-12-27', '2026-12-27', NULL::text, 'Pesanan disetujui. Barang disiapkan H-1 sebelum pengiriman.', NULL::text, 0, TIMESTAMP(3) '2026-12-22 01:00:00', TIMESTAMP(3) '2026-12-22 01:03:00', NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-22 00:55:00', TIMESTAMP(3) '2026-12-22 01:03:00'),
  ('ord_seed_9012', 'SR-2026-9012', 'RTL-032', 'Diajukan', '2026-12-29', NULL::text, NULL::text, NULL::text, NULL::text, 0, TIMESTAMP(3) '2026-12-22 06:30:00', NULL::timestamp(3), NULL::timestamp(3), NULL::timestamp(3), TIMESTAMP(3) '2026-12-22 06:25:00', TIMESTAMP(3) '2026-12-22 06:30:00'),
  ('ord_seed_9013', 'SR-2026-9013', 'RTL-001', 'Diterima', '2026-12-10', '2026-12-11', '2026-12-11', 'Diverifikasi. Pengiriman sesuai jadwal yang diminta.', NULL::text, 0, TIMESTAMP(3) '2026-12-09 04:00:00', TIMESTAMP(3) '2026-12-09 04:05:00', TIMESTAMP(3) '2026-12-11 00:40:00', TIMESTAMP(3) '2026-12-11 02:50:00', TIMESTAMP(3) '2026-12-09 03:55:00', TIMESTAMP(3) '2026-12-11 02:50:00'),
  ('ord_seed_9014', 'SR-2026-9014', 'RTL-002', 'Diterima', '2026-12-12', '2026-12-13', '2026-12-13', 'Disetujui. Mohon pastikan ruang penyimpanan tersedia.', NULL::text, 0, TIMESTAMP(3) '2026-12-11 01:00:00', TIMESTAMP(3) '2026-12-11 01:07:00', TIMESTAMP(3) '2026-12-13 00:35:00', TIMESTAMP(3) '2026-12-13 01:45:00', TIMESTAMP(3) '2026-12-11 00:55:00', TIMESTAMP(3) '2026-12-13 01:45:00')
) AS v(id, order_no, retailer_code, status, requested_date, approved_date, delivered_date, admin_note, reject_reason, reschedule_count, submitted_at, approved_at, shipped_at, received_at, created_at, updated_at)
JOIN public.retailers r ON r.code = v.retailer_code
ON CONFLICT (order_no) DO NOTHING;
INSERT INTO public.order_items (id, order_id, product_id, qty_ordered, qty_recommended, unit_price, ai_source, confidence, reason)
SELECT v.id, o.id, p.id, v.qty_ordered, v.qty_recommended, p.price, v.ai_source, v.confidence, v.reason
FROM (VALUES
  ('oit_seed_0001', 'SR-2026-9001', 'CC-ORG-390B', 48, 48, 0.94::double precision, 'model', 'Permintaan akhir pekan naik; stok saat ini 27 unit, disarankan 48 unit (2 krat).'),
  ('oit_seed_0002', 'SR-2026-9001', 'SPR-390B', 24, 24, 0.92::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0003', 'SR-2026-9001', 'AQU-600B', 48, 24, 0.72::double precision, 'fallback', 'Estimasi Sederhana: rata-rata penjualan 4 minggu terakhir.'),
  ('oit_seed_0004', 'SR-2026-9002', 'CC-ZRO-390B', 24, 24, 0.90::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0005', 'SR-2026-9002', 'FAN-ORG-250K', 24, 24, 0.89::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0006', 'SR-2026-9003', 'CC-ORG-250K', 48, 48, 0.93::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0007', 'SR-2026-9003', 'AQU-1500B', 24, 24, 0.88::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0008', 'SR-2026-9004', 'SPR-250K', 24, 24, 0.90::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0009', 'SR-2026-9005', 'FAN-STR-390B', 24, 24, 0.87::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0010', 'SR-2026-9005', 'CC-ORG-390B', 72, 72, 0.94::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0011', 'SR-2026-9006', 'CC-ORG-390B', 96, 72, 0.90::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0012', 'SR-2026-9007', 'AQU-600B', 48, 24, 0.71::double precision, 'fallback', 'Estimasi Sederhana: rata-rata penjualan 4 minggu terakhir.'),
  ('oit_seed_0013', 'SR-2026-9008', 'CC-ORG-390B', 72, 72, 0.95::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0014', 'SR-2026-9008', 'SPR-390B', 48, 24, 0.92::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0015', 'SR-2026-9009', 'FAN-ORG-390B', 24, 24, 0.88::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0016', 'SR-2026-9009', 'CC-ZRO-250K', 24, 24, 0.86::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0017', 'SR-2026-9010', 'CC-ORG-390B', 48, 48, 0.93::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0018', 'SR-2026-9010', 'AQU-600B', 72, 72, 0.91::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0019', 'SR-2026-9011', 'SPR-250K', 24, 24, 0.89::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0020', 'SR-2026-9012', 'CC-ORG-250K', 24, 24, 0.90::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0021', 'SR-2026-9012', 'FAN-STR-250K', 24, 24, 0.87::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0022', 'SR-2026-9013', 'CC-ORG-390B', 48, 48, 0.93::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0023', 'SR-2026-9013', 'CC-ORG-250K', 24, 24, 0.90::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0024', 'SR-2026-9013', 'AQU-600B', 24, 24, 0.74::double precision, 'fallback', 'Estimasi Sederhana: rata-rata penjualan 4 minggu terakhir.'),
  ('oit_seed_0025', 'SR-2026-9014', 'CC-ORG-390B', 72, 72, 0.95::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.'),
  ('oit_seed_0026', 'SR-2026-9014', 'FAN-ORG-250K', 48, 48, 0.90::double precision, 'model', 'Permintaan 7 hari ke depan diperkirakan naik; stok saat ini belum mencukupi.')
) AS v(id, order_no, product_sku, qty_ordered, qty_recommended, confidence, ai_source, reason)
JOIN public.orders o ON o.order_no = v.order_no
JOIN public.products p ON p.sku = v.product_sku
ON CONFLICT (id) DO UPDATE SET
  qty_ordered = EXCLUDED.qty_ordered, qty_recommended = EXCLUDED.qty_recommended,
  unit_price = EXCLUDED.unit_price, ai_source = EXCLUDED.ai_source,
  confidence = EXCLUDED.confidence, reason = EXCLUDED.reason;
INSERT INTO public.notifications (id, user_id, order_id, type, title, message, is_read, created_at)
SELECT v.id, u.id, o.id, v.type, v.title, v.message, v.is_read, v.created_at
FROM (VALUES
  ('ntf_seed_0001', 'retailer1@demo.shelfready.id', 'SR-2026-9001', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9001 telah diajukan dan menunggu peninjauan admin distributor.', true, TIMESTAMP(3) '2026-12-14 02:10:00'),
  ('ntf_seed_0002', 'retailer1@demo.shelfready.id', 'SR-2026-9001', 'order_shipped', 'Pesanan dalam pengiriman', 'Pesanan SR-2026-9001 sedang dalam perjalanan. Estimasi tiba 16 Des 2026.', true, TIMESTAMP(3) '2026-12-16 00:30:00'),
  ('ntf_seed_0003', 'retailer1@demo.shelfready.id', 'SR-2026-9001', 'order_received', 'Pesanan diterima', 'Pesanan SR-2026-9001 telah dikonfirmasi diterima. Terima kasih telah berbelanja di ShelfReady.', true, TIMESTAMP(3) '2026-12-16 03:00:00'),
  ('ntf_seed_0004', 'retailer1@demo.shelfready.id', 'SR-2026-9002', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9002 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-21 01:00:00'),
  ('ntf_seed_0005', 'retailer1@demo.shelfready.id', 'SR-2026-9002', 'order_shipped', 'Pesanan dalam pengiriman', 'Pesanan SR-2026-9002 sedang dalam perjalanan. Estimasi tiba 22 Des 2026.', false, TIMESTAMP(3) '2026-12-22 00:45:00'),
  ('ntf_seed_0006', 'retailer1@demo.shelfready.id', 'SR-2026-9003', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9003 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-22 04:20:00'),
  ('ntf_seed_0007', 'admin@demo.shelfready.id', 'SR-2026-9003', 'order_needs_review', 'Pesanan baru menunggu persetujuan', 'Pesanan SR-2026-9003 dari Warung Segar Mekar membutuhkan peninjauan.', false, TIMESTAMP(3) '2026-12-22 04:20:00'),
  ('ntf_seed_0008', 'retailer1@demo.shelfready.id', 'SR-2026-9005', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9005 telah diajukan dan menunggu peninjauan admin distributor.', true, TIMESTAMP(3) '2026-12-20 02:00:00'),
  ('ntf_seed_0009', 'retailer1@demo.shelfready.id', 'SR-2026-9005', 'order_rescheduled', 'Jadwal pengiriman diubah', 'Pesanan SR-2026-9005 dijadwalkan ulang ke 27 Des 2026. Kapasitas armada pada tanggal yang diminta penuh. Dijadwalkan ulang ke tanggal yang tertera.', true, TIMESTAMP(3) '2026-12-20 05:00:00'),
  ('ntf_seed_0010', 'retailer1@demo.shelfready.id', 'SR-2026-9006', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9006 telah diajukan dan menunggu peninjauan admin distributor.', true, TIMESTAMP(3) '2026-12-19 03:00:00'),
  ('ntf_seed_0011', 'retailer1@demo.shelfready.id', 'SR-2026-9006', 'order_rejected', 'Pesanan ditolak', 'Pesanan SR-2026-9006 ditolak. Alasan: Jadwal pengiriman pada tanggal yang diminta sudah penuh.', true, TIMESTAMP(3) '2026-12-19 08:00:00'),
  ('ntf_seed_0012', 'retailer1@demo.shelfready.id', 'SR-2026-9007', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9007 telah diajukan dan menunggu peninjauan admin distributor.', true, TIMESTAMP(3) '2026-12-19 06:05:00'),
  ('ntf_seed_0013', 'retailer1@demo.shelfready.id', 'SR-2026-9007', 'order_cancelled', 'Pesanan dibatalkan', 'Pesanan SR-2026-9007 telah dibatalkan sebelum diproses.', true, TIMESTAMP(3) '2026-12-19 08:05:00'),
  ('ntf_seed_0014', 'retailer2@demo.shelfready.id', 'SR-2026-9008', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9008 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-22 03:00:00'),
  ('ntf_seed_0015', 'admin@demo.shelfready.id', 'SR-2026-9008', 'order_needs_review', 'Pesanan baru menunggu persetujuan', 'Pesanan SR-2026-9008 dari Minimarket Cahaya Pagi membutuhkan peninjauan.', false, TIMESTAMP(3) '2026-12-22 03:00:00'),
  ('ntf_seed_0016', 'retailer2@demo.shelfready.id', 'SR-2026-9009', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9009 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-21 05:00:00'),
  ('ntf_seed_0017', 'retailer2@demo.shelfready.id', 'SR-2026-9009', 'order_approved', 'Pesanan disetujui', 'Pesanan SR-2026-9009 disetujui. Estimasi pengiriman 26 Des 2026.', false, TIMESTAMP(3) '2026-12-21 05:04:00'),
  ('ntf_seed_0018', 'retailer3@demo.shelfready.id', 'SR-2026-9010', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9010 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-21 02:00:00'),
  ('ntf_seed_0019', 'retailer3@demo.shelfready.id', 'SR-2026-9010', 'order_shipped', 'Pesanan dalam pengiriman', 'Pesanan SR-2026-9010 sedang dalam perjalanan. Estimasi tiba 23 Des 2026.', false, TIMESTAMP(3) '2026-12-23 00:30:00'),
  ('ntf_seed_0020', 'retailer4@demo.shelfready.id', 'SR-2026-9011', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9011 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-22 01:00:00'),
  ('ntf_seed_0021', 'retailer4@demo.shelfready.id', 'SR-2026-9011', 'order_approved', 'Pesanan disetujui', 'Pesanan SR-2026-9011 disetujui. Estimasi pengiriman 27 Des 2026.', false, TIMESTAMP(3) '2026-12-22 01:03:00'),
  ('ntf_seed_0022', 'retailer5@demo.shelfready.id', 'SR-2026-9012', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9012 telah diajukan dan menunggu peninjauan admin distributor.', false, TIMESTAMP(3) '2026-12-22 06:30:00'),
  ('ntf_seed_0023', 'admin@demo.shelfready.id', 'SR-2026-9012', 'order_needs_review', 'Pesanan baru menunggu persetujuan', 'Pesanan SR-2026-9012 dari Toko Pelita Asri membutuhkan peninjauan.', false, TIMESTAMP(3) '2026-12-22 06:30:00'),
  ('ntf_seed_0024', 'retailer1@demo.shelfready.id', 'SR-2026-9013', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9013 telah diajukan dan menunggu peninjauan admin distributor.', true, TIMESTAMP(3) '2026-12-09 04:00:00'),
  ('ntf_seed_0025', 'retailer1@demo.shelfready.id', 'SR-2026-9013', 'order_shipped', 'Pesanan dalam pengiriman', 'Pesanan SR-2026-9013 sedang dalam perjalanan. Estimasi tiba 11 Des 2026.', true, TIMESTAMP(3) '2026-12-11 00:40:00'),
  ('ntf_seed_0026', 'retailer1@demo.shelfready.id', 'SR-2026-9013', 'order_received', 'Pesanan diterima', 'Pesanan SR-2026-9013 telah dikonfirmasi diterima. Terima kasih telah berbelanja di ShelfReady.', true, TIMESTAMP(3) '2026-12-11 02:50:00'),
  ('ntf_seed_0027', 'retailer2@demo.shelfready.id', 'SR-2026-9014', 'order_submitted', 'Pesanan diajukan', 'Pesanan SR-2026-9014 telah diajukan dan menunggu peninjauan admin distributor.', true, TIMESTAMP(3) '2026-12-11 01:00:00'),
  ('ntf_seed_0028', 'retailer2@demo.shelfready.id', 'SR-2026-9014', 'order_shipped', 'Pesanan dalam pengiriman', 'Pesanan SR-2026-9014 sedang dalam perjalanan. Estimasi tiba 13 Des 2026.', true, TIMESTAMP(3) '2026-12-13 00:35:00'),
  ('ntf_seed_0029', 'retailer2@demo.shelfready.id', 'SR-2026-9014', 'order_received', 'Pesanan diterima', 'Pesanan SR-2026-9014 telah dikonfirmasi diterima. Terima kasih telah berbelanja di ShelfReady.', true, TIMESTAMP(3) '2026-12-13 01:45:00')
) AS v(id, user_email, order_no, type, title, message, is_read, created_at)
JOIN public.users u ON u.email = v.user_email
LEFT JOIN public.orders o ON o.order_no = v.order_no
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.model_metrics (id, model_version, model_type, mae, mape, wape, baseline_mae, baseline_mape, baseline_wape, improvement_pct, training_rows, testing_rows, target_achieved, trained_at, details_json) VALUES (
  'mm_seed_gbr_20261221', 'shelfready-gbr-20261221', 'HistGradientBoostingRegressor', 2.8795, 5.9694, 5.8084, 4.0208, 8.0123, 8.1107, 25.50, 123840, 31680, true, TIMESTAMP(3) '2026-12-21 13:03:10'
  , $json${"model_version":"shelfready-gbr-20261221","model_type":"HistGradientBoostingRegressor","trained_at":"2026-12-21T13:03:10.136630+00:00","dataset":{"rows_sales_logs":175200,"series_count":480,"date_min":"2025-12-22","date_max":"2026-12-21","split_date":"2026-10-10","train_start":"2026-01-18","train_end":"2026-10-02","test_start":"2026-10-10","test_end":"2026-12-14","training_rows":123840,"testing_rows":31680,"purged_rows":3360},"metrics":{"mae":2.8795,"mape":5.9694,"wape":5.8084,"baseline_mae":4.0208,"baseline_mape":8.0123,"baseline_wape":8.1107,"improvement_pct":25.5,"target_improvement_pct":20,"target_achieved":true},"candidate_results":[{"label":"HistGradientBoostingRegressor","mae":2.8795,"mape":5.9694,"wape":5.8084,"train_seconds":10.8},{"label":"RandomForestRegressor","mae":2.9787,"mape":6.0978,"wape":6.0085,"train_seconds":11.5}],"by_retailer_type":[{"retailer_type":"warung","rows":15048,"mae":2.1714,"mape":6.0431,"wape":5.8106,"baseline_mape":8.2331,"baseline_mae":3.0184,"baseline_wape":8.0771,"improvement_pct":26.6},{"retailer_type":"minimarket","rows":9504,"mae":4.7178,"mape":6.0795,"wape":5.9414,"baseline_mape":8.7318,"baseline_mae":6.9262,"baseline_wape":8.7226,"improvement_pct":30.38},{"retailer_type":"restoran","rows":7128,"mae":1.923,"mape":5.6671,"wape":5.4072,"baseline_mape":6.587,"baseline_mae":2.2632,"baseline_wape":6.3637,"improvement_pct":13.97}],"feature_importance":[{"feature":"ma_28","importance":0.8989},{"feature":"month_end_days_next7","importance":0.04432},{"feature":"ma_7","importance":0.0083},{"feature":"lag_7","importance":0.00648},{"feature":"lag_1","importance":0.00647},{"feature":"stock_ratio","importance":0.00574},{"feature":"payday_uplift_next7","importance":0.00533},{"feature":"lag_14","importance":0.00503},{"feature":"promo_last7","importance":0.00383},{"feature":"dow_target","importance":0.00333},{"feature":"promo_today","importance":0.00299},{"feature":"trend_ratio","importance":0.00226},{"feature":"type_restoran","importance":0.00186},{"feature":"cat_water","importance":0.00175},{"feature":"is_month_end_target","importance":0.00093},{"feature":"type_minimarket","importance":0.00085},{"feature":"cat_sprite","importance":0.00077},{"feature":"cat_fanta","importance":0.00044},{"feature":"cat_cola","importance":0.0003},{"feature":"type_warung","importance":0.00011},{"feature":"units_per_case","importance":0.00001},{"feature":"is_weekend_target","importance":0},{"feature":"month_target","importance":0},{"feature":"holiday_count_next7","importance":0},{"feature":"max_holiday_weight_next7","importance":0},{"feature":"is_lebaran_next7","importance":0}],"series_curve":[{"date":"2026-10-10","actual":22774,"predicted":22940.7,"baseline":23523},{"date":"2026-10-11","actual":22764,"predicted":22926,"baseline":23517.5},{"date":"2026-10-12","actual":22769,"predicted":22824.5,"baseline":23469.2},{"date":"2026-10-13","actual":22763,"predicted":22671.6,"baseline":23424.8},{"date":"2026-10-14","actual":22599,"predicted":22396.2,"baseline":23462.8},{"date":"2026-10-15","actual":22463,"predicted":22271.3,"baseline":23482.2},{"date":"2026-10-16","actual":22240,"predicted":22340.8,"baseline":23503},{"date":"2026-10-17","actual":22189,"predicted":22195.6,"baseline":23521.8},{"date":"2026-10-18","actual":23094,"predicted":23194.3,"baseline":23526.2},{"date":"2026-10-19","actual":23771,"predicted":24040.4,"baseline":23529.2},{"date":"2026-10-20","actual":24436,"predicted":24919.7,"baseline":23527.2},{"date":"2026-10-21","actual":25187,"predicted":25569,"baseline":23532},{"date":"2026-10-22","actual":26052,"predicted":26236.6,"baseline":23514},{"date":"2026-10-23","actual":26865,"predicted":26951.3,"baseline":23272.5},{"date":"2026-10-24","actual":27331,"predicted":27917.3,"baseline":23010},{"date":"2026-10-25","actual":26595,"predicted":26749.8,"baseline":23008.5},{"date":"2026-10-26","actual":25992,"predicted":26159.9,"baseline":23024.2},{"date":"2026-10-27","actual":25250,"predicted":25540.6,"baseline":23099.8},{"date":"2026-10-28","actual":24595,"predicted":24585.4,"baseline":23128.8},{"date":"2026-10-29","actual":23882,"predicted":23677.6,"baseline":23336.2},{"date":"2026-10-30","actual":23375,"predicted":22938.1,"baseline":23461.8},{"date":"2026-10-31","actual":23019,"predicted":22117.6,"baseline":23582.5},{"date":"2026-11-01","actual":23003,"predicted":22240.3,"baseline":23632.2},{"date":"2026-11-02","actual":22977,"predicted":22214.7,"baseline":23658},{"date":"2026-11-03","actual":23080,"predicted":22269.3,"baseline":23661.2},{"date":"2026-11-04","actual":23016,"predicted":22542,"baseline":23734.5},{"date":"2026-11-05","actual":22972,"predicted":22603.6,"baseline":23770.5},{"date":"2026-11-06","actual":22877,"predicted":22702.5,"baseline":23807.5},{"date":"2026-11-07","actual":23064,"predicted":22698.5,"baseline":23828.2},{"date":"2026-11-08","actual":23199,"predicted":23082.5,"baseline":23864},{"date":"2026-11-09","actual":23186,"predicted":23185.1,"baseline":23877.2},{"date":"2026-11-10","actual":23156,"predicted":23144.7,"baseline":23882.2},{"date":"2026-11-11","actual":23166,"predicted":23062.4,"baseline":23849.2},{"date":"2026-11-12","actual":23208,"predicted":23042.9,"baseline":23842.2},{"date":"2026-11-13","actual":23291,"predicted":23238.6,"baseline":23839.2},{"date":"2026-11-14","actual":23216,"predicted":22861.4,"baseline":23900.8},{"date":"2026-11-15","actual":23051,"predicted":22616.2,"baseline":23972.8},{"date":"2026-11-16","actual":23097,"predicted":22514.7,"baseline":23981.5},{"date":"2026-11-17","actual":23099,"predicted":22518.1,"baseline":23980.5},{"date":"2026-11-18","actual":23787,"predicted":23474.6,"baseline":23991},{"date":"2026-11-19","actual":24441,"predicted":24639.3,"baseline":24028.5},{"date":"2026-11-20","actual":25191,"predicted":25450.5,"baseline":24102},{"date":"2026-11-21","actual":26088,"predicted":26126.6,"baseline":24157.5},{"date":"2026-11-22","actual":26926,"predicted":26909.6,"baseline":23962},{"date":"2026-11-23","actual":27136,"predicted":27259.5,"baseline":23813},{"date":"2026-11-24","actual":26961,"predicted":26855.5,"baseline":23646.2},{"date":"2026-11-25","actual":26072,"predicted":26734.5,"baseline":23641},{"date":"2026-11-26","actual":25394,"predicted":25918.8,"baseline":23625.8},{"date":"2026-11-27","actual":24633,"predicted":24860.4,"baseline":23683.5},{"date":"2026-11-28","actual":23666,"predicted":23809.6,"baseline":23846.8},{"date":"2026-11-29","actual":22907,"predicted":23072,"baseline":24044.8},{"date":"2026-11-30","actual":22744,"predicted":22339.1,"baseline":24099},{"date":"2026-12-01","actual":23006,"predicted":22664.4,"baseline":24074},{"date":"2026-12-02","actual":23167,"predicted":22554.6,"baseline":24010.2},{"date":"2026-12-03","actual":23030,"predicted":22730.5,"baseline":24003.8},{"date":"2026-12-04","actual":22950,"predicted":22836.7,"baseline":23998},{"date":"2026-12-05","actual":22873,"predicted":22767.1,"baseline":24008.5},{"date":"2026-12-06","actual":22715,"predicted":22897,"baseline":24020.8},{"date":"2026-12-07","actual":22800,"predicted":22942.3,"baseline":24040.8},{"date":"2026-12-08","actual":22932,"predicted":23186.3,"baseline":24055.5},{"date":"2026-12-09","actual":22958,"predicted":23150,"baseline":24048},{"date":"2026-12-10","actual":23028,"predicted":23136.5,"baseline":24018.2},{"date":"2026-12-11","actual":22886,"predicted":23198.2,"baseline":24016.2},{"date":"2026-12-12","actual":22881,"predicted":23195.2,"baseline":23960.8},{"date":"2026-12-13","actual":23284,"predicted":23204.3,"baseline":23899.8},{"date":"2026-12-14","actual":23391,"predicted":22846.5,"baseline":23944.2}],"examples":{"correct":[{"date":"2026-11-14","target_start":"2026-11-15","target_end":"2026-11-21","retailer_name":"Rumah Makan Padi Wangi","retailer_type":"restoran","area":"Tabanan","product_name":"Coca-Cola Zero Sugar","sku":"CC-ZRO-250K","actual":16,"predicted":16,"baseline":16.2,"abs_error":0,"error_pct":0},{"date":"2026-12-09","target_start":"2026-12-10","target_end":"2026-12-16","retailer_name":"Rumah Makan Gunung Sari","retailer_type":"restoran","area":"Gianyar","product_name":"Fanta Orange","sku":"FAN-ORG-390B","actual":26,"predicted":26,"baseline":26,"abs_error":0,"error_pct":0},{"date":"2026-10-21","target_start":"2026-10-22","target_end":"2026-10-28","retailer_name":"Warung Taman Sari","retailer_type":"warung","area":"Denpasar","product_name":"Air Mineral","sku":"AQU-600B","actual":66,"predicted":66.1,"baseline":61.8,"abs_error":0.1,"error_pct":0.1},{"date":"2026-11-14","target_start":"2026-11-15","target_end":"2026-11-21","retailer_name":"Warung Surya Kencana","retailer_type":"warung","area":"Denpasar","product_name":"Coca-Cola Zero Sugar","sku":"CC-ZRO-390B","actual":26,"predicted":26.1,"baseline":27,"abs_error":0.1,"error_pct":0.2},{"date":"2026-11-02","target_start":"2026-11-03","target_end":"2026-11-09","retailer_name":"Warung Sejuk Asri","retailer_type":"warung","area":"Tabanan","product_name":"Coca-Cola Zero Sugar","sku":"CC-ZRO-250K","actual":15,"predicted":14.9,"baseline":15.8,"abs_error":0.1,"error_pct":0.5},{"date":"2026-12-06","target_start":"2026-12-07","target_end":"2026-12-13","retailer_name":"Toko Kembar Jaya","retailer_type":"minimarket","area":"Denpasar","product_name":"Sprite","sku":"SPR-250K","actual":76,"predicted":76.6,"baseline":80,"abs_error":0.6,"error_pct":0.8}],"wrong":[{"date":"2026-11-28","target_start":"2026-11-29","target_end":"2026-12-05","retailer_name":"Kedai Kopi Sudut Kota","retailer_type":"restoran","area":"Denpasar","product_name":"Fanta Orange","sku":"FAN-ORG-390B","actual":12,"predicted":26.5,"baseline":31.5,"abs_error":14.5,"error_pct":121.1},{"date":"2026-11-27","target_start":"2026-11-28","target_end":"2026-12-04","retailer_name":"Kedai Kopi Sudut Kota","retailer_type":"restoran","area":"Denpasar","product_name":"Fanta Orange","sku":"FAN-ORG-390B","actual":16,"predicted":29.5,"baseline":30.8,"abs_error":13.5,"error_pct":84.2},{"date":"2026-11-29","target_start":"2026-11-30","target_end":"2026-12-06","retailer_name":"Toko Pelangi Timur","retailer_type":"minimarket","area":"Gianyar","product_name":"Sprite","sku":"SPR-250K","actual":49,"predicted":88.8,"baseline":92.2,"abs_error":39.8,"error_pct":81.3},{"date":"2026-11-26","target_start":"2026-11-27","target_end":"2026-12-03","retailer_name":"Kedai Kopi Sudut Kota","retailer_type":"restoran","area":"Denpasar","product_name":"Fanta Orange","sku":"FAN-ORG-390B","actual":17,"predicted":29.8,"baseline":30.2,"abs_error":12.8,"error_pct":75.1},{"date":"2026-11-29","target_start":"2026-11-30","target_end":"2026-12-06","retailer_name":"Kedai Kopi Sudut Kota","retailer_type":"restoran","area":"Denpasar","product_name":"Fanta Orange","sku":"FAN-ORG-390B","actual":18,"predicted":30,"baseline":30.2,"abs_error":12,"error_pct":66.5},{"date":"2026-11-25","target_start":"2026-11-26","target_end":"2026-12-02","retailer_name":"Kedai Kopi Sudut Kota","retailer_type":"restoran","area":"Denpasar","product_name":"Fanta Orange","sku":"FAN-ORG-390B","actual":19,"predicted":31.2,"baseline":30,"abs_error":12.2,"error_pct":64.2}]},"target_definition":"Total penjualan 7 hari ke depan (t+1 s.d. t+7) per retailer-produk","split_method":"Time-based 80/20: 80% tanggal awal training, 20% tanggal akhir testing, purge 7 hari di sekitar batas split"}$json$
) ON CONFLICT (model_version) DO UPDATE SET
  model_type = EXCLUDED.model_type, mae = EXCLUDED.mae, mape = EXCLUDED.mape, wape = EXCLUDED.wape,
  baseline_mae = EXCLUDED.baseline_mae, baseline_mape = EXCLUDED.baseline_mape,
  baseline_wape = EXCLUDED.baseline_wape, improvement_pct = EXCLUDED.improvement_pct,
  training_rows = EXCLUDED.training_rows, testing_rows = EXCLUDED.testing_rows,
  target_achieved = EXCLUDED.target_achieved, trained_at = EXCLUDED.trained_at,
  details_json = EXCLUDED.details_json;
INSERT INTO public.predictions (id, retailer_id, product_id, date, predicted_demand, recommended_qty, actual_qty, model_version, confidence, source, created_at)
SELECT v.id, r.id, p.id, v.date, v.predicted_demand, v.recommended_qty, NULL::double precision, v.model_version, v.confidence, v.source, TIMESTAMP(3) '2026-12-21 13:03:35'
FROM (VALUES
  ('pred_seed_0001', 'CC-ORG-390B', '2026-12-23', 64.00::double precision, 48, 0.94::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0002', 'CC-ORG-250K', '2026-12-23', 31.50::double precision, 24, 0.93::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0003', 'CC-ZRO-390B', '2026-12-23', 24.20::double precision, 24, 0.90::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0004', 'CC-ZRO-250K', '2026-12-23', 12.80::double precision, 24, 0.86::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0005', 'SPR-250K', '2026-12-23', 38.40::double precision, 48, 0.90::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0006', 'SPR-390B', '2026-12-23', 41.00::double precision, 48, 0.92::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0007', 'FAN-STR-250K', '2026-12-23', 26.70::double precision, 24, 0.87::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0008', 'FAN-STR-390B', '2026-12-23', 22.90::double precision, 24, 0.87::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0009', 'FAN-ORG-250K', '2026-12-23', 30.10::double precision, 24, 0.89::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0010', 'FAN-ORG-390B', '2026-12-23', 25.60::double precision, 24, 0.88::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0011', 'AQU-600B', '2026-12-23', 58.30::double precision, 48, 0.91::double precision, 'shelfready-gbr-20261221', 'model'),
  ('pred_seed_0012', 'AQU-1500B', '2026-12-23', 27.40::double precision, 24, 0.88::double precision, 'shelfready-gbr-20261221', 'model')
) AS v(id, product_sku, date, predicted_demand, recommended_qty, confidence, model_version, source)
JOIN public.retailers r ON r.code = 'RTL-001'
JOIN public.products p ON p.sku = v.product_sku
ON CONFLICT (retailer_id, product_id, date) DO UPDATE SET
  predicted_demand = EXCLUDED.predicted_demand, recommended_qty = EXCLUDED.recommended_qty,
  model_version = EXCLUDED.model_version, confidence = EXCLUDED.confidence, source = EXCLUDED.source;
COMMIT;

-- ======================= 3/4  SEED PENJUALAN 175.200 BARIS =================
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
    WHEN c.r_stock < 0.030 THEN 0
    WHEN c.r_stock < 0.110 THEN GREATEST(c.qty_sold, 3) * (15 + floor(c.r_stock2 * 10)::int) + 1
    ELSE GREATEST(0, round(GREATEST(c.qty_sold, 1) * (1 + c.r_stock2 * 5)))::int
  END AS stock_end,
  (c.r_promo < 0.06) AS promo_flag,
  (now() AT TIME ZONE 'UTC') AS created_at
FROM calc c
ON CONFLICT (retailer_id, product_id, date) DO NOTHING;
COMMIT;

-- ======================= 4/4  RLS + POLICY (SUPABASE) ======================
BEGIN;
CREATE OR REPLACE FUNCTION public.sr_current_user_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT u.id
  FROM public.users u
  WHERE lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    AND u.is_active
  LIMIT 1;
$fn$;
CREATE OR REPLACE FUNCTION public.sr_current_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT u.role
  FROM public.users u
  WHERE lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    AND u.is_active
  LIMIT 1;
$fn$;
CREATE OR REPLACE FUNCTION public.sr_current_retailer_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT u.retailer_id
  FROM public.users u
  WHERE lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    AND u.is_active
    AND u.role = 'retailer'
  LIMIT 1;
$fn$;
CREATE OR REPLACE FUNCTION public.sr_owns_order(p_order_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = p_order_id
      AND o.retailer_id = public.sr_current_retailer_id()
  );
$fn$;
CREATE OR REPLACE FUNCTION public.sr_owns_editable_order(p_order_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = p_order_id
      AND o.retailer_id = public.sr_current_retailer_id()
      AND o.status IN ('Draft', 'Diajukan', 'Dijadwal Ulang')
  );
$fn$;
REVOKE ALL ON FUNCTION public.sr_current_user_id() FROM public;
REVOKE ALL ON FUNCTION public.sr_current_role() FROM public;
REVOKE ALL ON FUNCTION public.sr_current_retailer_id() FROM public;
REVOKE ALL ON FUNCTION public.sr_owns_order(text) FROM public;
REVOKE ALL ON FUNCTION public.sr_owns_editable_order(text) FROM public;
GRANT EXECUTE ON FUNCTION public.sr_current_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sr_current_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sr_current_retailer_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sr_owns_order(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sr_owns_editable_order(text) TO authenticated;
ALTER TABLE public.retailers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_metrics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON public.users FROM authenticated;
GRANT SELECT (id, name, email, role, retailer_id, is_active, created_at, updated_at)
  ON public.users TO authenticated;
DROP POLICY IF EXISTS users_select_scope ON public.users;
CREATE POLICY users_select_scope ON public.users
  FOR SELECT TO authenticated
  USING (
    id = public.sr_current_user_id()
    OR public.sr_current_role() IN ('admin', 'manager')
  );
DROP POLICY IF EXISTS retailers_select_scope ON public.retailers;
CREATE POLICY retailers_select_scope ON public.retailers
  FOR SELECT TO authenticated
  USING (
    public.sr_current_role() IN ('admin', 'manager')
    OR id = public.sr_current_retailer_id()
  );
DROP POLICY IF EXISTS retailers_admin_insert ON public.retailers;
CREATE POLICY retailers_admin_insert ON public.retailers
  FOR INSERT TO authenticated
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS retailers_admin_update ON public.retailers;
CREATE POLICY retailers_admin_update ON public.retailers
  FOR UPDATE TO authenticated
  USING (public.sr_current_role() = 'admin')
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS retailers_admin_delete ON public.retailers;
CREATE POLICY retailers_admin_delete ON public.retailers
  FOR DELETE TO authenticated
  USING (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS products_select_scope ON public.products;
CREATE POLICY products_select_scope ON public.products
  FOR SELECT TO authenticated
  USING (public.sr_current_role() IN ('retailer', 'admin', 'manager'));
DROP POLICY IF EXISTS products_admin_insert ON public.products;
CREATE POLICY products_admin_insert ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS products_admin_update ON public.products;
CREATE POLICY products_admin_update ON public.products
  FOR UPDATE TO authenticated
  USING (public.sr_current_role() = 'admin')
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS products_admin_delete ON public.products;
CREATE POLICY products_admin_delete ON public.products
  FOR DELETE TO authenticated
  USING (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS orders_select_scope ON public.orders;
CREATE POLICY orders_select_scope ON public.orders
  FOR SELECT TO authenticated
  USING (
    public.sr_current_role() IN ('admin', 'manager')
    OR retailer_id = public.sr_current_retailer_id()
  );
DROP POLICY IF EXISTS orders_insert_scope ON public.orders;
CREATE POLICY orders_insert_scope ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    public.sr_current_role() = 'admin'
    OR (
      public.sr_current_role() = 'retailer'
      AND retailer_id = public.sr_current_retailer_id()
      AND status IN ('Draft', 'Diajukan')
    )
  );
DROP POLICY IF EXISTS orders_update_scope ON public.orders;
CREATE POLICY orders_update_scope ON public.orders
  FOR UPDATE TO authenticated
  USING (
    (public.sr_current_role() = 'admin' AND status <> 'Diterima')
    OR (
      public.sr_current_role() = 'retailer'
      AND retailer_id = public.sr_current_retailer_id()
      AND status IN ('Draft', 'Diajukan', 'Dijadwal Ulang', 'Dikirim')
    )
  )
  WITH CHECK (
    (public.sr_current_role() = 'admin' AND status IN ('Draft', 'Diajukan', 'Disetujui', 'Ditolak', 'Dijadwal Ulang', 'Dikirim'))
    OR (
      public.sr_current_role() = 'retailer'
      AND retailer_id = public.sr_current_retailer_id()
      AND status IN ('Draft', 'Diajukan', 'Dibatalkan', 'Diterima')
    )
  );
DROP POLICY IF EXISTS orders_delete_scope ON public.orders;
CREATE POLICY orders_delete_scope ON public.orders
  FOR DELETE TO authenticated
  USING (
    public.sr_current_role() = 'admin'
    OR (
      public.sr_current_role() = 'retailer'
      AND retailer_id = public.sr_current_retailer_id()
      AND status IN ('Draft', 'Diajukan', 'Dijadwal Ulang')
    )
  );
DROP POLICY IF EXISTS order_items_select_scope ON public.order_items;
CREATE POLICY order_items_select_scope ON public.order_items
  FOR SELECT TO authenticated
  USING (
    public.sr_current_role() IN ('admin', 'manager')
    OR public.sr_owns_order(order_id)
  );
DROP POLICY IF EXISTS order_items_insert_scope ON public.order_items;
CREATE POLICY order_items_insert_scope ON public.order_items
  FOR INSERT TO authenticated
  WITH CHECK (
    public.sr_current_role() = 'admin'
    OR (
      public.sr_current_role() = 'retailer'
      AND public.sr_owns_editable_order(order_id)
    )
  );
DROP POLICY IF EXISTS order_items_update_scope ON public.order_items;
CREATE POLICY order_items_update_scope ON public.order_items
  FOR UPDATE TO authenticated
  USING (
    public.sr_current_role() = 'admin'
    OR (
      public.sr_current_role() = 'retailer'
      AND public.sr_owns_editable_order(order_id)
    )
  )
  WITH CHECK (
    public.sr_current_role() = 'admin'
    OR (
      public.sr_current_role() = 'retailer'
      AND public.sr_owns_editable_order(order_id)
    )
  );
DROP POLICY IF EXISTS order_items_delete_scope ON public.order_items;
CREATE POLICY order_items_delete_scope ON public.order_items
  FOR DELETE TO authenticated
  USING (
    public.sr_current_role() = 'admin'
    OR (
      public.sr_current_role() = 'retailer'
      AND public.sr_owns_editable_order(order_id)
    )
  );
DROP POLICY IF EXISTS sales_logs_select_scope ON public.sales_logs;
CREATE POLICY sales_logs_select_scope ON public.sales_logs
  FOR SELECT TO authenticated
  USING (
    public.sr_current_role() IN ('admin', 'manager')
    OR retailer_id = public.sr_current_retailer_id()
  );
DROP POLICY IF EXISTS sales_logs_admin_insert ON public.sales_logs;
CREATE POLICY sales_logs_admin_insert ON public.sales_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS sales_logs_admin_update ON public.sales_logs;
CREATE POLICY sales_logs_admin_update ON public.sales_logs
  FOR UPDATE TO authenticated
  USING (public.sr_current_role() = 'admin')
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS sales_logs_admin_delete ON public.sales_logs;
CREATE POLICY sales_logs_admin_delete ON public.sales_logs
  FOR DELETE TO authenticated
  USING (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS predictions_select_scope ON public.predictions;
CREATE POLICY predictions_select_scope ON public.predictions
  FOR SELECT TO authenticated
  USING (
    public.sr_current_role() IN ('admin', 'manager')
    OR retailer_id = public.sr_current_retailer_id()
  );
DROP POLICY IF EXISTS predictions_admin_insert ON public.predictions;
CREATE POLICY predictions_admin_insert ON public.predictions
  FOR INSERT TO authenticated
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS predictions_admin_update ON public.predictions;
CREATE POLICY predictions_admin_update ON public.predictions
  FOR UPDATE TO authenticated
  USING (public.sr_current_role() = 'admin')
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS predictions_admin_delete ON public.predictions;
CREATE POLICY predictions_admin_delete ON public.predictions
  FOR DELETE TO authenticated
  USING (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = public.sr_current_user_id());
DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = public.sr_current_user_id())
  WITH CHECK (user_id = public.sr_current_user_id());
DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS notifications_admin_delete ON public.notifications;
CREATE POLICY notifications_admin_delete ON public.notifications
  FOR DELETE TO authenticated
  USING (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS model_metrics_select_scope ON public.model_metrics;
CREATE POLICY model_metrics_select_scope ON public.model_metrics
  FOR SELECT TO authenticated
  USING (public.sr_current_role() IN ('admin', 'manager'));
DROP POLICY IF EXISTS model_metrics_admin_insert ON public.model_metrics;
CREATE POLICY model_metrics_admin_insert ON public.model_metrics
  FOR INSERT TO authenticated
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS model_metrics_admin_update ON public.model_metrics;
CREATE POLICY model_metrics_admin_update ON public.model_metrics
  FOR UPDATE TO authenticated
  USING (public.sr_current_role() = 'admin')
  WITH CHECK (public.sr_current_role() = 'admin');
DROP POLICY IF EXISTS model_metrics_admin_delete ON public.model_metrics;
CREATE POLICY model_metrics_admin_delete ON public.model_metrics
  FOR DELETE TO authenticated
  USING (public.sr_current_role() = 'admin');
COMMIT;
