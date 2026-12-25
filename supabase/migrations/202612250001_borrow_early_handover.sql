-- ส่งมอบของก่อนถึงวันยืมไม่ได้ และคืนใบที่ถูกส่งมอบล่วงหน้าไปแล้วให้กลับเป็น "จองไว้"
-- Run once in Supabase SQL Editor after 202612220004. Safe to re-run.
begin;

create or replace function public.borrow_block_early_handover()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.start_date > public.borrow_today() then
    raise exception 'ยังไม่ถึงวันยืม ส่งมอบได้ตั้งแต่วันที่ %', public.borrow_thai_date(new.start_date);
  end if;
  return new;
end $$;
drop trigger if exists borrow_block_early_handover on public.borrow_loans;
create trigger borrow_block_early_handover before update of state on public.borrow_loans
for each row when (new.state = 'out' and old.state is distinct from 'out')
execute function public.borrow_block_early_handover();
revoke all on function public.borrow_block_early_handover() from public, anon, authenticated;

-- ใบที่สถานะเป็นส่งมอบแล้วทั้งที่ยังไม่ถึงวันยืม และยังไม่มีการคืน
with fixed as (
  update public.borrow_loans l set state = 'booked',
    events = l.events || jsonb_build_object('at', now(), 'by', 'ระบบ', 'type', 'record', 'text', 'ปรับกลับเป็นจองไว้ เพราะยังไม่ถึงวันยืม')
  where l.state = 'out' and l.start_date > public.borrow_today()
    and not exists (select 1 from jsonb_array_elements(l.lines) x where jsonb_array_length(x -> 'returns') > 0)
  returning l.id, l.lines
)
-- สถานะครุภัณฑ์กลับเป็นพร้อมใช้งาน ถ้าไม่มีใบอื่นยืมชิ้นนั้นอยู่จริง
select public.borrow_set_asset_status((x ->> 'item')::uuid, 'พร้อมใช้งาน', 'อยู่ระหว่างยืม-คืน')
from fixed f cross join lateral jsonb_array_elements(f.lines) x
where not exists (
  select 1 from public.borrow_loans o cross join lateral jsonb_array_elements(o.lines) y
  where o.id not in (select id from fixed) and o.state = 'out' and o.start_date <= public.borrow_today()
    and y ->> 'item' = x ->> 'item' and public.borrow_line_left(y) > 0
);

commit;
