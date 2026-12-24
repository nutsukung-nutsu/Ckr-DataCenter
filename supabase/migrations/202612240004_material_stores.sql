-- คลังวัสดุแยกตามหน่วยงาน และใบเบิกที่เบิกได้หลายรายการในครั้งเดียว
-- ต้องรันหลัง 202612240003 รันซ้ำได้ ยอดคงเหลือและประวัติเดิมไม่เปลี่ยน
begin;

-- 1) เจ้าของวัสดุ: วัสดุคอมพิวเตอร์เป็นของงานเทคโนโลยีสารสนเทศ ที่เหลือเป็นของงานพัสดุ ---------------------
alter table public.inventory_materials add column if not exists department text;
update public.inventory_materials m
set department = case when m.category = 'วัสดุคอมพิวเตอร์' then 'งานเทคโนโลยีสารสนเทศ' else 'งานพัสดุ' end
where nullif(btrim(m.department), '') is null;
alter table public.inventory_materials alter column department set not null;

-- รหัสวัสดุซ้ำกันได้ถ้าอยู่คนละคลัง
alter table public.inventory_materials drop constraint if exists inventory_materials_sku_key;
create unique index if not exists inventory_materials_department_sku_key on public.inventory_materials(department, sku);

-- 2) ใครจัดการคลังไหนได้: ผู้ดูแลระบบและพัสดุทุกคลัง · ไอทีและผู้ลงข้อมูลหน่วยงานเฉพาะหน่วยงานที่กำหนดให้บัญชีนั้น ---
create or replace function public.can_manage_store(p_department text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_access_role(array['super_admin', 'supply_staff'])
    or exists (
      select 1
      from public.user_roles r
      join public.system_options o on o.id = any(r.department_ids) and o.option_type = 'departments'
      where r.user_id = auth.uid() and r.is_active and r.role in ('it_staff', 'dept_staff') and o.value = btrim(p_department)
    );
$$;
revoke all on function public.can_manage_store(text) from public;
grant execute on function public.can_manage_store(text) to authenticated;

create or replace function public.can_manage_material(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.inventory_materials m where m.id = p_id and public.can_manage_store(m.department));
$$;
revoke all on function public.can_manage_material(uuid) from public;
grant execute on function public.can_manage_material(uuid) to authenticated;

-- ภาพวัสดุ: เพิ่มหรือลบได้ ถ้าไม่มีวัสดุของคลังอื่นใช้ภาพนั้นอยู่
create or replace function public.can_edit_material_image(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_access_role(array['super_admin', 'supply_staff'])
    or (exists (
          select 1 from public.user_roles r
          where r.user_id = auth.uid() and r.is_active and r.role in ('it_staff', 'dept_staff') and cardinality(r.department_ids) > 0
        )
        and not exists (
          select 1 from public.inventory_materials m
          where p_path = any(string_to_array(m.image_path, E'\n')) and not public.can_manage_store(m.department)
        ));
$$;
revoke all on function public.can_edit_material_image(text) from public;
grant execute on function public.can_edit_material_image(text) to authenticated;

drop policy if exists "Inventory managers can add materials" on public.inventory_materials;
create policy "Inventory managers can add materials"
on public.inventory_materials for insert to authenticated
with check (public.can_manage_store(department));
drop policy if exists "Inventory managers can update materials" on public.inventory_materials;
create policy "Inventory managers can update materials"
on public.inventory_materials for update to authenticated
using (public.can_manage_store(department))
with check (public.can_manage_store(department));

drop policy if exists "Inventory managers can upload material images" on storage.objects;
create policy "Inventory managers can upload material images"
on storage.objects for insert to authenticated
with check (bucket_id = 'inventory-material-images' and public.can_edit_material_image(name));
drop policy if exists "Inventory managers can remove material images" on storage.objects;
create policy "Inventory managers can remove material images"
on storage.objects for delete to authenticated
using (bucket_id = 'inventory-material-images' and public.can_edit_material_image(name));

-- 3) รับเข้า เบิก นับยอด และแก้ไขรอบรับเข้า: เปลี่ยนเฉพาะการตรวจสิทธิ์ในฟังก์ชันเดิมให้ดูตามคลัง -----------------
do $do$
declare
  v_old constant text := 'not public.has_access_role(array[''super_admin'', ''supply_staff''])';
  v_target record;
  v_source text;
begin
  for v_target in
    select * from (values
      ('public.record_inventory_movement(uuid,text,numeric,text,text,text)', 'not public.can_manage_material(p_material_id)'),
      ('public.receive_inventory_lot(uuid,numeric,date,date,text,text,text)', 'not public.can_manage_material(p_material_id)'),
      ('public.save_material_lot(uuid,uuid,numeric,date,date)', 'not public.can_manage_material(p_material_id)'),
      ('public.record_material_counts(jsonb)', 'exists (select 1 from jsonb_array_elements(p_rows) x where not public.can_manage_material((x->>''id'')::uuid))')
    ) as t(signature, new_check)
  loop
    v_source := pg_get_functiondef(v_target.signature::regprocedure);
    if position(v_target.new_check in v_source) > 0 then continue; end if;
    if position(v_old in v_source) = 0 then raise exception 'ปรับสิทธิ์ของ % ไม่ได้ เพราะเนื้อหาฟังก์ชันไม่ตรงกับที่คาดไว้', v_target.signature; end if;
    execute replace(v_source, v_old, v_target.new_check);
  end loop;
end;
$do$;

-- 4) ใบเบิก: รายการในใบเก็บชื่อและหน่วย ณ วันที่เบิก เพื่อให้พิมพ์ซ้ำได้เหมือนเดิม -----------------------------
create table if not exists public.inventory_issue_slips (
  id uuid primary key default gen_random_uuid(),
  store text not null, -- คลังที่เบิก
  fiscal_year integer not null,
  running_no integer not null,
  number text not null,
  issued_on date not null,
  requester text not null,
  department text not null, -- หน่วยงานที่นำไปใช้
  purpose text,
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (store, fiscal_year, running_no)
);
create index if not exists inventory_issue_slips_store_idx on public.inventory_issue_slips(store, created_at desc);

