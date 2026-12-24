-- รายการกลางของวัสดุ: ชื่อ ภาพ และรายละเอียดมีชุดเดียว ใช้ร่วมกันทุกหน่วยงาน
-- แก้ได้เฉพาะผู้ดูแลระบบ เจ้าหน้าที่ไอที และเจ้าหน้าที่พัสดุ ส่วนยอดคงเหลือยังแยกตามคลังใน inventory_materials
-- ต้องรันหลัง 202612240004 รันซ้ำได้ ยอดคงเหลือและประวัติเดิมไม่เปลี่ยน
begin;

create table if not exists public.inventory_material_list (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category text not null,
  material_type text,
  unit text not null default 'ชิ้น',
  reserved_for text,
  compatible_models text,
  description text,
  image_path text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists inventory_material_list_set_updated_at on public.inventory_material_list;
create trigger inventory_material_list_set_updated_at
before update on public.inventory_material_list
for each row execute function public.set_inventory_material_updated_at();

alter table public.inventory_materials add column if not exists list_id uuid references public.inventory_material_list(id) on delete restrict;

-- 1) สร้างรายการกลางจากวัสดุที่มีอยู่ -------------------------------------------------------------------
-- รหัสเดียวกันแต่คนละชื่อ (อยู่คนละคลัง) ถือเป็นคนละรายการ จึงต่อท้ายรหัสให้ไม่ซ้ำ
update public.inventory_materials m
set sku = m.sku || '-' || left(m.id::text, 4)
where m.list_id is null and exists (
  select 1 from public.inventory_materials o
  where o.sku = m.sku and o.id <> m.id and (o.created_at, o.id) < (m.created_at, m.id)
    and lower(regexp_replace(o.name, '\s+', '', 'g')) <> lower(regexp_replace(m.name, '\s+', '', 'g'))
);
insert into public.inventory_material_list (sku, name, category, material_type, unit, reserved_for, compatible_models, description, image_path, created_by, created_at)
select distinct on (sku) sku, name, category, coalesce(material_type, ink_type), unit, reserved_for, compatible_models, description, image_path, created_by, created_at
from public.inventory_materials where list_id is null
order by sku, (image_path is not null) desc, created_at
on conflict (sku) do nothing;
update public.inventory_materials m set list_id = l.id
from public.inventory_material_list l where m.list_id is null and l.sku = m.sku;
alter table public.inventory_materials alter column list_id set not null;
create unique index if not exists inventory_materials_department_list_key on public.inventory_materials(department, list_id);

-- 2) แถวของแต่ละคลังใช้ชื่อ ภาพ และรายละเอียดตามรายการกลางเสมอ -----------------------------------------------
create or replace function public.copy_material_list_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select l.sku, l.name, l.category, l.material_type, l.unit, l.reserved_for, l.compatible_models, l.description, l.image_path
  into strict new.sku, new.name, new.category, new.material_type, new.unit, new.reserved_for, new.compatible_models, new.description, new.image_path
  from public.inventory_material_list l where l.id = new.list_id;
  return new;
end;
$$;
revoke all on function public.copy_material_list_fields() from public;
drop trigger if exists inventory_materials_copy_list on public.inventory_materials;
create trigger inventory_materials_copy_list
before insert or update on public.inventory_materials
for each row execute function public.copy_material_list_fields();

create or replace function public.push_material_list_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.inventory_materials set list_id = new.id where list_id = new.id;
  return null;
end;
$$;
revoke all on function public.push_material_list_fields() from public;
drop trigger if exists inventory_material_list_push on public.inventory_material_list;
create trigger inventory_material_list_push
after update on public.inventory_material_list
for each row execute function public.push_material_list_fields();
update public.inventory_materials set list_id = list_id;

-- 3) สิทธิ์ ------------------------------------------------------------------------------------------
alter table public.inventory_material_list enable row level security;
drop policy if exists "Users with an app role can read the material list" on public.inventory_material_list;
create policy "Users with an app role can read the material list"
on public.inventory_material_list for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "Central staff can add to the material list" on public.inventory_material_list;
create policy "Central staff can add to the material list"
on public.inventory_material_list for insert to authenticated
with check (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
drop policy if exists "Central staff can update the material list" on public.inventory_material_list;
create policy "Central staff can update the material list"
on public.inventory_material_list for update to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']))
with check (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
revoke all on public.inventory_material_list from anon, authenticated;
grant select, insert, update on public.inventory_material_list to authenticated;

-- คลังของหน่วยงานแก้ตรงได้เฉพาะขั้นต่ำและสถานที่จัดเก็บ ยอดคงเหลือเปลี่ยนผ่านการรับเข้า เบิก และนับยอดเท่านั้น
revoke insert, update, delete on public.inventory_materials from anon, authenticated;
grant update (minimum_quantity, location) on public.inventory_materials to authenticated;
drop policy if exists "Inventory managers can add materials" on public.inventory_materials;

drop policy if exists "Inventory managers can upload material images" on storage.objects;
create policy "Inventory managers can upload material images"
on storage.objects for insert to authenticated
with check (bucket_id = 'inventory-material-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
drop policy if exists "Inventory managers can remove material images" on storage.objects;
create policy "Inventory managers can remove material images"
on storage.objects for delete to authenticated
using (bucket_id = 'inventory-material-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
drop function if exists public.can_edit_material_image(text);

-- 4) เปิดวัสดุในคลังของหน่วยงานเมื่อรับเข้าหรือนับยอดครั้งแรก ---------------------------------------------------
create or replace function public.open_store_material(p_list_id uuid, p_department text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not public.can_manage_store(p_department) then
    raise exception 'ไม่มีสิทธิ์จัดการคลังนี้';
  end if;
  if not exists (select 1 from public.inventory_material_list where id = p_list_id) then
    raise exception 'ไม่พบวัสดุในรายการกลาง';
  end if;
  select id into v_id from public.inventory_materials where department = p_department and list_id = p_list_id;
  if v_id is not null then return v_id; end if;
  if not exists (select 1 from public.system_options where option_type = 'departments' and value = p_department)
    and not exists (select 1 from public.inventory_materials where department = p_department) then
    raise exception 'ไม่พบหน่วยงานนี้ในหน้าตั้งค่าระบบ';
  end if;
  insert into public.inventory_materials(list_id, department, created_by)
  values (p_list_id, p_department, auth.uid())
  on conflict (department, list_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.inventory_materials where department = p_department and list_id = p_list_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.open_store_material(uuid, text) from public;
grant execute on function public.open_store_material(uuid, text) to authenticated;

-- 5) เปลี่ยนชื่อหน่วยงาน: ส่วน "เบิกได้เฉพาะหน่วยงาน" ย้ายมาอยู่ในรายการกลาง --------------------------------------
create or replace function public.rename_material_store()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.inventory_materials set department = new.value where department = old.value;
  update public.inventory_material_list set reserved_for = new.value where reserved_for = old.value;
  update public.inventory_issue_slips set store = new.value where store = old.value;
  return null;
end;
$$;

commit;

notify pgrst, 'reload schema';

select 'รายการกลาง' as "ส่วน", count(*) as "จำนวนรายการ", 'พร้อมใช้งาน' as "สถานะ" from public.inventory_material_list
union all
select 'คลัง' || m.department, count(*),
  case when exists (select 1 from public.system_options o where o.option_type = 'departments' and o.value = m.department)
    then 'พร้อมใช้งาน' else 'ไม่พบชื่อนี้ในหน้าตั้งค่าระบบ' end
from public.inventory_materials m group by m.department;
