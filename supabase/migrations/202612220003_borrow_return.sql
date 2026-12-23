-- ยืม-คืนครุภัณฑ์และวัสดุ: ของที่ให้ยืม ใบยืม การอนุมัติ และประวัติ แยกตามหน่วยงานเจ้าของ
-- หน้าเว็บอ่านได้อย่างเดียว การบันทึกทุกอย่างผ่านฟังก์ชันด้านล่าง ประวัติจึงแก้ย้อนหลังจากหน้าเว็บไม่ได้
-- Run once in Supabase SQL Editor after 202612220002_department_recorders.sql. Safe to re-run.
begin;

create table if not exists public.borrow_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('asset', 'supply')),
  asset_id uuid unique references public.it_assets(id) on delete set null,
  name text not null,
  code text not null default '',
  department text not null default '',
  qty integer not null check (qty >= 0),
  broken integer not null default 0 check (broken >= 0),
  unit text not null,
  photo text not null default '' check (length(photo) <= 400000),
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.borrow_loans (
  id uuid primary key default gen_random_uuid(),
  no text not null unique,
  owner text not null,
  borrower_id uuid not null,
  borrower text not null,
  borrower_dept text not null,
  purpose text not null default '',
  phone text not null default '',
  start_date date not null,
  due_date date not null check (due_date >= start_date),
  state text not null default 'request' check (state in ('request', 'booked', 'out', 'returned', 'cancelled')),
  rejected boolean not null default false,
  lines jsonb not null,
  events jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists borrow_loans_owner_idx on public.borrow_loans(owner, created_at desc);
create index if not exists borrow_loans_open_idx on public.borrow_loans(state) where state in ('request', 'booked', 'out');

create table if not exists public.borrow_counters (year integer primary key, seq integer not null);

-- 1) สิทธิ์: บัญชีที่ใช้งานอยู่อ่านได้ (ต้องเห็นว่าของว่างวันไหน) ไม่มีสิทธิ์เขียนตารางโดยตรง -------------
alter table public.borrow_items enable row level security;
alter table public.borrow_loans enable row level security;
alter table public.borrow_counters enable row level security;
drop policy if exists "Active accounts read borrow items" on public.borrow_items;
create policy "Active accounts read borrow items" on public.borrow_items for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "Active accounts read borrow loans" on public.borrow_loans;
create policy "Active accounts read borrow loans" on public.borrow_loans for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
revoke all on public.borrow_items, public.borrow_loans, public.borrow_counters from anon, authenticated;
grant select on public.borrow_items, public.borrow_loans to authenticated;

-- 2) ชื่อ เลข หน่วยงานยึดตามทะเบียน และตามชื่อหน่วยงานที่เปลี่ยนในตั้งค่าระบบ -----------------------------
create or replace function public.borrow_follow_asset()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.borrow_items
  set name = coalesce(new.name, ''), code = coalesce(new.asset_code, ''), department = coalesce(new.department, '')
  where asset_id = new.id;
  return new;
end $$;
drop trigger if exists borrow_follow_asset on public.it_assets;
create trigger borrow_follow_asset after update of name, asset_code, department on public.it_assets
for each row execute function public.borrow_follow_asset();

create or replace function public.borrow_follow_department()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.borrow_items set department = new.value where department = old.value;
  update public.borrow_loans set owner = new.value where owner = old.value;
  return new;
end $$;
drop trigger if exists borrow_follow_department on public.system_options;
create trigger borrow_follow_department after update of value on public.system_options
for each row when (old.option_type = 'departments' and new.value is distinct from old.value)
execute function public.borrow_follow_department();

-- 3) ฟังก์ชันช่วย ----------------------------------------------------------------------------------------
create or replace function public.borrow_today()
returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

create or replace function public.borrow_line_left(p_line jsonb)
returns integer language sql immutable as $$
  select (p_line ->> 'qty')::int - coalesce((select sum((r ->> 'qty')::int) from jsonb_array_elements(p_line -> 'returns') r), 0)::int
