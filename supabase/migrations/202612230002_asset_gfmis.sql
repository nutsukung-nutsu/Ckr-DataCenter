-- เลข GFMIS ของครุภัณฑ์ · กรอก/แก้ไขได้เฉพาะเจ้าหน้าที่พัสดุและผู้ดูแลระบบ
-- Run once in Supabase SQL Editor. Safe to re-run. Keeps all existing data.
begin;

alter table public.it_assets add column if not exists gfmis_code text;

create or replace function public.guard_asset_gfmis()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  previous text := null;
begin
  if tg_op = 'UPDATE' then previous := old.gfmis_code; end if;
  -- auth.uid() is null in the SQL Editor (data imports)
  if new.gfmis_code is distinct from previous and auth.uid() is not null
     and not public.has_access_role(array['super_admin', 'supply_staff']) then
    raise exception 'เลข GFMIS กรอกได้เฉพาะเจ้าหน้าที่พัสดุ';
  end if;
  return new;
end;
$$;

drop trigger if exists it_assets_guard_gfmis on public.it_assets;
create trigger it_assets_guard_gfmis
before insert or update on public.it_assets
for each row execute function public.guard_asset_gfmis();

commit;

-- Make the API see the new column right away
notify pgrst, 'reload schema';
