-- อายุการใช้งาน (ปี) ของครุภัณฑ์ · "ใช้งานมาแล้ว" คำนวณจากวันที่ได้รับในหน้าเว็บ จึงไม่ต้องเก็บ
-- Run once in Supabase SQL Editor. Safe to re-run. Keeps all existing data.
begin;

alter table public.it_assets add column if not exists useful_life_years integer;
alter table public.it_assets drop constraint if exists it_assets_useful_life_years_check;
alter table public.it_assets add constraint it_assets_useful_life_years_check
  check (useful_life_years is null or useful_life_years between 1 and 100);

commit;

-- Make the API see the new column right away
notify pgrst, 'reload schema';
