-- Tambah kolom nomor_rekening (opsional) di tabel public.dompet
-- Hanya 4 digit terakhir yang ditampilkan di kartu aplikasi.
alter table public.dompet
  add column if not exists nomor_rekening text default '';
