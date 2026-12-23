-- ============================================================================
-- ShelfReady - supabase/rls.sql
-- Hardening Supabase: aktifkan Row Level Security + policy per role + cabut akses
-- anon dari tabel public. File ini khusus Supabase (memakai auth.jwt()).
--
-- WAJIB dijalankan di Supabase setelah supabase/schema.sql.
-- Tanpa file ini, tabel di skema `public` dapat dibaca lewat REST API Supabase
-- memakai anon key (termasuk kolom password_hash) karena Supabase memberi grant
-- default kepada role anon/authenticated.
--
-- Cara kerja:
--   * Aplikasi ShelfReady memakai Prisma dengan koneksi owner/service role
--     (DATABASE_URL / DIRECT_URL) -> melewati RLS, sehingga backend tetap
--     berjalan normal. Otorisasi per role ditegakkan di backend (src/lib/rbac.ts,
--     src/lib/order-state.ts, src/lib/order-service.ts).
--   * File ini melindungi akses langsung via PostgREST/anon key. Identitas diambil
--     dari klaim JWT Supabase Auth (`email`), dicocokkan ke public.users.email.
--     Role anon (tanpa sesi) tidak memiliki policy -> tidak melihat baris apa pun.
--   * Jika nanti memakai Supabase Auth, aktifkan provider Email dan pastikan email
--     pengguna Supabase Auth sama dengan email di public.users.
--
-- Idempotent:
--   - CREATE OR REPLACE FUNCTION, DROP POLICY IF EXISTS, ALTER TABLE ... ENABLE RLS,
--     REVOKE/GRANT dapat dijalankan berulang kali.
--
-- Catatan domain yang tetap ditegakkan backend (tidak bisa hanya dari RLS):
--   - Konfirmasi "Diterima" hanya oleh retailer; admin ditolak (409/422).
--   - Transisi status ilegal ditolak backend 409 (dan trigger DB di schema.sql).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Helper identitas pengguna aplikasi dari JWT Supabase Auth
--    SECURITY DEFINER agar dapat membaca public.users tanpa rekursi RLS.
-- ----------------------------------------------------------------------------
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

-- Apakah pesanan milik retailer yang sedang login?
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

-- Apakah pesanan milik retailer yang sedang login DAN masih boleh diedit retailer
-- (Draft / Diajukan / Dijadwal Ulang)?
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

-- ----------------------------------------------------------------------------
-- 2. Aktifkan RLS di semua tabel (default-deny untuk anon/authenticated).
--    TIDAK memakai FORCE ROW LEVEL SECURITY agar koneksi owner (Prisma) tetap
--    melewati RLS.
-- ----------------------------------------------------------------------------
ALTER TABLE public.retailers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_metrics ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. Cabut akses anon sepenuhnya; batasi kolom users yang boleh dibaca.
--    (Admin/retailer menulis data lewat backend Prisma, bukan lewat anon key.)
-- ----------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON public.users FROM authenticated;
GRANT SELECT (id, name, email, role, retailer_id, is_active, created_at, updated_at)
  ON public.users TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. users - hanya diri sendiri; admin & manajer boleh melihat daftar pengguna
--    (password_hash tidak pernah diberikan ke authenticated).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS users_select_scope ON public.users;
CREATE POLICY users_select_scope ON public.users
  FOR SELECT TO authenticated
  USING (
    id = public.sr_current_user_id()
    OR public.sr_current_role() IN ('admin', 'manager')
  );

-- ----------------------------------------------------------------------------
-- 5. retailers - retailer hanya toko sendiri; admin & manajer membaca semua.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 6. products - semua pengguna aplikasi boleh membaca; hanya admin menulis.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 7. orders - retailer hanya pesanannya sendiri & hanya boleh membuat/mengubah
--    pesanan yang masih Draft/Diajukan/Dibatalkan. Menyetujui, menolak,
--    menjadwalkan ulang, mengirim, atau mengonfirmasi Diterima BUKAN wewenang
--    retailer lewat jalur ini; admin tidak dapat mengonfirmasi Diterima karena
--    policy update admin dibatasi pada status yang boleh diubah admin.
-- ----------------------------------------------------------------------------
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

-- Admin: boleh mengubah pesanan yang belum selesai TAPI tidak boleh mengubah
-- status menjadi 'Diterima' atau 'Dibatalkan' (konfirmasi diterima = hak retailer;
-- pembatalan oleh retailer). Retailer: hanya order miliknya yang masih Draft/
-- Diajukan/Dijadwal Ulang/Dikirim, dan hanya boleh berstatus Draft/Diajukan/
-- Dibatalkan/Diterima. Transisi ilegal tetap ditolak trigger DB (schema.sql).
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

-- ----------------------------------------------------------------------------
-- 8. order_items - mengikuti akses pesanan induknya.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 9. sales_logs - retailer hanya data tokonya; admin & manajer membaca semua;
--    penulisan hanya admin (sinkronisasi histori lewat Prisma/owner).
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 10. predictions - retailer hanya prediksi tokonya; admin & manajer membaca
--     semua; penulisan hanya admin.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 11. notifications - hanya pemilik notifikasi yang dapat membaca & menandai
--     dibaca. Manajer tidak memiliki notifikasi operasional.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 12. model_metrics - hanya admin & manajer (retailer tidak membutuhkannya);
--     penulisan hanya admin.
-- ----------------------------------------------------------------------------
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

-- ============================================================================
-- Verifikasi cepat (Supabase SQL Editor, sebagai role postgres):
--   SELECT tablename, rowsecurity FROM pg_tables
--   WHERE schemaname = 'public' ORDER BY tablename;   -- semua rowsecurity = true
--
--   SELECT tablename, policyname, cmd FROM pg_policies
--   WHERE schemaname = 'public' ORDER BY tablename, policyname;
-- ============================================================================
