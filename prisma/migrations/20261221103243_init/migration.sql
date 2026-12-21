-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "retailer_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "users_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "retailers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "address_label" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_no" TEXT NOT NULL,
    "retailer_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requested_date" TEXT NOT NULL,
    "approved_date" TEXT,
    "delivered_date" TEXT,
    "admin_note" TEXT,
    "reject_reason" TEXT,
    "reschedule_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" DATETIME,
    "approved_at" DATETIME,
    "shipped_at" DATETIME,
    "received_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "orders_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "qty_ordered" INTEGER NOT NULL,
    "qty_recommended" INTEGER NOT NULL DEFAULT 0,
    "unit_price" INTEGER NOT NULL,
    "ai_source" TEXT,
    "confidence" REAL,
    "reason" TEXT,
    CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "sales_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "retailer_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "qty_sold" INTEGER NOT NULL,
    "stock_end" INTEGER NOT NULL,
    "promo_flag" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sales_logs_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sales_logs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "order_id" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notifications_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "predictions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "retailer_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "predicted_demand" REAL NOT NULL,
    "recommended_qty" INTEGER NOT NULL,
    "actual_qty" REAL,
    "model_version" TEXT NOT NULL,
    "confidence" REAL,
    "source" TEXT NOT NULL DEFAULT 'model',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "predictions_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "predictions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "model_metrics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "model_version" TEXT NOT NULL,
    "model_type" TEXT NOT NULL,
    "mae" REAL NOT NULL,
    "mape" REAL NOT NULL,
    "wape" REAL NOT NULL,
    "baseline_mae" REAL NOT NULL,
    "baseline_mape" REAL NOT NULL,
    "baseline_wape" REAL NOT NULL,
    "improvement_pct" REAL NOT NULL,
    "training_rows" INTEGER NOT NULL,
    "testing_rows" INTEGER NOT NULL,
    "target_achieved" BOOLEAN NOT NULL DEFAULT false,
    "trained_at" DATETIME NOT NULL,
    "details_json" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_retailer_id_idx" ON "users"("retailer_id");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE UNIQUE INDEX "retailers_code_key" ON "retailers"("code");

-- CreateIndex
CREATE INDEX "retailers_area_idx" ON "retailers"("area");

-- CreateIndex
CREATE INDEX "retailers_type_idx" ON "retailers"("type");

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");

-- CreateIndex
CREATE INDEX "products_category_idx" ON "products"("category");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_no_key" ON "orders"("order_no");

-- CreateIndex
CREATE INDEX "orders_retailer_id_idx" ON "orders"("retailer_id");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");

-- CreateIndex
CREATE INDEX "sales_logs_date_idx" ON "sales_logs"("date");

-- CreateIndex
CREATE INDEX "sales_logs_retailer_id_date_idx" ON "sales_logs"("retailer_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "sales_logs_retailer_id_product_id_date_key" ON "sales_logs"("retailer_id", "product_id", "date");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

-- CreateIndex
CREATE INDEX "predictions_date_idx" ON "predictions"("date");

-- CreateIndex
CREATE UNIQUE INDEX "predictions_retailer_id_product_id_date_key" ON "predictions"("retailer_id", "product_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "model_metrics_model_version_key" ON "model_metrics"("model_version");
