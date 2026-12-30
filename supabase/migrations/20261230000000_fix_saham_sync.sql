-- ============================================================================
-- Fix Sinkronisasi Harga Saham (`sync-saham`)
-- Jalankan di: Supabase Dashboard -> SQL Editor -> Run
-- Aman dijalankan ulang (idempotent) & tidak menghapus data.
-- ============================================================================

-- 1. Pastikan kolom updated_at tersedia pada portofolio_saham jika trigger
--    trg_portofolio_saham_updated_at masih aktif (mencegah error UPDATE:
--    `record "new" has no field "updated_at"`).
alter table if exists public.portofolio_saham
  add column if not exists updated_at timestamptz not null default now();

-- 2. Pastikan app_settings memiliki kolom updated_at (dipakai oleh sync-saham).
alter table if exists public.app_settings
  add column if not exists updated_at timestamptz not null default now();

-- 3. Pastikan kolom kurs_usd_idr & kolom update saham ada.
--    (Query diagnostik read-only untuk memastikan struktur tabel & trigger)
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name in ('portofolio_saham', 'riwayat_saham', 'app_settings')
order by table_name, ordinal_position;

select event_object_table as table_name, trigger_name, action_statement
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('portofolio_saham', 'riwayat_saham', 'app_settings');
