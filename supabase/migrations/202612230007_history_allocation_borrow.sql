-- ประวัติการบันทึกข้อมูลของครุภัณฑ์: เพิ่มรายการจัดสรร รับคืน ยืม และคืนของยืม
-- รันใน Supabase SQL Editor หลัง 202612230006_allocation_status.sql (รันซ้ำได้)
begin;

alter table public.it_asset_history drop constraint if exists it_asset_history_action_check;
alter table public.it_asset_history add constraint it_asset_history_action_check
  check (action in ('insert', 'update', 'delete', 'inspect', 'move', 'allocate', 'alloc_return', 'borrow', 'borrow_return'));

-- เก็บเฉพาะช่องที่ค่าเปลี่ยน
create or replace function public.history_diff(p_old jsonb, p_new jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(n.key, jsonb_build_object('old', p_old -> n.key, 'new', n.value)), '{}'::jsonb)
  from jsonb_each(p_new) n where coalesce(p_old ->> n.key, '') is distinct from coalesce(n.value #>> '{}', '')
$$;

create or replace function public.allocation_ledger_history(l public.allocation_ledger)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('no', l.no, 'on', l.moved_on, 'to', l.to_dept, 'person', l.person, 'note', l.note,
    'fields', public.history_diff(
      jsonb_build_object('department', l.from_dept, 'assignee', l.from_person, 'location', l.from_location, 'building', l.from_building, 'floor', l.from_floor, 'status', l.from_status),
      jsonb_build_object('department', l.to_dept, 'assignee', l.person, 'location', l.location,
        'building', coalesce(nullif(l.building, ''), l.from_building), 'floor', coalesce(nullif(l.floor, ''), l.from_floor), 'status', l.status)))
$$;

-- ทำงานก่อนที่ทะเบียนจะถูกแก้ แล้วกันไม่ให้บันทึกเป็น "แก้ไข" ซ้ำอีกรายการ
create or replace function public.allocation_log_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name, changed_at)
  values (new.asset_id, new.code, new.name, case new.act when 'grant' then 'allocate' else 'alloc_return' end,
    public.allocation_ledger_history(new), auth.uid(), new.by_name, new.at);
  perform set_config('app.asset_move', '1', true);
  return new;
end $$;
drop trigger if exists allocation_log_history on public.allocation_ledger;
create trigger allocation_log_history after insert on public.allocation_ledger
for each row when (new.act in ('grant', 'return')) execute function public.allocation_log_history();

create or replace function public.borrow_log_history()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  line jsonb; prev jsonb; a public.it_assets; cond text; was_left integer; lent boolean; back boolean;
  who text := public.current_user_display_name();
begin
  for line in select x from jsonb_array_elements(new.lines) x loop
    select s.* into a from public.borrow_items i join public.it_assets s on s.id = i.asset_id
      where i.id = (line ->> 'item')::uuid and i.kind = 'asset';
    if not found then continue; end if;
    prev := null;
    if tg_op = 'UPDATE' then
      select x into prev from jsonb_array_elements(old.lines) x where x ->> 'item' = line ->> 'item' limit 1;
    end if;
    was_left := case when prev is null then 1 else public.borrow_line_left(prev) end;
    -- ส่งมอบของ หรือบันทึกย้อนหลังที่คืนแล้ว
    lent := case when tg_op = 'INSERT' then new.state in ('out', 'returned') else new.state = 'out' and old.state is distinct from 'out' end;
    back := was_left > 0 and public.borrow_line_left(line) = 0;
    cond := line -> 'returns' -> -1 ->> 'cond';
    if lent then
      insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
      values (a.id, a.asset_code, a.name, 'borrow', jsonb_build_object('no', new.no, 'on', new.start_date, 'due', new.due_date,
        'person', new.borrower, 'to', new.borrower_dept, 'note', new.purpose,
        'fields', case when new.state = 'out' then public.history_diff(jsonb_build_object('status', a.status), jsonb_build_object('status', 'อยู่ระหว่างยืม-คืน')) else '{}'::jsonb end), auth.uid(), who);
      perform set_config('app.asset_move', '1', true);
    end if;
    if back then
      insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
      values (a.id, a.asset_code, a.name, 'borrow_return', jsonb_build_object('no', new.no, 'person', new.borrower, 'to', new.borrower_dept, 'cond', cond,
        'fields', case when a.status = 'อยู่ระหว่างยืม-คืน' and cond in ('ปกติ', 'ชำรุด') then public.history_diff(jsonb_build_object('status', a.status), jsonb_build_object('status', case cond when 'ปกติ' then 'พร้อมใช้งาน' else 'ซ่อมบำรุง' end)) else '{}'::jsonb end), auth.uid(), who);
      perform set_config('app.asset_move', '1', true);
    end if;
  end loop;
  return new;
end $$;
-- ชื่อขึ้นต้นด้วย a_ เพื่อให้ทำงานก่อน borrow_loan_asset_status ที่เปลี่ยนสถานะครุภัณฑ์
drop trigger if exists a_borrow_log_history on public.borrow_loans;
create trigger a_borrow_log_history after insert or update of state, lines on public.borrow_loans
for each row execute function public.borrow_log_history();

revoke all on function public.history_diff(jsonb, jsonb), public.allocation_ledger_history(public.allocation_ledger),
  public.allocation_log_history(), public.borrow_log_history() from public, anon, authenticated;

-- รายการจัดสรรและรับคืนที่ทำไปก่อนรันไฟล์นี้
insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by_name, changed_at)
select l.asset_id, l.code, l.name, case l.act when 'grant' then 'allocate' else 'alloc_return' end,
  public.allocation_ledger_history(l), l.by_name, l.at
from public.allocation_ledger l
where l.act in ('grant', 'return')
  and not exists (select 1 from public.it_asset_history h where h.asset_id = l.asset_id and h.changed_at = l.at
    and h.action in ('allocate', 'alloc_return'));

-- ใบยืมที่ส่งมอบไปแล้วก่อนรันไฟล์นี้
insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by_name, changed_at)
select a.id, a.asset_code, a.name, 'borrow', jsonb_build_object('no', b.no, 'on', b.start_date, 'due', b.due_date,
  'person', b.borrower, 'to', b.borrower_dept, 'note', b.purpose, 'fields', '{}'::jsonb), b.borrower, b.created_at
from public.borrow_loans b
  cross join lateral jsonb_array_elements(b.lines) x
  join public.borrow_items i on i.id = (x ->> 'item')::uuid and i.kind = 'asset'
  join public.it_assets a on a.id = i.asset_id
where b.state in ('out', 'returned')
  and not exists (select 1 from public.it_asset_history h where h.asset_id = a.id and h.action = 'borrow' and h.changes ->> 'no' = b.no);

commit;
