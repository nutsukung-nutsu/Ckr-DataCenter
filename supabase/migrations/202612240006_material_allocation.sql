-- จัดสรรวัสดุให้หน่วยงาน: ยอดออกจากคลังต้นทางเมื่อจัดสรร และเข้าคลังปลายทางเมื่อหน่วยงานกดรับ พร้อมวันหมดอายุเดิม
-- ก่อนหน่วยงานกดรับ ต้นทางยกเลิกได้ ยอดจะกลับเข้าคลังต้นทาง ประวัติเก็บทั้งสองคลัง
-- ต้องรันหลัง 202612240005 รันซ้ำได้ ยอดคงเหลือและประวัติเดิมไม่เปลี่ยน
begin;

-- 1) ใบจัดสรรเก็บรวมกับใบเบิก: store = คลังต้นทาง, department = คลังปลายทาง, requester = ผู้จัดสรร ------------------
alter table public.inventory_issue_slips add column if not exists kind text not null default 'issue';
alter table public.inventory_issue_slips add column if not exists receiver text; -- ผู้รับวัสดุ บันทึกเมื่อกดรับ
alter table public.inventory_issue_slips add column if not exists status text not null default 'done'; -- ใบเบิก = done
alter table public.inventory_issue_slips add column if not exists closed_at timestamptz; -- เวลาที่กดรับหรือยกเลิก
alter table public.inventory_issue_slips add column if not exists closed_by text; -- บัญชีที่กดรับหรือยกเลิก
alter table public.inventory_issue_slips add column if not exists lots jsonb not null default '[]'::jsonb; -- วันที่รับและวันหมดอายุของวัสดุที่อยู่ระหว่างส่ง
alter table public.inventory_issue_slips drop constraint if exists inventory_issue_slips_status_check;
alter table public.inventory_issue_slips add constraint inventory_issue_slips_status_check
check ((kind = 'issue' and status = 'done') or (kind = 'allocate' and status in ('pending', 'received', 'cancelled')));
alter table public.inventory_issue_slips drop constraint if exists inventory_issue_slips_kind_check;
alter table public.inventory_issue_slips add constraint inventory_issue_slips_kind_check check (kind in ('issue', 'allocate'));
alter table public.inventory_issue_slips drop constraint if exists inventory_issue_slips_store_fiscal_year_running_no_key;
create unique index if not exists inventory_issue_slips_kind_number_key on public.inventory_issue_slips(kind, store, fiscal_year, running_no);
create index if not exists inventory_issue_slips_allocated_to_idx on public.inventory_issue_slips(department, created_at desc) where kind = 'allocate';

-- เลขที่ใบเบิกนับเฉพาะใบเบิก ไม่นับใบจัดสรร
do $do$
declare
  v_old constant text := 'from public.inventory_issue_slips where store = p_store and fiscal_year = v_year';
  v_new constant text := 'from public.inventory_issue_slips where kind = ''issue'' and store = p_store and fiscal_year = v_year';
  v_source text := pg_get_functiondef('public.issue_materials(text,jsonb,text,text,date,text)'::regprocedure);
begin
  if position(v_new in v_source) > 0 then return; end if;
  if position(v_old in v_source) = 0 then raise exception 'ปรับเลขที่ใบเบิกไม่ได้ เพราะเนื้อหาฟังก์ชันไม่ตรงกับที่คาดไว้'; end if;
  execute replace(v_source, v_old, v_new);
end;
$do$;

-- 2) จัดสรรทั้งใบพร้อมกัน ถ้ารายการใดผิดจะไม่ตัดยอดเลยทั้งใบ -------------------------------------------------
-- ผู้ดูแลระบบและพัสดุจัดสรรได้จากทุกคลัง เจ้าหน้าที่ไอทีจัดสรรได้จากคลังของหน่วยงานที่กำหนดให้บัญชีนั้น
-- ผู้ลงข้อมูลหน่วยงานเบิกใช้ในคลังของตนได้ แต่จัดสรรให้หน่วยงานอื่นไม่ได้
-- p_lines = [{ "material_id": uuid ของวัสดุในคลังต้นทาง, "quantity": number }]
create or replace function public.allocate_materials(
  p_store text,
  p_department text,
  p_lines jsonb,
  p_issued_on date,
  p_purpose text default null
)
returns public.inventory_issue_slips
language plpgsql
security definer
set search_path = public
as $$
declare
  v_department text := nullif(btrim(p_department), '');
  v_purpose text := nullif(btrim(p_purpose), '');
  v_actor text;
  v_year integer;
  v_lines jsonb := '[]'::jsonb;
  v_slip public.inventory_issue_slips;
  v_lots jsonb := '[]'::jsonb;
  v_left numeric(14,3);
  v_take numeric(14,3);
  m public.inventory_materials;
  r record;
  lot record;
