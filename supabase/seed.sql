-- ============================================================================
-- ShelfReady - supabase/seed.sql
-- Seed data SIMULASI yang idempotent (aman dijalankan berulang kali).
--
-- Isi: 12 SKU produk, 40 retailer fiktif, 7 akun demo (admin, manajer, 5 retailer),
--       14 pesanan contoh (semua status), order_items, notifikasi, metrik model
--       shelfready-gbr-20261221, dan 12 prediksi contoh.
--
-- Cara pakai (setelah supabase/schema.sql):
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
--   (Supabase: tempel di SQL Editor, atau psql memakai connection string Direct/Session)
--
-- Prinsip idempotensi:
--   * Master (products, retailers, users) memakai ON CONFLICT pada natural key
--     (sku / code / email) lalu DO UPDATE, sehingga baris yang sudah ada di-reset
--     ke nilai seed tanpa menduplikasi.
--   * Tabel anak (orders, order_items, notifications, predictions) memakai ID
--     deterministik dan merujuk foreign key lewat natural key (code/sku/email/order_no),
--     sehingga tetap benar meski database sudah berisi data dengan id cuid dari Prisma.
--   * orders / order_items / notifications memakai DO NOTHING agar tidak menimpa
--     perubahan status yang dibuat lewat aplikasi (dan tidak melanggar trigger transisi).
--
-- PERINGATAN: password akun demo di file ini HANYA untuk demo akademik.
-- Untuk produksi nyata ganti password / jangan tampilkan akun demo (SHOW_DEMO_ACCOUNTS=false).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Produk (12 SKU) - konflik pada SKU
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 2. Retailer (40 toko fiktif di Denpasar, Badung, Gianyar, Tabanan) - konflik pada code
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 3. Akun demo 3 role untuk /login (retailer_id di-resolve lewat kode retailer)
--    Password: admin@='Admin#2026', manager@='Manager#2026', retailerN@='Retailer#2026'
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 4. Pesanan contoh (14 order, seluruh status) - konflik pada order_no: DO NOTHING
--    retailer_id di-resolve lewat retailers.code
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 5. Item pesanan contoh - konflik pada id: DO UPDATE
--    order_id & product_id di-resolve lewat orders.order_no / products.sku
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 6. Notifikasi in-app contoh - konflik pada id: DO NOTHING
--    user_id & order_id di-resolve lewat users.email / orders.order_no
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 7. Metrik model AI - konflik pada model_version: DO UPDATE
--    Nilai diambil apa adanya dari ai-service/artifacts/metrics.json (tidak dimanipulasi).
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 8. Prediksi 7 hari contoh untuk RTL-001 (retailer1@demo.shelfready.id)
--    Konflik pada (retailer_id, product_id, date): DO UPDATE
-- ----------------------------------------------------------------------------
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

-- ============================================================================
-- Ringkasan setelah seed.sql:
--   products=12 | retailers=40 | users=7 | orders=14 | order_items=26
--   notifications=29 | model_metrics=1 | predictions=12
-- Lanjutkan: supabase/seed-sales.sql (histori penjualan) lalu supabase/rls.sql.
-- ============================================================================
