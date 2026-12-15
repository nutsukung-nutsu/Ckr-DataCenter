-- ประเภทอุปกรณ์ + ข้อมูลหมึก และดรัม/ชุดสร้างภาพ สำหรับเครื่องพิมพ์
-- Run once in Supabase SQL Editor. Safe to re-run. Keeps all existing data.
begin;

-- 1) New columns on the asset register
alter table public.it_assets add column if not exists asset_type text;
alter table public.it_assets add column if not exists ink_model text;
alter table public.it_assets add column if not exists drum_model text;

alter table public.it_assets drop constraint if exists it_assets_printer_supplies_length_check;
alter table public.it_assets add constraint it_assets_printer_supplies_length_check
  check (length(coalesce(asset_type, '')) <= 100 and length(coalesce(ink_model, '')) <= 200 and length(coalesce(drum_model, '')) <= 200);

-- 2) Allow the new settings list "asset_types" (ประเภทอุปกรณ์)
alter table public.system_options drop constraint if exists system_options_option_type_check;
alter table public.system_options add constraint system_options_option_type_check
  check (option_type in ('asset_categories','asset_types','asset_statuses','locations','departments','buildings','floors','assignees','material_categories','ink_types','material_units'));

-- 3) Starting list of equipment types (edit later in ตั้งค่าระบบ → ครุภัณฑ์)
insert into public.system_options(option_type, value, sort_order) values
  ('asset_types', 'เครื่องคอมพิวเตอร์', 0),
  ('asset_types', 'โน้ตบุ๊ก', 1),
  ('asset_types', 'จอภาพ', 2),
  ('asset_types', 'เครื่องพิมพ์', 3),
  ('asset_types', 'สแกนเนอร์', 4),
  ('asset_types', 'เครื่องสำรองไฟ (UPS)', 5),
  ('asset_types', 'อุปกรณ์เครือข่าย', 6),
  ('asset_types', 'อื่น ๆ', 7)
on conflict (option_type, value) do nothing;

commit;

-- Make the API see the new columns right away
notify pgrst, 'reload schema';