-- อ่านได้ทุกคนที่มีสิทธิ์อ่านคลังวัสดุ ส่วนการบันทึกทำผ่าน issue_materials เท่านั้น
alter table public.inventory_issue_slips enable row level security;
drop policy if exists "Users with an app role can read issue slips" on public.inventory_issue_slips;
create policy "Users with an app role can read issue slips"
on public.inventory_issue_slips for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
revoke all on public.inventory_issue_slips from anon, authenticated;
grant select on public.inventory_issue_slips to authenticated;

alter table public.inventory_movements add column if not exists slip_id uuid references public.inventory_issue_slips(id) on delete set null;

-- เบิกทั้งใบพร้อมกัน ถ้ารายการใดผิดจะไม่ตัดยอดเลยทั้งใบ · p_lines = [{ "material_id": uuid, "quantity": number }]
create or replace function public.issue_materials(
  p_store text,
  p_lines jsonb,
  p_requester text,
  p_department text,
  p_issued_on date,
  p_purpose text default null
)
returns public.inventory_issue_slips
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requester text := nullif(btrim(p_requester), '');
  v_department text := nullif(btrim(p_department), '');
  v_purpose text := nullif(btrim(p_purpose), '');
  v_year integer;
  v_lines jsonb := '[]'::jsonb;
  v_slip public.inventory_issue_slips;
  m public.inventory_materials;
  r record;