begin
  if auth.uid() is null or not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']) or not public.can_manage_store(p_store) then
    raise exception 'ไม่มีสิทธิ์จัดสรรจากคลังนี้';
  end if;
  select coalesce(nullif(btrim(full_name), ''), email) into v_actor from public.user_roles where user_id = auth.uid();

  if v_department is null then raise exception 'เลือกหน่วยงานที่รับจัดสรร'; end if;
  if v_department = p_store then raise exception 'หน่วยงานที่รับจัดสรรต้องไม่ใช่คลังเดียวกัน'; end if;
  if not exists (select 1 from public.system_options where option_type = 'departments' and value = v_department) then
    raise exception 'ไม่พบหน่วยงานนี้ในหน้าตั้งค่าระบบ';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'เลือกวัสดุอย่างน้อยหนึ่งรายการ';
  end if;
  if p_issued_on is null or p_issued_on > (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'วันที่จัดสรรไม่ถูกต้อง';
  end if;
  if (select count(*) <> count(distinct (x->>'material_id')::uuid) from jsonb_array_elements(p_lines) x) then
    raise exception 'มีวัสดุซ้ำกันในใบจัดสรร';
  end if;

  -- ล็อกตามลำดับ id เพื่อไม่ให้ใบที่บันทึกพร้อมกันรอกันเอง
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
      raise exception '% มีให้จัดสรร % %', m.name, trim_scale(m.quantity), m.unit;
    end if;
    v_lines := v_lines || jsonb_build_object('material_id', m.id, 'sku', m.sku, 'name', m.name, 'unit', m.unit, 'quantity', trim_scale(r.quantity));

    -- จำวันที่รับและวันหมดอายุไว้กับใบ ลำดับเดียวกับ consume_material_lots ที่ตัดรอบของคลังต้นทาง
    v_left := r.quantity;
    for lot in
      select received_on, expires_on, remaining from public.inventory_material_lots
      where material_id = r.id and remaining > 0
      order by expires_on nulls last, received_on, created_at
    loop
      exit when v_left <= 0;
      v_take := least(lot.remaining, v_left);
      v_lots := v_lots || jsonb_build_object('material_id', r.id, 'received_on', lot.received_on, 'expires_on', lot.expires_on, 'quantity', trim_scale(v_take));
      v_left := v_left - v_take;
    end loop;
  end loop;

  -- เลขที่ใบจัดสรรเรียงต่อกันในแต่ละคลังต้นทางและปีงบประมาณ แยกจากเลขที่ใบเบิก
  v_year := extract(year from p_issued_on)::integer + 543 + case when extract(month from p_issued_on) >= 10 then 1 else 0 end;
  perform pg_advisory_xact_lock(hashtextextended('inventory_issue_slips/allocate/' || p_store || '/' || v_year, 0));
  insert into public.inventory_issue_slips(kind, store, fiscal_year, running_no, number, issued_on, requester, department, purpose, lines, lots, status, actor_id)
  select 'allocate', p_store, v_year, n, 'จส ' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end || '/' || v_year,
    p_issued_on, v_actor, v_department, v_purpose, v_lines, v_lots, 'pending', auth.uid()
  from (select coalesce(max(running_no), 0) + 1 as n from public.inventory_issue_slips where kind = 'allocate' and store = p_store and fiscal_year = v_year) next
  returning * into v_slip;

  for r in select (x->>'material_id')::uuid as id, (x->>'quantity')::numeric as quantity from jsonb_array_elements(v_lines) x loop
    update public.inventory_materials set quantity = quantity - r.quantity where id = r.id;
    insert into public.inventory_movements(material_id, transaction_type, quantity, recipient, reference, note, actor_id, slip_id)
    values (r.id, 'issue', r.quantity, 'จัดสรรให้' || v_department, 'ใบจัดสรร ' || v_slip.number, v_purpose, auth.uid(), v_slip.id);
  end loop;
  return v_slip;
end;
$$;
revoke all on function public.allocate_materials(text, text, jsonb, date, text) from public;
grant execute on function public.allocate_materials(text, text, jsonb, date, text) to authenticated;

-- 3) ปิดใบจัดสรรที่รอรับ: หน่วยงานปลายทางกดรับ หรือคลังต้นทางยกเลิก ทำได้ครั้งเดียว ----------------------------
create or replace function public.close_allocation(p_slip_id uuid, p_action text, p_receiver text default null)
returns public.inventory_issue_slips
language plpgsql
security definer
set search_path = public
as $$
declare
  v_receiver text := nullif(btrim(p_receiver), '');
  v_slip public.inventory_issue_slips;
  v_store text; -- คลังที่ยอดเข้า
  v_actor text;
  v_recipient text;
  v_target uuid;
  r record;
