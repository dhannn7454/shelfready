-- ============================================================================
-- ShelfReady - Prisma migration: init_postgres (PostgreSQL / Supabase / Neon)
-- Selaras dengan supabase/schema.sql dan supabase/setup-supabase.sql.
--
-- Migration ini SENGAJA IDEMPOTENT (CREATE TABLE/INDEX IF NOT EXISTS, FK dicek
-- lewat pg_constraint) agar `prisma migrate deploy` tidak bentrok bila database
-- sudah lebih dulu dibuat dengan supabase/schema.sql atau supabase/setup-supabase.sql.
-- Pada database kosong, migration ini membuat seluruh 9 tabel + index + FK.
-- Aturan domain tambahan (CHECK, trigger updated_at, trigger transisi status)
-- ada di supabase/schema.sql; aplikasi tetap menegakkan aturan di backend.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS "public";

CREATE TABLE IF NOT EXISTS "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "retailer_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "retailers" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "address_label" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retailers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "products" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "packaging" TEXT NOT NULL,
    "unit_size" TEXT NOT NULL,
    "units_per_case" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "accent" TEXT NOT NULL DEFAULT '#F40009',
    "description" TEXT NOT NULL DEFAULT '',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "orders" (
    "id" TEXT NOT NULL,
    "order_no" TEXT NOT NULL,
    "retailer_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requested_date" TEXT NOT NULL,
    "approved_date" TEXT,
    "delivered_date" TEXT,
    "admin_note" TEXT,
    "reject_reason" TEXT,
    "reschedule_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "shipped_at" TIMESTAMP(3),
    "received_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "qty_ordered" INTEGER NOT NULL,
    "qty_recommended" INTEGER NOT NULL DEFAULT 0,
    "unit_price" INTEGER NOT NULL,
    "ai_source" TEXT,
    "confidence" DOUBLE PRECISION,
    "reason" TEXT,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "sales_logs" (
    "id" TEXT NOT NULL,
    "retailer_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "qty_sold" INTEGER NOT NULL,
    "stock_end" INTEGER NOT NULL,
    "promo_flag" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "order_id" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "predictions" (
    "id" TEXT NOT NULL,
    "retailer_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "predicted_demand" DOUBLE PRECISION NOT NULL,
    "recommended_qty" INTEGER NOT NULL,
    "actual_qty" DOUBLE PRECISION,
    "model_version" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION,
    "source" TEXT NOT NULL DEFAULT 'model',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "predictions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "model_metrics" (
    "id" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "model_type" TEXT NOT NULL,
    "mae" DOUBLE PRECISION NOT NULL,
    "mape" DOUBLE PRECISION NOT NULL,
    "wape" DOUBLE PRECISION NOT NULL,
    "baseline_mae" DOUBLE PRECISION NOT NULL,
    "baseline_mape" DOUBLE PRECISION NOT NULL,
    "baseline_wape" DOUBLE PRECISION NOT NULL,
    "improvement_pct" DOUBLE PRECISION NOT NULL,
    "training_rows" INTEGER NOT NULL,
    "testing_rows" INTEGER NOT NULL,
    "target_achieved" BOOLEAN NOT NULL DEFAULT false,
    "trained_at" TIMESTAMP(3) NOT NULL,
    "details_json" TEXT NOT NULL,

    CONSTRAINT "model_metrics_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email");

CREATE INDEX IF NOT EXISTS "users_retailer_id_idx" ON "users"("retailer_id");

CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users"("role");

CREATE UNIQUE INDEX IF NOT EXISTS "retailers_code_key" ON "retailers"("code");

CREATE INDEX IF NOT EXISTS "retailers_area_idx" ON "retailers"("area");

CREATE INDEX IF NOT EXISTS "retailers_type_idx" ON "retailers"("type");

CREATE UNIQUE INDEX IF NOT EXISTS "products_sku_key" ON "products"("sku");

CREATE INDEX IF NOT EXISTS "products_category_idx" ON "products"("category");

CREATE UNIQUE INDEX IF NOT EXISTS "orders_order_no_key" ON "orders"("order_no");

CREATE INDEX IF NOT EXISTS "orders_retailer_id_idx" ON "orders"("retailer_id");

CREATE INDEX IF NOT EXISTS "orders_status_idx" ON "orders"("status");

CREATE INDEX IF NOT EXISTS "orders_created_at_idx" ON "orders"("created_at");

CREATE INDEX IF NOT EXISTS "order_items_order_id_idx" ON "order_items"("order_id");

CREATE INDEX IF NOT EXISTS "order_items_product_id_idx" ON "order_items"("product_id");

CREATE INDEX IF NOT EXISTS "sales_logs_date_idx" ON "sales_logs"("date");

CREATE INDEX IF NOT EXISTS "sales_logs_retailer_id_date_idx" ON "sales_logs"("retailer_id", "date");

CREATE UNIQUE INDEX IF NOT EXISTS "sales_logs_retailer_id_product_id_date_key" ON "sales_logs"("retailer_id", "product_id", "date");

CREATE INDEX IF NOT EXISTS "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");

CREATE INDEX IF NOT EXISTS "notifications_created_at_idx" ON "notifications"("created_at");

CREATE INDEX IF NOT EXISTS "predictions_date_idx" ON "predictions"("date");

CREATE UNIQUE INDEX IF NOT EXISTS "predictions_retailer_id_product_id_date_key" ON "predictions"("retailer_id", "product_id", "date");

CREATE UNIQUE INDEX IF NOT EXISTS "model_metrics_model_version_key" ON "model_metrics"("model_version");

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'users_retailer_id_fkey'
      AND conrelid = 'public.users'::regclass
  ) THEN
    ALTER TABLE "users" ADD CONSTRAINT "users_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_retailer_id_fkey'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE "orders" ADD CONSTRAINT "orders_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'order_items_order_id_fkey'
      AND conrelid = 'public.order_items'::regclass
  ) THEN
    ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'order_items_product_id_fkey'
      AND conrelid = 'public.order_items'::regclass
  ) THEN
    ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sales_logs_retailer_id_fkey'
      AND conrelid = 'public.sales_logs'::regclass
  ) THEN
    ALTER TABLE "sales_logs" ADD CONSTRAINT "sales_logs_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sales_logs_product_id_fkey'
      AND conrelid = 'public.sales_logs'::regclass
  ) THEN
    ALTER TABLE "sales_logs" ADD CONSTRAINT "sales_logs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'notifications_user_id_fkey'
      AND conrelid = 'public.notifications'::regclass
  ) THEN
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'notifications_order_id_fkey'
      AND conrelid = 'public.notifications'::regclass
  ) THEN
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'predictions_retailer_id_fkey'
      AND conrelid = 'public.predictions'::regclass
  ) THEN
    ALTER TABLE "predictions" ADD CONSTRAINT "predictions_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'predictions_product_id_fkey'
      AND conrelid = 'public.predictions'::regclass
  ) THEN
    ALTER TABLE "predictions" ADD CONSTRAINT "predictions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$mig$;