begin
  if auth.uid() is null or not public.can_manage_store(p_store) then
    raise exception 'ไม่มีสิทธิ์เบิกจากคลังนี้';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'เลือกวัสดุอย่างน้อยหนึ่งรายการ';
  end if;
  if v_requester is null then raise exception 'ระบุผู้เบิก'; end if;
  if v_department is null then raise exception 'ระบุหน่วยงานที่นำไปใช้'; end if;
  if p_issued_on is null or p_issued_on > (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'วันที่เบิกไม่ถูกต้อง';
  end if;
  if (select count(*) <> count(distinct (x->>'material_id')::uuid) from jsonb_array_elements(p_lines) x) then
    raise exception 'มีวัสดุซ้ำกันในใบเบิก';
  end if;

  -- ล็อกตามลำดับ id เพื่อไม่ให้ใบเบิกสองใบที่บันทึกพร้อมกันรอกันเอง
  perform 1 from public.inventory_materials
  where id in (select (x->>'material_id')::uuid from jsonb_array_elements(p_lines) x)
  order by id for update;

  for r in
    select (x.value->>'material_id')::uuid as id, (x.value->>'quantity')::numeric(14,3) as quantity
    from jsonb_array_elements(p_lines) with ordinality x(value, n) order by x.n
  loop
    select * into m from public.inventory_materials where id = r.id;
    if not found or m.department <> p_store then raise exception 'มีวัสดุที่ไม่ได้อยู่ในคลังนี้'; end if;
    if r.quantity is null or r.quantity <= 0 then raise exception 'จำนวนของ % ต้องมากกว่าศูนย์', m.name; end if;
    if m.reserved_for is not null and m.reserved_for <> v_department then
      raise exception '% สงวนไว้ให้%', m.name, m.reserved_for;
    end if;
    if m.quantity < r.quantity then
      raise exception '% มีให้เบิก % %', m.name, trim_scale(m.quantity), m.unit;
    end if;
    v_lines := v_lines || jsonb_build_object('material_id', m.id, 'sku', m.sku, 'name', m.name, 'unit', m.unit, 'quantity', trim_scale(r.quantity));
  end loop;

  -- เลขที่ใบเบิกเรียงต่อกันในแต่ละคลังและปีงบประมาณ (เริ่มเดือนตุลาคม)
  v_year := extract(year from p_issued_on)::integer + 543 + case when extract(month from p_issued_on) >= 10 then 1 else 0 end;
  perform pg_advisory_xact_lock(hashtextextended('inventory_issue_slips/' || p_store || '/' || v_year, 0));
  insert into public.inventory_issue_slips(store, fiscal_year, running_no, number, issued_on, requester, department, purpose, lines, actor_id)
  select p_store, v_year, n, case when n < 10000 then lpad(n::text, 4, '0') else n::text end || '/' || v_year, p_issued_on, v_requester, v_department, v_purpose, v_lines, auth.uid()
  from (select coalesce(max(running_no), 0) + 1 as n from public.inventory_issue_slips where store = p_store and fiscal_year = v_year) next
  returning * into v_slip;

  -- การตัดรอบที่หมดอายุก่อนทำโดย trigger ของ inventory_movements
  for r in select (x->>'material_id')::uuid as id, (x->>'quantity')::numeric as quantity from jsonb_array_elements(v_lines) x loop
    update public.inventory_materials set quantity = quantity - r.quantity where id = r.id;
    insert into public.inventory_movements(material_id, transaction_type, quantity, recipient, reference, note, actor_id, slip_id)
    values (r.id, 'issue', r.quantity, v_requester || ' · ' || v_department, 'ใบเบิก ' || v_slip.number, v_purpose, auth.uid(), v_slip.id);
  end loop;
  return v_slip;
end;
$$;
revoke all on function public.issue_materials(text, jsonb, text, text, date, text) from public;
grant execute on function public.issue_materials(text, jsonb, text, text, date, text) to authenticated;

-- 5) เปลี่ยนชื่อหน่วยงานในหน้าตั้งค่าระบบ แล้วคลังและใบเบิกของหน่วยงานนั้นเปลี่ยนตาม ---------------------------
create or replace function public.rename_material_store()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.inventory_materials set department = new.value where department = old.value;
  update public.inventory_materials set reserved_for = new.value where reserved_for = old.value;
  update public.inventory_issue_slips set store = new.value where store = old.value;
  return null;
end;
$$;
revoke all on function public.rename_material_store() from public;
drop trigger if exists system_options_rename_material_store on public.system_options;
create trigger system_options_rename_material_store
after update of value on public.system_options
for each row when (old.option_type = 'departments' and new.value is distinct from old.value)
execute function public.rename_material_store();

commit;

notify pgrst, 'reload schema';

select m.department as "คลัง", count(*) as "จำนวนรายการ",
  case when exists (select 1 from public.system_options o where o.option_type = 'departments' and o.value = m.department)
    then 'พร้อมใช้งาน' else 'ไม่พบชื่อนี้ในหน้าตั้งค่าระบบ' end as "สถานะ"
from public.inventory_materials m group by m.department order by m.department;
