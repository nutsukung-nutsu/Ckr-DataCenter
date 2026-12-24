-- วันที่รับและวันหมดอายุของวัสดุ เก็บแยกตามรอบที่รับเข้า เพราะวัสดุรายการเดียวกันแต่ละรอบหมดอายุไม่พร้อมกัน
-- ต้องรันหลัง 202612240001 และ 202612240002 รันซ้ำได้
begin;

create table if not exists public.inventory_material_lots (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.inventory_materials(id) on delete cascade,
  received_on date not null default (now() at time zone 'Asia/Bangkok')::date,
  expires_on date, -- ว่าง = ไม่ระบุวันหมดอายุ
  quantity numeric(14,3) not null check (quantity > 0),
  remaining numeric(14,3) not null check (remaining >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_on is null or expires_on >= received_on)
);
create index if not exists inventory_material_lots_material_idx on public.inventory_material_lots(material_id) where remaining > 0;
create index if not exists inventory_material_lots_expiry_idx on public.inventory_material_lots(expires_on) where remaining > 0;

drop trigger if exists inventory_material_lots_set_updated_at on public.inventory_material_lots;
create trigger inventory_material_lots_set_updated_at
before update on public.inventory_material_lots
for each row execute function public.set_inventory_material_updated_at();

-- อ่านได้ทุกคนที่มีสิทธิ์อ่านคลังวัสดุ ส่วนการแก้ไขทำผ่านฟังก์ชันด้านล่างเท่านั้น
alter table public.inventory_material_lots enable row level security;
drop policy if exists "Users with an app role can read material lots" on public.inventory_material_lots;
create policy "Users with an app role can read material lots"
on public.inventory_material_lots for select to authenticated
using (exists (select 1 from public.inventory_materials m where m.id = material_id));
revoke all on public.inventory_material_lots from anon, authenticated;
grant select on public.inventory_material_lots to authenticated;

-- เบิกออก (รวมถึงยอดที่ลดลงจากการนับ) ตัดจากรอบที่หมดอายุก่อน
create or replace function public.consume_material_lots()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_left numeric(14,3) := new.quantity;
  v_take numeric(14,3);
begin
  for r in
    select id, remaining from public.inventory_material_lots
    where material_id = new.material_id and remaining > 0
    order by expires_on nulls last, received_on, created_at
    for update
  loop
    exit when v_left <= 0;
    v_take := least(r.remaining, v_left);
    update public.inventory_material_lots set remaining = remaining - v_take where id = r.id;
    v_left := v_left - v_take;
  end loop;
  return null;
end;
$$;
revoke all on function public.consume_material_lots() from public;
drop trigger if exists inventory_movements_consume_lots on public.inventory_movements;
create trigger inventory_movements_consume_lots
after insert on public.inventory_movements
for each row when (new.transaction_type = 'issue')
execute function public.consume_material_lots();

-- รับเข้าพร้อมวันที่รับและวันหมดอายุ
create or replace function public.receive_inventory_lot(
  p_material_id uuid,
  p_quantity numeric,
  p_received_on date,
  p_expires_on date default null,
  p_recipient text default null,
  p_reference text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not public.has_access_role(array['super_admin', 'supply_staff']) then
    raise exception 'ไม่มีสิทธิ์จัดการคลังวัสดุ';
  end if;
  if p_received_on is null then raise exception 'ระบุวันที่รับ'; end if;
  if p_expires_on < p_received_on then raise exception 'วันหมดอายุต้องไม่ก่อนวันที่รับ'; end if;
  perform public.record_inventory_movement(p_material_id, 'receive', p_quantity, p_recipient, p_reference, p_note);
  insert into public.inventory_material_lots(material_id, received_on, expires_on, quantity, remaining, created_by)
  values (p_material_id, p_received_on, p_expires_on, p_quantity, p_quantity, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.receive_inventory_lot(uuid, numeric, date, date, text, text, text) from public;
grant execute on function public.receive_inventory_lot(uuid, numeric, date, date, text, text, text) to authenticated;

-- แก้ไขรอบเดิม (p_id) หรือระบุวันที่ให้ยอดที่มีอยู่แล้วแต่ยังไม่มีวันที่ (p_id ว่าง) โดยยอดคงเหลือรวมไม่เปลี่ยน
create or replace function public.save_material_lot(
  p_id uuid,
  p_material_id uuid,
  p_quantity numeric,
  p_received_on date,
  p_expires_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_stock numeric(14,3);
  v_other numeric(14,3);
begin
  if auth.uid() is null or not public.has_access_role(array['super_admin', 'supply_staff']) then
    raise exception 'ไม่มีสิทธิ์จัดการคลังวัสดุ';
  end if;
  if p_received_on is null then raise exception 'ระบุวันที่รับ'; end if;
  if p_expires_on < p_received_on then raise exception 'วันหมดอายุต้องไม่ก่อนวันที่รับ'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'จำนวนต้องมากกว่าศูนย์'; end if;

  select quantity into v_stock from public.inventory_materials where id = p_material_id for update;
  if not found then raise exception 'ไม่พบวัสดุในคลัง'; end if;
  select coalesce(sum(remaining), 0) into v_other from public.inventory_material_lots
  where material_id = p_material_id and id is distinct from p_id;
  if v_other + p_quantity > v_stock then
    raise exception 'จำนวนรวมทุกรอบเกินยอดคงเหลือ (ระบุได้ไม่เกิน %)', trim_scale(v_stock - v_other);
  end if;

  if p_id is null then
    insert into public.inventory_material_lots(material_id, received_on, expires_on, quantity, remaining, created_by)
    values (p_material_id, p_received_on, p_expires_on, p_quantity, p_quantity, auth.uid())
    returning id into v_id;
  else
    update public.inventory_material_lots
    set received_on = p_received_on, expires_on = p_expires_on, remaining = p_quantity, quantity = greatest(quantity, p_quantity)
    where id = p_id and material_id = p_material_id
    returning id into v_id;
    if v_id is null then raise exception 'ไม่พบรอบรับเข้านี้'; end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.save_material_lot(uuid, uuid, numeric, date, date) from public;
grant execute on function public.save_material_lot(uuid, uuid, numeric, date, date) to authenticated;

commit;

notify pgrst, 'reload schema';

select 'พร้อมใช้งาน' as "สถานะ", count(*) as "จำนวนรอบ" from public.inventory_material_lots;
