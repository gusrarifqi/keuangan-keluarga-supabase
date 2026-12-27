-- ============================================================================
-- Keuangan Keluarga - Initial Supabase (PostgreSQL) Schema
-- Disusun dari struktur Google Sheets (apps-script/Kode.js) & adapter src/api.js
-- Aman dijalankan ulang (idempotent: CREATE TABLE IF NOT EXISTS)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper: auto-update kolom updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 0. Tabel Pendukung: families & app_settings
-- ----------------------------------------------------------------------------
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  nama_keluarga text not null default 'Keluarga',
  created_at timestamptz not null default now()
);

create index if not exists idx_families_owner on public.families(owner_user_id);

create table if not exists public.app_settings (
  family_id uuid primary key references public.families(id) on delete cascade,
  kurs_usd_idr numeric(18, 4) not null default 18423.9,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- Helper RLS: pastikan user adalah pemilik family_id
create or replace function public.is_family_owner(target_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.families f
    where f.id = target_family_id
      and f.owner_user_id = auth.uid()
  );
$$;

-- ----------------------------------------------------------------------------
-- 1. Sheet: Dompet -> public.dompet
-- ----------------------------------------------------------------------------
create table if not exists public.dompet (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  kode text not null,
  nama_dompet text not null,
  saldo_awal numeric(18, 2) not null default 0,
  saldo_akhir numeric(18, 2) not null default 0,
  updated_at timestamptz not null default now(),
  constraint dompet_family_kode_key unique (family_id, kode)
);

create index if not exists idx_dompet_family on public.dompet(family_id);

drop trigger if exists trg_dompet_updated_at on public.dompet;
create trigger trg_dompet_updated_at
  before update on public.dompet
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Sheet: Transaksi -> public.transaksi
-- ----------------------------------------------------------------------------
create table if not exists public.transaksi (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  tanggal text not null,
  oleh text not null default 'Suami',
  device_role text not null default 'Suami',
  tipe text not null check (tipe in ('MASUK', 'KELUAR', 'TRANSFER')),
  nominal numeric(18, 2) not null default 0,
  keterangan text not null default '',
  dompet text,
  kategori text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transaksi_family_tanggal on public.transaksi(family_id, tanggal desc);
create index if not exists idx_transaksi_family_active on public.transaksi(family_id) where deleted_at is null;
create index if not exists idx_transaksi_family_dompet on public.transaksi(family_id, dompet);

drop trigger if exists trg_transaksi_updated_at on public.transaksi;
create trigger trg_transaksi_updated_at
  before update on public.transaksi
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Sheet: Detail_Belanja -> public.detail_belanja
-- ----------------------------------------------------------------------------
create table if not exists public.detail_belanja (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  id_transaksi text not null references public.transaksi(id) on delete cascade,
  nama_item text not null,
  harga numeric(18, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_detail_belanja_tx on public.detail_belanja(family_id, id_transaksi);

-- ----------------------------------------------------------------------------
-- 4. Sheet: Baca_Transaksi -> public.baca_transaksi
-- ----------------------------------------------------------------------------
create table if not exists public.baca_transaksi (
  family_id uuid not null references public.families(id) on delete cascade,
  id_transaksi text not null,
  suami_baca boolean not null default false,
  istri_baca boolean not null default false,
  extra_baca jsonb not null default '{}'::jsonb,
  updated timestamptz not null default now(),
  primary key (family_id, id_transaksi)
);

-- ----------------------------------------------------------------------------
-- 5. Sheet: Portofolio_Saham -> public.portofolio_saham
-- ----------------------------------------------------------------------------
create table if not exists public.portofolio_saham (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  ticker text not null,
  nama_saham text not null default '',
  pasar text not null default 'IDX' check (pasar in ('IDX', 'US')),
  mata_uang text not null default 'IDR' check (mata_uang in ('IDR', 'USD')),
  qty numeric(20, 8) not null default 0,
  harga_avg numeric(18, 4) not null default 0,
  harga_sekarang numeric(18, 4) not null default 0,
  chg_pct numeric(10, 4) not null default 0,
  nilai_idr numeric(18, 2) not null default 0,
  pl_idr numeric(18, 2) not null default 0,
  sekuritas text not null default 'AJAIB',
  pemilik text not null default 'Suami',
  updated_at timestamptz not null default now(),
  constraint portofolio_saham_unique_pos unique (family_id, ticker, sekuritas, pemilik)
);

create index if not exists idx_portofolio_saham_family on public.portofolio_saham(family_id);

drop trigger if exists trg_portofolio_saham_updated_at on public.portofolio_saham;
create trigger trg_portofolio_saham_updated_at
  before update on public.portofolio_saham
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Sheet: Riwayat_Saham -> public.riwayat_saham
-- ----------------------------------------------------------------------------
create table if not exists public.riwayat_saham (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  tanggal date not null,
  label text not null default 'TOTAL',
  total_modal numeric(18, 2) not null default 0,
  total_nilai_saham numeric(18, 2) not null default 0,
  total_pl numeric(18, 2) not null default 0,
  chg_harian numeric(10, 4) not null default 0,
  created_at timestamptz not null default now(),
  constraint riwayat_saham_family_tanggal_label_key unique (family_id, tanggal, label)
);

create index if not exists idx_riwayat_saham_family_tgl on public.riwayat_saham(family_id, tanggal asc);

-- ----------------------------------------------------------------------------
-- 7. Sheet: Log_Transaksi_Saham -> public.log_transaksi_saham
-- ----------------------------------------------------------------------------
create table if not exists public.log_transaksi_saham (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  tanggal date not null default current_date,
  tipe text not null check (tipe in ('BELI', 'JUAL')),
  pasar text not null default 'IDX' check (pasar in ('IDX', 'US')),
  ticker text not null,
  sekuritas text not null default 'AJAIB',
  pemilik text not null default 'Suami',
  qty numeric(20, 8) not null default 0,
  harga numeric(18, 4) not null default 0,
  avg_saat_transaksi numeric(18, 4) not null default 0,
  realized_pl numeric(18, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_log_saham_family_tgl on public.log_transaksi_saham(family_id, tanggal desc);

-- ----------------------------------------------------------------------------
-- 8. Sheet: Perhiasan -> public.perhiasan
-- ----------------------------------------------------------------------------
create table if not exists public.perhiasan (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  jenis text not null default 'Emas Antam',
  nama text not null,
  qty numeric(18, 4) not null default 1,
  harga_beli numeric(18, 2) not null default 0,
  tanggal_beli date,
  pemilik text not null default 'Istri',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_perhiasan_family on public.perhiasan(family_id);

drop trigger if exists trg_perhiasan_updated_at on public.perhiasan;
create trigger trg_perhiasan_updated_at
  before update on public.perhiasan
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Sheet: Cicilan -> public.cicilan
-- ----------------------------------------------------------------------------
create table if not exists public.cicilan (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  nama_cicilan text not null,
  total_utang numeric(18, 2) not null default 0,
  cicilan_per_bulan numeric(18, 2) not null default 0,
  tenor_bulan integer not null default 1,
  terbayar_bulan integer not null default 0,
  tgl_jatuh_tempo integer check (tgl_jatuh_tempo between 1 and 31),
  sumber_dompet text,
  pemilik text not null default 'Berdua',
  status text not null default 'AKTIF' check (status in ('AKTIF', 'LUNAS')),
  bulan_terakhir_bayar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cicilan_family on public.cicilan(family_id);

drop trigger if exists trg_cicilan_updated_at on public.cicilan;
create trigger trg_cicilan_updated_at
  before update on public.cicilan
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. Sheet: Budget -> public.budget
-- ----------------------------------------------------------------------------
create table if not exists public.budget (
  family_id uuid not null references public.families(id) on delete cascade,
  kategori text not null,
  limit_bulanan numeric(18, 2) not null default 0,
  updated timestamptz not null default now(),
  primary key (family_id, kategori)
);

-- ----------------------------------------------------------------------------
-- 11. Sheet: Tabungan -> public.tabungan
-- ----------------------------------------------------------------------------
create table if not exists public.tabungan (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  nama_target text not null,
  nominal_target numeric(18, 2) not null default 0,
  terkumpul numeric(18, 2) not null default 0,
  target_tanggal date,
  pemilik text not null default 'Berdua',
  status text not null default 'AKTIF' check (status in ('AKTIF', 'TERCAPAI')),
  updated timestamptz not null default now()
);

create index if not exists idx_tabungan_family on public.tabungan(family_id);

-- ----------------------------------------------------------------------------
-- 12. Sheet: Tagihan_Rutin -> public.tagihan_rutin
-- ----------------------------------------------------------------------------
create table if not exists public.tagihan_rutin (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  nama text not null,
  nominal numeric(18, 2) not null default 0,
  jatuh_tempo integer not null default 1 check (jatuh_tempo between 1 and 31),
  kategori text not null default 'Tagihan & Rutin',
  dompet text,
  pemilik text not null default 'Berdua',
  bulan_terakhir_bayar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tagihan_rutin_family on public.tagihan_rutin(family_id);

drop trigger if exists trg_tagihan_rutin_updated_at on public.tagihan_rutin;
create trigger trg_tagihan_rutin_updated_at
  before update on public.tagihan_rutin
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 13. Sheet: Riwayat_Hapus -> public.riwayat_hapus
-- ----------------------------------------------------------------------------
create table if not exists public.riwayat_hapus (
  id_hapus text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  waktu_hapus timestamptz not null default now(),
  sumber_tab text not null,
  label_ringkas text not null default '',
  data_json jsonb not null default '{}'::jsonb,
  dihapus_oleh text not null default 'Suami'
);

create index if not exists idx_riwayat_hapus_family_waktu on public.riwayat_hapus(family_id, waktu_hapus desc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.families enable row level security;
alter table public.app_settings enable row level security;
alter table public.dompet enable row level security;
alter table public.transaksi enable row level security;
alter table public.detail_belanja enable row level security;
alter table public.baca_transaksi enable row level security;
alter table public.portofolio_saham enable row level security;
alter table public.riwayat_saham enable row level security;
alter table public.log_transaksi_saham enable row level security;
alter table public.perhiasan enable row level security;
alter table public.cicilan enable row level security;
alter table public.budget enable row level security;
alter table public.tabungan enable row level security;
alter table public.tagihan_rutin enable row level security;
alter table public.riwayat_hapus enable row level security;

drop policy if exists families_owner_all on public.families;
create policy families_owner_all on public.families
  for all to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

do $$
declare
  tbl text;
  tables text[] := array[
    'app_settings',
    'dompet',
    'transaksi',
    'detail_belanja',
    'baca_transaksi',
    'portofolio_saham',
    'riwayat_saham',
    'log_transaksi_saham',
    'perhiasan',
    'cicilan',
    'budget',
    'tabungan',
    'tagihan_rutin',
    'riwayat_hapus'
  ];
begin
  foreach tbl in array tables loop
    execute format('drop policy if exists %I_owner_all on public.%I', tbl, tbl);
    execute format(
      'create policy %I_owner_all on public.%I for all to authenticated using (public.is_family_owner(family_id)) with check (public.is_family_owner(family_id))',
      tbl, tbl
    );
  end loop;
end $$;

-- ============================================================================
-- Trigger otomatis buat 1 baris families + app_settings saat user baru daftar
-- ============================================================================
create or replace function public.handle_new_user_family()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_family_id uuid;
begin
  insert into public.families (owner_user_id, nama_keluarga)
  values (new.id, 'Keluarga')
  returning id into new_family_id;

  insert into public.app_settings (family_id, kurs_usd_idr)
  values (new_family_id, 18423.9);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_family on auth.users;
create trigger on_auth_user_created_family
  after insert on auth.users
  for each row execute function public.handle_new_user_family();