begin
  if p_action is null or p_action not in ('receive', 'cancel') then raise exception 'คำสั่งไม่ถูกต้อง'; end if;
  select * into v_slip from public.inventory_issue_slips where id = p_slip_id and kind = 'allocate' for update;
  if not found then raise exception 'ไม่พบใบจัดสรรนี้'; end if;

  if p_action = 'receive' then
    if auth.uid() is null or not public.can_manage_store(v_slip.department) then raise exception 'ไม่มีสิทธิ์รับการจัดสรรของหน่วยงานนี้'; end if;
    v_store := v_slip.department; v_recipient := 'รับจัดสรรจาก' || v_slip.store;
  else
    if auth.uid() is null or not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']) or not public.can_manage_store(v_slip.store) then
      raise exception 'ไม่มีสิทธิ์ยกเลิกใบจัดสรรนี้';
    end if;
    v_store := v_slip.store; v_recipient := 'ยกเลิกการจัดสรรให้' || v_slip.department;
  end if;
  if v_slip.status = 'received' then raise exception 'ใบจัดสรรนี้รับเข้าคลังแล้ว'; end if;
  if v_slip.status = 'cancelled' then raise exception 'ใบจัดสรรนี้ถูกยกเลิกแล้ว'; end if;
  if p_action = 'receive' and v_receiver is null then raise exception 'ระบุผู้รับวัสดุ'; end if;
  select coalesce(nullif(btrim(full_name), ''), email) into v_actor from public.user_roles where user_id = auth.uid();

  -- เปิดวัสดุในคลังที่ยอดเข้า แล้วล็อกตามลำดับ id
  insert into public.inventory_materials(list_id, department, created_by)
  select s.list_id, v_store, auth.uid() from public.inventory_materials s
  where s.id in (select (x->>'material_id')::uuid from jsonb_array_elements(v_slip.lines) x)
  order by s.list_id
  on conflict (department, list_id) do nothing;
  perform 1 from public.inventory_materials t
  where t.department = v_store and t.list_id in (
    select s.list_id from public.inventory_materials s where s.id in (select (x->>'material_id')::uuid from jsonb_array_elements(v_slip.lines) x)
  )
  order by t.id for update;

  for r in select (x->>'material_id')::uuid as id, (x->>'quantity')::numeric as quantity from jsonb_array_elements(v_slip.lines) x loop
    select t.id into strict v_target from public.inventory_materials t
    join public.inventory_materials s on s.list_id = t.list_id where s.id = r.id and t.department = v_store;
    update public.inventory_materials set quantity = quantity + r.quantity, counted_at = coalesce(counted_at, now()) where id = v_target;
    insert into public.inventory_movements(material_id, transaction_type, quantity, recipient, reference, note, actor_id, slip_id)
    values (v_target, 'receive', r.quantity, v_recipient, 'ใบจัดสรร ' || v_slip.number, v_slip.purpose, auth.uid(), v_slip.id);
    insert into public.inventory_material_lots(material_id, received_on, expires_on, quantity, remaining, created_by)
    select v_target, (l->>'received_on')::date, (l->>'expires_on')::date, (l->>'quantity')::numeric, (l->>'quantity')::numeric, auth.uid()
    from jsonb_array_elements(v_slip.lots) l where (l->>'material_id')::uuid = r.id;
  end loop;

  update public.inventory_issue_slips
  set status = case p_action when 'receive' then 'received' else 'cancelled' end,
    receiver = case p_action when 'receive' then v_receiver end, closed_at = now(), closed_by = v_actor
  where id = v_slip.id returning * into v_slip;
  return v_slip;
end;
$$;
revoke all on function public.close_allocation(uuid, text, text) from public;
grant execute on function public.close_allocation(uuid, text, text) to authenticated;

-- 4) เปลี่ยนชื่อหน่วยงานแล้ว ใบจัดสรรของคลังปลายทางเปลี่ยนตาม --------------------------------------------------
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
  update public.inventory_issue_slips set department = new.value where kind = 'allocate' and department = old.value;
  return null;
end;
$$;

commit;

notify pgrst, 'reload schema';

select 'จัดสรรวัสดุให้หน่วยงาน' as "ส่วน", 'พร้อมใช้งาน' as "สถานะ",
  (select count(*) from public.inventory_issue_slips where kind = 'issue') as "ใบเบิกเดิม",
  (select count(*) from public.inventory_issue_slips where kind = 'allocate') as "ใบจัดสรร";