$$;

-- จำนวนว่างต่ำสุดในช่วงวันที่ (ของที่เลยกำหนดแต่ยังไม่คืน ถือว่ายังไม่ว่างจนถึงวันนี้)
create or replace function public.borrow_available(p_item uuid, p_from date, p_to date, p_except uuid default null)
returns integer language sql stable security definer set search_path = public as $$
  with busy as (
    select l.start_date as f,
           case when l.state = 'out' and l.due_date < public.borrow_today() then public.borrow_today() else l.due_date end as t,
           public.borrow_line_left(x) as n
    from public.borrow_loans l cross join lateral jsonb_array_elements(l.lines) x
    where l.state in ('request', 'booked', 'out') and l.id is distinct from p_except and x ->> 'item' = p_item::text
  ), hit as (select * from busy where f <= p_to and t >= p_from and n > 0),
  points as (select p_from as d union select f from hit where f > p_from)
  select greatest(0,
    coalesce((select greatest(0, qty - broken) from public.borrow_items where id = p_item), 0)
    - coalesce((select max(used) from (select coalesce((select sum(n) from hit where f <= p.d and t >= p.d), 0) as used from points p) peak), 0))::int
$$;

create or replace function public.borrow_event(p_type text, p_text text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('at', now(), 'by', public.current_user_display_name(), 'by_id', auth.uid(), 'type', p_type, 'text', p_text)
$$;

create or replace function public.borrow_thai_date(p date)
returns text language sql immutable as $$
  select extract(day from p)::int || ' ' || (array['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'])[extract(month from p)::int] || ' ' || (extract(year from p)::int + 543)
$$;

-- 4) กำหนดของที่ให้ยืม ------------------------------------------------------------------------------------
create or replace function public.borrow_add_assets(p_assets uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare a record;
begin
  for a in select id, name, asset_code, department from public.it_assets where id = any(p_assets) loop
    if not public.can_edit_department(a.department) then
      raise exception 'ไม่มีสิทธิ์กำหนดของของหน่วยงาน %', coalesce(a.department, 'ที่ไม่ระบุ');
    end if;
    insert into public.borrow_items(kind, asset_id, name, code, department, qty, unit)
    values ('asset', a.id, coalesce(a.name, ''), coalesce(a.asset_code, ''), coalesce(a.department, ''), 1, 'เครื่อง')
    on conflict (asset_id) do update set active = true;
  end loop;
end $$;

create or replace function public.borrow_add_supply(p_name text, p_qty integer, p_unit text, p_department text, p_photo text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if btrim(coalesce(p_name, '')) = '' or btrim(coalesce(p_unit, '')) = '' or btrim(coalesce(p_department, '')) = '' or coalesce(p_qty, 0) < 1 then
    raise exception 'กรอกชื่อ จำนวน หน่วยนับ และหน่วยงานให้ครบ';
  end if;
  if not public.can_edit_department(p_department) then raise exception 'ไม่มีสิทธิ์กำหนดของของหน่วยงาน %', p_department; end if;
  if exists (select 1 from public.borrow_items where kind = 'supply' and active and department = btrim(p_department) and lower(name) = lower(btrim(p_name))) then
    raise exception 'หน่วยงานนี้มีรายการชื่อนี้แล้ว';
  end if;
  insert into public.borrow_items(kind, name, department, qty, unit, photo)
  values ('supply', btrim(p_name), btrim(p_department), p_qty, btrim(p_unit), coalesce(p_photo, ''));
end $$;

-- p_patch: {"active": false} เลิกให้ยืม, {"fixed": true} ซ่อมแล้ว, {"photo": "..."} เปลี่ยนรูป
create or replace function public.borrow_update_item(p_item uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare i public.borrow_items;
begin
  select * into i from public.borrow_items where id = p_item for update;
  if not found then raise exception 'ไม่พบรายการนี้'; end if;
  if not public.can_edit_department(i.department) then raise exception 'ไม่มีสิทธิ์แก้ไขของของหน่วยงานนี้'; end if;
  if p_patch ->> 'active' = 'false' and exists (
    select 1 from public.borrow_loans l cross join lateral jsonb_array_elements(l.lines) x
    where l.state in ('request', 'booked', 'out') and x ->> 'item' = p_item::text and public.borrow_line_left(x) > 0
  ) then raise exception 'ยังมีใบยืมที่ไม่จบของรายการนี้'; end if;
  update public.borrow_items set
    active = coalesce((p_patch ->> 'active')::boolean, active),
    broken = case when (p_patch ->> 'fixed')::boolean then 0 else broken end,
    photo = coalesce(p_patch ->> 'photo', photo)
  where id = p_item;
end $$;

-- 5) ส่งคำขอยืม: หนึ่งใบต่อหนึ่งหน่วยงานเจ้าของ ------------------------------------------------------------
create or replace function public.borrow_request(p_lines jsonb, p_start date, p_due date, p_borrower_dept text, p_purpose text default '', p_phone text default '')
returns text[] language plpgsql security definer set search_path = public as $$
declare
  today date := public.borrow_today();
  dept_owner text; fiscal int; n int; loan_no text; made text[] := '{}';
  i record; want int; free int;
begin
  if not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']) then raise exception 'บัญชีนี้ไม่มีสิทธิ์ใช้งาน'; end if;
  if not exists (
    select 1 from public.user_roles r join public.system_options o on o.id = any(r.department_ids) and o.option_type = 'departments'
    where r.user_id = auth.uid() and o.value = p_borrower_dept
  ) then raise exception 'บัญชีนี้ยังไม่ได้กำหนดหน่วยงาน ให้ผู้ดูแลระบบกำหนดก่อนจึงจะยืมได้'; end if;
  if p_start is null or p_due is null or p_start < today or p_due < p_start or p_due - p_start > 365 then raise exception 'วันที่ยืมหรือวันที่คืนไม่ถูกต้อง'; end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then raise exception 'เลือกของที่ยืมอย่างน้อย 1 รายการ'; end if;
  if (select count(*) <> count(distinct x ->> 'item') from jsonb_array_elements(p_lines) x) then raise exception 'มีรายการซ้ำในคำขอ'; end if;

  -- ล็อกของทุกชิ้นก่อนตรวจจำนวนว่าง กันสองคนจองชิ้นเดียวกันพร้อมกัน
  perform 1 from public.borrow_items where id in (select (x ->> 'item')::uuid from jsonb_array_elements(p_lines) x) order by id for update;
  for i in select x ->> 'item' as item, (x ->> 'qty')::int as qty, b.name, b.unit, b.active
           from jsonb_array_elements(p_lines) x left join public.borrow_items b on b.id = (x ->> 'item')::uuid loop
    want := i.qty;
    if i.name is null or not i.active then raise exception 'มีรายการที่เลิกให้ยืมแล้ว กรุณาโหลดหน้าใหม่'; end if;
    if coalesce(want, 0) < 1 then raise exception 'จำนวนของ % ไม่ถูกต้อง', i.name; end if;
    free := public.borrow_available(i.item::uuid, p_start, p_due);
    if want > free then raise exception '% ว่างเพียง % % ในช่วงวันที่เลือก', i.name, free, i.unit; end if;
  end loop;

  fiscal := extract(year from p_start)::int + 543 + case when extract(month from p_start) >= 10 then 1 else 0 end;
  for dept_owner in select distinct b.department from jsonb_array_elements(p_lines) x join public.borrow_items b on b.id = (x ->> 'item')::uuid order by 1 loop
    insert into public.borrow_counters(year, seq) values (fiscal, 1)
    on conflict (year) do update set seq = borrow_counters.seq + 1 returning seq into n;
    loan_no := 'ยค-' || fiscal || '-' || lpad(n::text, 4, '0');
    insert into public.borrow_loans(no, owner, borrower_id, borrower, borrower_dept, purpose, phone, start_date, due_date, lines, events)
    select loan_no, dept_owner, auth.uid(), public.current_user_display_name(), p_borrower_dept, left(coalesce(p_purpose, ''), 500), left(coalesce(p_phone, ''), 50), p_start, p_due,
      jsonb_agg(jsonb_build_object('item', b.id, 'name', b.name, 'code', b.code, 'unit', b.unit, 'qty', (x.v ->> 'qty')::int, 'returns', '[]'::jsonb) order by x.ord),
      jsonb_build_array(public.borrow_event('book', 'ส่งคำขอยืม'))
    from jsonb_array_elements(p_lines) with ordinality x(v, ord) join public.borrow_items b on b.id = (x.v ->> 'item')::uuid
    where b.department = dept_owner;
    made := made || loan_no;
  end loop;
  return made;
end $$;

-- 6) อนุมัติ ไม่อนุมัติ ส่งมอบ ยกเลิก ขยายวันคืน รับคืน --------------------------------------------------------
create or replace function public.borrow_act(p_loan uuid, p_action text, p_data jsonb default '{}')
returns text language plpgsql security definer set search_path = public as $$
declare
  l public.borrow_loans;
  today date := public.borrow_today();
  editor boolean; new_due date; r jsonb; line jsonb; idx int; q int; cond text; new_lines jsonb; done boolean; said text[] := '{}';
  why text := left(btrim(coalesce(p_data ->> 'reason', '')), 500);
begin
  select * into l from public.borrow_loans where id = p_loan for update;
  if not found then raise exception 'ไม่พบใบยืม'; end if;
  if not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']) then raise exception 'บัญชีนี้ไม่มีสิทธิ์ใช้งาน'; end if;
  -- ผู้อนุมัติต้องดูแลหน่วยงานเจ้าของของใบยืมนี้
  editor := coalesce(public.can_edit_department(l.owner), false);
  if p_action = 'cancel' then
    if not (editor or l.borrower_id = auth.uid()) then raise exception 'ยกเลิกได้เฉพาะผู้ยืมหรือหน่วยงานเจ้าของ'; end if;
    if l.state not in ('request', 'booked') then raise exception 'สถานะใบยืมเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่'; end if;
    update public.borrow_loans set state = 'cancelled', events = events || public.borrow_event('cancel', 'ยกเลิกคำขอยืม') where id = p_loan;
    return 'cancelled';
  end if;
  if not editor then raise exception 'เฉพาะผู้ดูแลของหน่วยงาน % เท่านั้น', l.owner; end if;
  if l.state <> (case p_action when 'approve' then 'request' when 'reject' then 'request' when 'hand' then 'booked' when 'extend' then 'out' when 'return' then 'out' end) then
    raise exception 'สถานะใบยืมเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่';
  end if;

  if p_action = 'approve' then
    if l.due_date < today then raise exception 'เลยวันคืนที่ขอไว้แล้ว ให้ผู้ยืมส่งคำขอใหม่'; end if;
    update public.borrow_loans set state = case when start_date > today then 'booked' else 'out' end,
      events = events || public.borrow_event('approve', case when start_date > today then 'อนุมัติ รอส่งมอบในวันยืม' else 'อนุมัติและส่งมอบของ' end)
    where id = p_loan;
  elsif p_action = 'reject' then
    update public.borrow_loans set state = 'cancelled', rejected = true,
      events = events || public.borrow_event('cancel', 'ไม่อนุมัติ' || case when why <> '' then ' · ' || why else '' end)
    where id = p_loan;
  elsif p_action = 'hand' then
    update public.borrow_loans set state = 'out', events = events || public.borrow_event('out', 'ส่งมอบของให้ผู้ยืม') where id = p_loan;
  elsif p_action = 'extend' then
    new_due := (p_data ->> 'due')::date;
    if new_due is null or new_due <= l.due_date then raise exception 'วันที่คืนใหม่ต้องหลังกำหนดเดิม'; end if;
    perform 1 from public.borrow_items where id in (select (x ->> 'item')::uuid from jsonb_array_elements(l.lines) x) order by id for update;
    for line in select x from jsonb_array_elements(l.lines) x loop
      q := public.borrow_line_left(line);
      if q > 0 and public.borrow_available((line ->> 'item')::uuid, l.due_date + 1, new_due, p_loan) < q then
        raise exception '% มีผู้จองต่อในช่วงที่ขอขยาย', line ->> 'name';
      end if;
    end loop;
    update public.borrow_loans set due_date = new_due,
      events = events || public.borrow_event('extend', 'ขยายกำหนดคืนจาก ' || public.borrow_thai_date(due_date) || ' เป็น ' || public.borrow_thai_date(new_due) || case when why <> '' then ' · ' || why else '' end)
    where id = p_loan;
  elsif p_action = 'return' then
    if coalesce(jsonb_array_length(p_data -> 'rows'), 0) = 0 then raise exception 'เลือกรายการที่คืนอย่างน้อย 1 รายการ'; end if;
    new_lines := l.lines;
    for r in select x from jsonb_array_elements(p_data -> 'rows') x loop
      idx := (r ->> 'index')::int; q := (r ->> 'qty')::int; cond := r ->> 'cond'; line := new_lines -> idx;
      if line is null or idx < 0 or coalesce(q, 0) < 1 or q > public.borrow_line_left(line) then raise exception 'จำนวนคืนไม่ถูกต้อง กรุณาโหลดหน้าใหม่'; end if;
      if cond is null or cond not in ('ปกติ', 'ชำรุด', 'สูญหาย') then raise exception 'ระบุสภาพของที่คืน'; end if;
      new_lines := jsonb_set(new_lines, array[idx::text, 'returns'], (line -> 'returns') || jsonb_build_object('date', today, 'qty', q, 'cond', cond));
      update public.borrow_items set
        broken = broken + case when cond = 'ชำรุด' then q else 0 end,
        qty = greatest(0, qty - case when cond = 'สูญหาย' then q else 0 end)
      where id = (line ->> 'item')::uuid;
      said := said || ((line ->> 'name') || ' ' || q || ' ' || (line ->> 'unit') || case when cond = 'ปกติ' then '' else ' (' || cond || ')' end);
    end loop;
    select bool_and(public.borrow_line_left(x) = 0) into done from jsonb_array_elements(new_lines) x;
    update public.borrow_loans set lines = new_lines, state = case when done then 'returned' else state end,
      events = events || public.borrow_event('return', case when done then 'รับคืนครบ' else 'รับคืนบางส่วน' end || ': ' || array_to_string(said, ', ')
        || case when btrim(coalesce(p_data ->> 'note', '')) <> '' then ' · ' || left(btrim(p_data ->> 'note'), 500) else '' end)
    where id = p_loan;
  else
    raise exception 'ไม่รู้จักคำสั่ง %', p_action;
  end if;
  return (select state from public.borrow_loans where id = p_loan);
end $$;

revoke all on function public.borrow_available(uuid, date, date, uuid), public.borrow_event(text, text), public.borrow_add_assets(uuid[]),
  public.borrow_add_supply(text, integer, text, text, text), public.borrow_update_item(uuid, jsonb),
  public.borrow_request(jsonb, date, date, text, text, text), public.borrow_act(uuid, text, jsonb) from public, anon;
grant execute on function public.borrow_add_assets(uuid[]), public.borrow_add_supply(text, integer, text, text, text),
  public.borrow_update_item(uuid, jsonb), public.borrow_request(jsonb, date, date, text, text, text), public.borrow_act(uuid, text, jsonb) to authenticated;

commit;
