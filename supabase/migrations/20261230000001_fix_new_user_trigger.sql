-- ============================================================================
-- Fix: Database error saving new user saat daftar akun baru
-- Penyebab: trigger handle_new_user_family() masih memakai kolom lama
-- `nama_keluarga`, sedangkan tabel public.families di database live memakai `name`.
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

create or replace function public.handle_new_user_family()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_family_id uuid;
  raw_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  acc_type text := coalesce(raw_meta ->> 'account_type', 'keluarga');
  disp_name text := nullif(trim(coalesce(
    raw_meta ->> 'display_name',
    raw_meta ->> 'full_name',
    raw_meta ->> 'name',
    split_part(coalesce(new.email, ''), '@', 1),
    'User'
  )), '');
  raw_family text := nullif(trim(coalesce(
    raw_meta ->> 'family_name',
    disp_name,
    'Keluarga'
  )), '');
  final_name text;
  has_name_col boolean;
begin
  if acc_type = 'pribadi' then
    final_name := coalesce(disp_name, 'Pribadi');
  else
    if lower(coalesce(raw_family, '')) like 'keluarga%' then
      final_name := raw_family;
    else
      final_name := 'Keluarga ' || coalesce(raw_family, '');
    end if;
  end if;

  final_name := coalesce(nullif(trim(final_name), ''), 'Keluarga');

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'families'
      and column_name = 'name'
  ) into has_name_col;

  if has_name_col then
    insert into public.families (owner_user_id, name)
    values (new.id, final_name)
    returning id into new_family_id;
  else
    insert into public.families (owner_user_id, nama_keluarga)
    values (new.id, final_name)
    returning id into new_family_id;
  end if;

  insert into public.app_settings (family_id, kurs_usd_idr)
  values (new_family_id, 18423.9)
  on conflict (family_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_family on auth.users;
create trigger on_auth_user_created_family
  after insert on auth.users
  for each row execute function public.handle_new_user_family();
