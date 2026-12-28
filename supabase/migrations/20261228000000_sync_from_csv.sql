-- ============================================================================
-- Keuangan Keluarga - Sinkronisasi Inkremental dari CSV (28 Desember 2026)
-- Aman dijalankan ulang (idempotent) & TIDAK menghapus transaksi lain di Supabase
-- Jalankan isi file ini di: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

do $$
declare
  v_family_id uuid;
begin
  select id into v_family_id from public.families order by created_at asc limit 1;
  if v_family_id is null then
    raise exception 'Belum ada data di public.families.';
  end if;

  -- 1. Update kurs USD/IDR dari Dompet.csv
  insert into public.app_settings (family_id, kurs_usd_idr)
  values (v_family_id, 18441.4)
  on conflict (family_id) do update
    set kurs_usd_idr = excluded.kurs_usd_idr,
        updated_at = now();

  -- 2. Sinkronkan saldo dompet yang berubah (BCA & Mandiri) sesuai Dompet.csv
  --    Catatan: BCA di Dompet.csv = 35.873.247 (termasuk koreksi TX-094314 Rp 74.400 + TX-317761 Rp 1.100.000)
  update public.dompet
  set saldo_akhir = 35873247, updated_at = now()
  where family_id = v_family_id and kode = 'bca';

  update public.dompet
  set saldo_akhir = 3364955, updated_at = now()
  where family_id = v_family_id and kode = 'mandiri';

  -- 3. Insert 10 transaksi baru (27 Des 2026 17:05 - 20:33)
  insert into public.transaksi (id, family_id, tanggal, oleh, device_role, tipe, nominal, keterangan, dompet, kategori) values
    ('TX-909934', v_family_id, '2026-12-27 17:05', 'Istri',  'Istri',  'KELUAR', 360000, 'beli baju harom',   'bca',     'Belanja Fashion'),
    ('TX-899191', v_family_id, '2026-12-27 17:54', 'Istri',  'Istri',  'KELUAR',  34000, 'TEAZZI',            'mandiri', 'Makan & Minum'),
    ('TX-934905', v_family_id, '2026-12-27 17:55', 'Istri',  'Istri',  'KELUAR', 390000, 'BH ISTRI',          'bca',     'Belanja Fashion'),
    ('TX-972706', v_family_id, '2026-12-27 17:56', 'Istri',  'Istri',  'KELUAR', 300000, 'tasss kwkwk',       'bca',     'Belanja Fashion'),
    ('TX-000792', v_family_id, '2026-12-27 17:56', 'Istri',  'Istri',  'KELUAR', 180000, 'mainan zozo',       'bca',     'Belanja Fashion'),
    ('TX-033158', v_family_id, '2026-12-27 17:57', 'Istri',  'Istri',  'KELUAR', 110000, 'masker wajah',      'bca',     'Perawatan Diri'),
    ('TX-198836', v_family_id, '2026-12-27 17:59', 'Istri',  'Istri',  'KELUAR', 120000, 'makan',             'bca',     'Makan & Minum'),
    ('TX-226608', v_family_id, '2026-12-27 18:00', 'Berdua', 'Berdua', 'KELUAR',  78000, 'fore',              'bca',     'Makan & Minum'),
    ('TX-588730', v_family_id, '2026-12-27 19:29', 'Istri',  'Istri',  'KELUAR', 845000, 'kacamata istri',    'bca',     'Perawatan Diri'),
    ('TX-435997', v_family_id, '2026-12-27 20:33', 'Suami',  'Suami',  'KELUAR', 192000, 'antigores laptop',  'mandiri', 'Belanja Fashion')
  on conflict (id) do nothing;

  -- 4. Insert detail belanja baru untuk TX-899191 (TEAZZI)
  delete from public.detail_belanja
  where family_id = v_family_id and id_transaksi = 'TX-899191';

  insert into public.detail_belanja (family_id, id_transaksi, nama_item, harga) values
    (v_family_id, 'TX-899191', 'Jasmine Green Milk Tea Large', 34000),
    (v_family_id, 'TX-899191', 'Mini Konjac', 8000);

  -- 5. Sinkronkan status baca default untuk transaksi baru
  insert into public.baca_transaksi (family_id, id_transaksi, suami_baca, istri_baca, updated) values
    (v_family_id, 'TX-909934', false, true, now()),
    (v_family_id, 'TX-899191', false, true, now()),
    (v_family_id, 'TX-934905', false, true, now()),
    (v_family_id, 'TX-972706', false, true, now()),
    (v_family_id, 'TX-000792', false, true, now()),
    (v_family_id, 'TX-033158', false, true, now()),
    (v_family_id, 'TX-198836', false, true, now()),
    (v_family_id, 'TX-226608', false, false, now()),
    (v_family_id, 'TX-588730', false, true, now()),
    (v_family_id, 'TX-435997', true, false, now())
  on conflict (family_id, id_transaksi) do nothing;

  -- 6. Sinkronkan snapshot riwayat_saham terbaru (27 & 28 Des 2026)
  delete from public.riwayat_saham
  where family_id = v_family_id and tanggal in ('2026-12-27'::date, '2026-12-28'::date);

  insert into public.riwayat_saham (family_id, tanggal, sesi, total_modal_idr, total_nilai_idr, floating_pl_idr, perubahan_hari_ini_persen) values
    (v_family_id, '2026-12-27'::date, '6073972,25', 11559297.23, 6073972.25, -5485324.982, -0.004044861102),
    (v_family_id, '2026-12-28'::date, 'TOTAL',      11563438.56, 5986531.582, -5576906.979, -1.443582745);

end $$;
