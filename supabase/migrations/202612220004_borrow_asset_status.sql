-- สถานะครุภัณฑ์เปลี่ยนตามการยืม-คืน: ส่งมอบแล้ว = อยู่ระหว่างยืม-คืน, คืนแล้ว = พร้อมใช้งาน (คืนชำรุด = ซ่อมบำรุง)
-- Run once in Supabase SQL Editor after 202612220003_borrow_return.sql. Safe to re-run.
begin;

do $$ begin
  if to_regclass('public.borrow_loans') is null then
    raise exception 'ยังไม่มีตารางยืม-คืน กรุณารัน 202612220003_borrow_return.sql ก่อน';
  end if;
end $$;

insert into public.system_options(option_type, value, sort_order) values
  ('asset_statuses', 'อยู่ระหว่างยืม-คืน', 7),
  ('asset_statuses', 'พร้อมใช้งาน', 0),
  ('asset_statuses', 'ซ่อมบำรุง', 3)
on conflict (option_type, value) do nothing;

-- เปลี่ยนเฉพาะเมื่อสถานะปลายทางยังมีในตั้งค่าระบบ เพื่อไม่ให้การรับคืนล้มเหลว
create or replace function public.borrow_set_asset_status(p_item uuid, p_status text, p_only_from text default null)
returns void language sql security definer set search_path = public as $$
  update public.it_assets a set status = p_status
  from public.borrow_items i
  where i.id = p_item and i.kind = 'asset' and a.id = i.asset_id
    and a.status is distinct from p_status
    and (p_only_from is null or a.status = p_only_from)
    and exists (select 1 from public.system_options where option_type = 'asset_statuses' and value = p_status)
$$;

create or replace function public.borrow_loan_asset_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare line jsonb; cond text;
begin
  for line in select x from jsonb_array_elements(new.lines) x loop
    if new.state = 'out' and public.borrow_line_left(line) > 0 then
      perform public.borrow_set_asset_status((line ->> 'item')::uuid, 'อยู่ระหว่างยืม-คืน');
    elsif public.borrow_line_left(line) = 0 then
      -- ของสูญหายคงสถานะเดิมไว้ให้เจ้าหน้าที่ตัดสินใจ
      cond := line -> 'returns' -> -1 ->> 'cond';
      if cond in ('ปกติ', 'ชำรุด') then
        perform public.borrow_set_asset_status((line ->> 'item')::uuid,
          case cond when 'ปกติ' then 'พร้อมใช้งาน' else 'ซ่อมบำรุง' end, 'อยู่ระหว่างยืม-คืน');
      end if;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists borrow_loan_asset_status on public.borrow_loans;
create trigger borrow_loan_asset_status after insert or update of state, lines on public.borrow_loans
for each row execute function public.borrow_loan_asset_status();

-- กด "ซ่อมแล้ว" ในหน้ายืม-คืน ให้กลับเป็นพร้อมใช้งาน
create or replace function public.borrow_item_repaired()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.borrow_set_asset_status(new.id, 'พร้อมใช้งาน', 'ซ่อมบำรุง');
  return new;
end $$;
drop trigger if exists borrow_item_repaired on public.borrow_items;
create trigger borrow_item_repaired after update of broken on public.borrow_items
for each row when (old.broken > 0 and new.broken = 0) execute function public.borrow_item_repaired();

revoke all on function public.borrow_set_asset_status(uuid, text, text) from public, anon, authenticated;

-- ใบยืมที่ส่งมอบไปแล้วก่อนรันไฟล์นี้
select public.borrow_set_asset_status((x ->> 'item')::uuid, 'อยู่ระหว่างยืม-คืน')
from public.borrow_loans l cross join lateral jsonb_array_elements(l.lines) x
where l.state = 'out' and public.borrow_line_left(x) > 0;

commit;
