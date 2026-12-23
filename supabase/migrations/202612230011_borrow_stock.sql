-- คลังวัสดุอุปกรณ์ของหน่วยงาน: รับเข้า ตัดออก แก้ชื่อ/หน่วยนับ และประวัติการรับเข้า-ตัดออก
-- Run once in Supabase SQL Editor after 202612220003_borrow_return.sql. Safe to re-run.
begin;

create table if not exists public.borrow_moves (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.borrow_items(id) on delete cascade,
  delta integer not null,
  after_qty integer not null,
  reason text not null,
  by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists borrow_moves_item_idx on public.borrow_moves(item_id, created_at);

-- อ่านได้เหมือนรายการของ เขียนผ่านฟังก์ชันเท่านั้น
alter table public.borrow_moves enable row level security;
drop policy if exists "Active accounts read borrow moves" on public.borrow_moves;
create policy "Active accounts read borrow moves" on public.borrow_moves for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
revoke all on public.borrow_moves from anon, authenticated;
grant select on public.borrow_moves to authenticated;

-- วัสดุที่เพิ่มใหม่ ลงประวัติบรรทัดแรกให้เอง
create or replace function public.borrow_log_new_supply()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.borrow_moves(item_id, delta, after_qty, reason, by_name)
  values (new.id, new.qty, new.qty, 'เพิ่มเข้าคลัง', coalesce(public.current_user_display_name(), ''));
  return new;
end $$;
drop trigger if exists borrow_log_new_supply on public.borrow_items;
create trigger borrow_log_new_supply after insert on public.borrow_items
for each row when (new.kind = 'supply') execute function public.borrow_log_new_supply();

create or replace function public.borrow_stock_adjust(p_item uuid, p_delta integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare i public.borrow_items; spare int; why text := left(btrim(coalesce(p_reason, '')), 200);
begin
  select * into i from public.borrow_items where id = p_item and kind = 'supply' and active for update;
  if not found then raise exception 'ไม่พบรายการนี้'; end if;
  if not coalesce(public.can_edit_department(i.department), false) then raise exception 'ไม่มีสิทธิ์แก้ไขคลังของหน่วยงานนี้'; end if;
  if coalesce(p_delta, 0) = 0 or why = '' then raise exception 'กรอกจำนวนและเหตุผลให้ครบ'; end if;
  -- ตัดออกได้ไม่เกินของที่ว่างทุกวันนับจากวันนี้ (ไม่รวมของที่ถูกยืม จองไว้ หรือชำรุด)
  spare := public.borrow_available(p_item, public.borrow_today(), public.borrow_today() + 3650);
  if -p_delta > spare then raise exception 'ตัดออกได้ไม่เกิน % % (ไม่รวมของที่ถูกยืม จองไว้ หรือชำรุด)', spare, i.unit; end if;
  update public.borrow_items set qty = qty + p_delta where id = p_item;
  insert into public.borrow_moves(item_id, delta, after_qty, reason, by_name)
  values (p_item, p_delta, i.qty + p_delta, why, coalesce(public.current_user_display_name(), ''));
end $$;

create or replace function public.borrow_stock_edit(p_item uuid, p_name text, p_unit text)
returns void language plpgsql security definer set search_path = public as $$
declare i public.borrow_items;
begin
  select * into i from public.borrow_items where id = p_item and kind = 'supply' and active for update;
  if not found then raise exception 'ไม่พบรายการนี้'; end if;
  if not coalesce(public.can_edit_department(i.department), false) then raise exception 'ไม่มีสิทธิ์แก้ไขคลังของหน่วยงานนี้'; end if;
  if btrim(coalesce(p_name, '')) = '' or btrim(coalesce(p_unit, '')) = '' then raise exception 'กรอกชื่อและหน่วยนับ'; end if;
  if exists (select 1 from public.borrow_items where id <> p_item and kind = 'supply' and active and department = i.department and lower(name) = lower(btrim(p_name))) then
    raise exception 'หน่วยงานนี้มีรายการชื่อนี้แล้ว';
  end if;
  update public.borrow_items set name = btrim(p_name), unit = btrim(p_unit) where id = p_item;
end $$;

revoke all on function public.borrow_stock_adjust(uuid, integer, text), public.borrow_stock_edit(uuid, text, text) from public, anon;
grant execute on function public.borrow_stock_adjust(uuid, integer, text), public.borrow_stock_edit(uuid, text, text) to authenticated;

commit;
