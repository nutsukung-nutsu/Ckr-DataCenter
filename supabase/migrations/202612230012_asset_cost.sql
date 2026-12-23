-- ราคาทุน อายุที่ใช้คิดค่าเสื่อม และข้อมูลการได้มาของครุภัณฑ์ · กรอก/แก้ไขได้เฉพาะเจ้าหน้าที่พัสดุและผู้ดูแลระบบ
-- Run once in Supabase SQL Editor. Safe to re-run. Keeps all existing data.
begin;

alter table public.it_assets add column if not exists useful_life_years integer;
alter table public.it_assets add column if not exists acquisition_method text;
alter table public.it_assets add column if not exists fund_source text;
alter table public.it_assets add column if not exists acquisition_doc text;
alter table public.it_assets add column if not exists vendor text;

create or replace function public.guard_asset_cost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  changed boolean;
begin
  if tg_op = 'UPDATE' then
    changed := (new.price, new.useful_life_years, new.acquisition_method, new.fund_source, new.acquisition_doc, new.vendor)
      is distinct from (old.price, old.useful_life_years, old.acquisition_method, old.fund_source, old.acquisition_doc, old.vendor);
  else
    changed := coalesce(new.price, 0) <> 0
      or num_nonnulls(new.useful_life_years, new.acquisition_method, new.fund_source, new.acquisition_doc, new.vendor) > 0;
  end if;
  -- auth.uid() is null in the SQL Editor (data imports)
  if changed and auth.uid() is not null and not public.has_access_role(array['super_admin', 'supply_staff']) then
    raise exception 'ราคาทุนและข้อมูลการได้มากรอกได้เฉพาะเจ้าหน้าที่พัสดุ';
  end if;
  return new;
end;
$$;

drop trigger if exists it_assets_guard_cost on public.it_assets;
create trigger it_assets_guard_cost
before insert or update on public.it_assets
for each row execute function public.guard_asset_cost();

commit;

-- Make the API see the new columns right away
notify pgrst, 'reload schema';

select 'พร้อมใช้งาน' as ผลลัพธ์;
