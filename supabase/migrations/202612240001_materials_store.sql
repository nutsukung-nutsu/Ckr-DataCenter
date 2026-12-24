-- คลังวัสดุ: ประเภทย่อย วัสดุที่สงวนไว้ให้หน่วยงานเดียว และการนับยอด
begin;

alter table public.inventory_materials
  add column if not exists material_type text,
  add column if not exists reserved_for text,
  add column if not exists compatible_models text, -- เครื่องพิมพ์ที่ใช้หมึกหรือดรัมนี้ได้ คั่นด้วยจุลภาค
  add column if not exists counted_at timestamptz; -- ว่าง = ยังไม่เคยลงยอด (ต่างจากวัสดุที่หมด)

create index if not exists inventory_materials_type_idx on public.inventory_materials(category, material_type);

-- ตัวเลือก "ประเภทวัสดุ" และ "สถานที่จัดเก็บวัสดุ" ในหน้าตั้งค่าระบบ (department_id = หมวดหมู่วัสดุที่ประเภทนั้นอยู่)
alter table public.system_options drop constraint if exists system_options_option_type_check;
alter table public.system_options add constraint system_options_option_type_check
  check (option_type in ('asset_categories','asset_types','asset_statuses','locations','departments','buildings','floors','assignees','material_categories','material_types','material_locations','ink_types','material_units'));

-- สถานที่จัดเก็บที่ใช้อยู่แล้วในคลังวัสดุ นำมาเป็นตัวเลือกตั้งต้น
insert into public.system_options (option_type, value)
select distinct 'material_locations', trim(location) from public.inventory_materials where length(trim(location)) between 1 and 100
on conflict (option_type, value) do nothing;

-- รายการเดิมที่เคยมียอดหรือเคยรับเข้า/เบิก ถือว่าลงยอดแล้ว
update public.inventory_materials m
set counted_at = m.updated_at
where m.counted_at is null
  and (m.quantity > 0 or exists (select 1 from public.inventory_movements v where v.material_id = m.id));

-- รับเข้าหรือเบิกครั้งแรก ถือว่าลงยอดแล้วเช่นกัน
create or replace function public.mark_inventory_material_counted()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.quantity is distinct from old.quantity then
    new.counted_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists inventory_materials_mark_counted on public.inventory_materials;
create trigger inventory_materials_mark_counted
before update on public.inventory_materials
for each row execute function public.mark_inventory_material_counted();

-- บันทึกยอดนับหลายรายการพร้อมกัน: [{ "id": uuid, "counted": number|null, "unit": text, "minimum": number, "location": text }]
-- ส่วนต่างจากยอดเดิมลงในประวัติรับเข้า/เบิกจ่าย ถ้ามีรายการใดผิดจะไม่บันทึกทั้งชุด
create or replace function public.record_material_counts(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  v_id uuid;
  v_counted numeric(14,3);
  v_minimum numeric(14,3);
  v_unit text;
  v_old numeric(14,3);
  v_first boolean;
  v_done integer := 0;
begin
  if auth.uid() is null or not public.has_access_role(array['super_admin', 'supply_staff']) then
    raise exception 'ไม่มีสิทธิ์จัดการคลังวัสดุ';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'รูปแบบข้อมูลยอดนับไม่ถูกต้อง';
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    v_id := (r->>'id')::uuid;
    v_counted := (r->>'counted')::numeric;
    v_minimum := (r->>'minimum')::numeric;
    v_unit := nullif(trim(r->>'unit'), '');
    if v_counted < 0 or v_minimum < 0 then raise exception 'จำนวนต้องไม่ติดลบ'; end if;

    select quantity, counted_at is null into v_old, v_first
    from public.inventory_materials where id = v_id for update;
    if not found then raise exception 'ไม่พบวัสดุในคลัง'; end if;

    update public.inventory_materials
    set quantity = coalesce(v_counted, quantity),
        minimum_quantity = coalesce(v_minimum, minimum_quantity),
        unit = coalesce(v_unit, unit),
        location = case when r ? 'location' then nullif(trim(r->>'location'), '') else location end,
        counted_at = case when v_counted is null then counted_at else now() end
    where id = v_id;

    if v_counted is not null and v_counted <> v_old then
      insert into public.inventory_movements(material_id, transaction_type, quantity, recipient, note, actor_id)
      values (v_id, case when v_counted > v_old then 'receive' else 'issue' end, abs(v_counted - v_old),
        case when v_first then 'ยอดตั้งต้น' else 'ปรับตามยอดนับ' end,
        'นับได้ ' || trim_scale(v_counted) || ' จากยอดเดิม ' || trim_scale(v_old), auth.uid());
    end if;
    v_done := v_done + 1;
  end loop;
  return v_done;
end;
$$;
revoke all on function public.record_material_counts(jsonb) from public;
grant execute on function public.record_material_counts(jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
