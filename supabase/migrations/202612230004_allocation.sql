-- จัดสรรครุภัณฑ์: คำขอ การจัดสรร รับคืน และประวัติ
-- หน้าเว็บอ่านได้อย่างเดียว การบันทึกทุกอย่างผ่านฟังก์ชันด้านล่าง ประวัติจึงแก้ย้อนหลังจากหน้าเว็บไม่ได้
-- จัดสรรและรับคืนแก้หน่วยงาน ผู้รับผิดชอบ สถานที่ และสถานะในทะเบียนครุภัณฑ์ให้ด้วย
-- Run once in Supabase SQL Editor after 202612220002_department_recorders.sql. Safe to re-run.
begin;

create table if not exists public.allocation_requests (
  id uuid primary key default gen_random_uuid(),
  no text not null unique,
  dept text not null,
  who text not null,
  need_by date not null,
  urgent boolean not null default false,
  reason text not null default '',
  note text not null default '',
  lines jsonb not null,
  events jsonb not null default '[]',
  approved_on date,
  given_on date,
  closed text check (closed in ('rejected', 'cancelled')),
  stopped_at integer,
  created_on date not null default ((now() at time zone 'Asia/Bangkok')::date),
  created_by uuid default auth.uid()
);

-- สมุดประวัติ เพิ่มได้อย่างเดียว · ไม่ผูก FK กับครุภัณฑ์ ประวัติจึงอยู่ต่อแม้ลบครุภัณฑ์
create table if not exists public.allocation_ledger (
  id bigint generated always as identity primary key,
  act text not null check (act in ('grant', 'return', 'offer', 'withdraw')),
  no text,
  asset_id uuid not null,
  code text not null default '',
  name text not null default '',
  type text not null default '',
  from_dept text not null default '',
  from_person text not null default '',
  from_location text not null default '',
  from_status text not null default '',
  to_dept text not null default '',
  person text not null default '',
  location text not null default '',
  status text not null default '',
  moved_on date,
  note text not null default '',
  by_name text,
  by_id uuid default auth.uid(),
  at timestamptz not null default now()
);
create index if not exists allocation_ledger_asset_idx on public.allocation_ledger(asset_id, id);

create table if not exists public.allocation_offers (
  asset_id uuid primary key references public.it_assets(id) on delete cascade,
  by_name text,
  offered_on date not null default ((now() at time zone 'Asia/Bangkok')::date)
);

create table if not exists public.allocation_counters (prefix text, year integer, seq integer not null, primary key (prefix, year));

alter table public.allocation_requests enable row level security;
alter table public.allocation_ledger enable row level security;
alter table public.allocation_offers enable row level security;
alter table public.allocation_counters enable row level security;
revoke all on public.allocation_requests, public.allocation_ledger, public.allocation_offers, public.allocation_counters from anon, authenticated;
grant select on public.allocation_requests, public.allocation_ledger, public.allocation_offers to authenticated;
do $$ declare t text; begin
  foreach t in array array['allocation_requests', 'allocation_ledger', 'allocation_offers'] loop
    execute format('drop policy if exists "Active accounts read" on public.%I', t);
    execute format('create policy "Active accounts read" on public.%I for select to authenticated using (public.has_access_role(array[''super_admin'', ''it_staff'', ''supply_staff'', ''viewer'']))', t);
  end loop;
end $$;

insert into public.system_options(option_type, value, sort_order) values
  ('asset_statuses', 'พร้อมใช้งาน', 0), ('asset_statuses', 'กำลังใช้งาน', 1), ('asset_statuses', 'ซ่อมบำรุง', 3)
on conflict (option_type, value) do nothing;

-- ---------- ฟังก์ชันช่วย (เรียกจากหน้าเว็บไม่ได้) ----------
create or replace function public.allocation_today()
returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

create or replace function public.allocation_staff()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']) then
    raise exception 'เฉพาะงานเทคโนโลยีสารสนเทศและงานพัสดุเท่านั้นที่ทำรายการนี้ได้';
  end if;
end $$;

create or replace function public.allocation_number(p_prefix text)
returns text language plpgsql security definer set search_path = public as $$
declare t date := public.allocation_today(); y integer; n integer;
begin
  y := extract(year from t)::int + 543 + case when extract(month from t) >= 10 then 1 else 0 end;
  insert into public.allocation_counters values (p_prefix, y, 1)
  on conflict (prefix, year) do update set seq = allocation_counters.seq + 1 returning seq into n;
  return p_prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end $$;

create or replace function public.allocation_event(p_kind text, p_text text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', p_kind, 'who', public.current_user_display_name(), 'text', p_text, 'at', now())
$$;

create or replace function public.allocation_log(p_act text, a public.it_assets, p_no text default null, p_to text default '', p_person text default '',
  p_location text default '', p_status text default '', p_on date default null, p_note text default '')
returns void language sql security definer set search_path = public as $$
  insert into public.allocation_ledger(act, no, asset_id, code, name, type, from_dept, from_person, from_location, from_status, to_dept, person, location, status, moved_on, note, by_name)
  values (p_act, p_no, a.id, coalesce(a.asset_code, ''), coalesce(a.name, ''), coalesce(a.asset_type, ''), coalesce(a.department, ''), coalesce(a.assignee, ''),
    coalesce(a.location, ''), coalesce(a.status, ''), coalesce(p_to, ''), coalesce(p_person, ''), coalesce(p_location, ''), coalesce(p_status, ''), p_on, coalesce(p_note, ''), public.current_user_display_name())
$$;

-- ย้ายครุภัณฑ์หนึ่งเครื่องให้ผู้รับ พร้อมเก็บข้อมูลเดิมไว้ในประวัติ
create or replace function public.allocation_give(p_asset uuid, p_no text, p_to text, p_person text, p_location text, p_on date, p_note text)
returns public.it_assets language plpgsql security definer set search_path = public as $$
declare a public.it_assets;
begin
  select * into a from public.it_assets where id = p_asset for update;
  if not found then raise exception 'ไม่พบครุภัณฑ์'; end if;
  if coalesce(a.status, '') = any(array['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม', 'รอแทงจำหน่าย', 'รอจำหน่าย', 'แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว', 'อยู่ระหว่างยืม-คืน']) then
    raise exception '% จัดสรรไม่ได้ เพราะสถานะเป็น %', coalesce(a.asset_code, a.name), a.status;
  end if;
  perform public.allocation_log('grant', a, p_no, p_to, p_person, p_location, 'กำลังใช้งาน', p_on, p_note);
  update public.it_assets set department = p_to, assignee = nullif(p_person, ''), location = p_location, status = 'กำลังใช้งาน' where id = a.id;
  delete from public.allocation_offers where asset_id = a.id;
  return a;
end $$;

-- ---------- ฟังก์ชันที่หน้าเว็บเรียก ----------
create or replace function public.allocation_create(p_dept text, p_need_by date, p_urgent boolean, p_reason text, p_lines jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_no text; v_lines jsonb; total integer;
begin
  if not public.can_edit_department(p_dept) then raise exception 'ไม่มีสิทธิ์ขออุปกรณ์ในนามหน่วยงานนี้'; end if;
  if p_need_by is null or p_need_by < public.allocation_today() then raise exception 'เลือกวันที่ต้องการใช้ตั้งแต่วันนี้เป็นต้นไป'; end if;
  if length(coalesce(p_reason, '')) > 2000 then raise exception 'เหตุผลยาวเกินไป'; end if;
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) not between 1 and 30 then raise exception 'ระบุอุปกรณ์ที่ขอ 1 ถึง 30 รายการ'; end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where btrim(coalesce(l ->> 'type', '')) = '' or coalesce((l ->> 'qty')::int, 0) not between 1 and 99) then
    raise exception 'ระบุประเภทและจำนวนให้ครบ';
  end if;
  select jsonb_agg(jsonb_build_object('type', l ->> 'type', 'qty', (l ->> 'qty')::int, 'spec', left(coalesce(l ->> 'spec', ''), 200), 'approved', null, 'picks', '[]'::jsonb) order by i), sum((l ->> 'qty')::int)
    into v_lines, total from jsonb_array_elements(p_lines) with ordinality x(l, i);
  v_no := public.allocation_number('จส');
  insert into public.allocation_requests(no, dept, who, need_by, urgent, reason, lines, events)
  values (v_no, p_dept, public.current_user_display_name(), p_need_by, coalesce(p_urgent, false), btrim(coalesce(p_reason, '')), v_lines,
    jsonb_build_array(public.allocation_event('request', 'ส่งคำขอ ' || total || ' เครื่อง')));
  return v_no;
end $$;

create or replace function public.allocation_decide(p_id uuid, p_qty integer[], p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.allocation_requests; v_lines jsonb; total integer; asked integer; less boolean; v_note text := btrim(coalesce(p_note, ''));
begin
  perform public.allocation_staff();
  select * into r from public.allocation_requests where id = p_id for update;
  if not found or r.approved_on is not null or r.closed is not null then raise exception 'คำขอนี้พิจารณาไปแล้ว'; end if;
  if coalesce(array_length(p_qty, 1), 0) <> jsonb_array_length(r.lines) then raise exception 'จำนวนรายการไม่ตรงกับคำขอ'; end if;
  if exists (select 1 from jsonb_array_elements(r.lines) with ordinality x(l, i) where coalesce(p_qty[i], -1) not between 0 and 99) then raise exception 'จำนวนที่อนุมัติไม่ถูกต้อง'; end if;
  select jsonb_agg(l || jsonb_build_object('approved', p_qty[i]) order by i), sum(p_qty[i]), sum((l ->> 'qty')::int), bool_or(p_qty[i] < (l ->> 'qty')::int)
    into v_lines, total, asked, less from jsonb_array_elements(r.lines) with ordinality x(l, i);
  if less and v_note = '' then raise exception 'กรอกหมายเหตุ เพื่อให้ผู้ขอทราบเหตุผลที่ได้ไม่ครบ'; end if;
  update public.allocation_requests set lines = v_lines, note = v_note,
    closed = case when total = 0 then 'rejected' end, stopped_at = case when total = 0 then 1 end,
    approved_on = case when total > 0 then public.allocation_today() end,
    events = events || case when total = 0 then public.allocation_event('reject', 'ไม่อนุมัติ: ' || v_note)
      else public.allocation_event('approve', 'อนุมัติ ' || total || ' จาก ' || asked || ' เครื่อง' || case when v_note <> '' then ': ' || v_note else '' end) end
  where id = r.id;
end $$;

-- p_picks = รายการเครื่องของแต่ละบรรทัดคำขอ [["id", ...], []]
create or replace function public.allocation_fulfil(p_id uuid, p_picks jsonb, p_receiver text, p_location text, p_on date)
returns void language plpgsql security definer set search_path = public as $$
declare r public.allocation_requests; a public.it_assets; line jsonb; v_lines jsonb := '[]'; added jsonb; pick text; i integer := 0; n integer := 0; rest integer := 0;
begin
  perform public.allocation_staff();
  select * into r from public.allocation_requests where id = p_id for update;
  if not found or r.approved_on is null or r.closed is not null then raise exception 'คำขอนี้ยังจัดสรรไม่ได้'; end if;
  if btrim(coalesce(p_receiver, '')) = '' or btrim(coalesce(p_location, '')) = '' then raise exception 'กรอกผู้รับมอบและสถานที่ตั้ง'; end if;
  if p_on is null or p_on > public.allocation_today() then raise exception 'เลือกวันที่จัดสรรไม่เกินวันนี้'; end if;
  for line in select x from jsonb_array_elements(r.lines) x loop
    added := '[]';
    for pick in select jsonb_array_elements_text(coalesce(p_picks -> i, '[]')) loop
      if exists (select 1 from public.it_assets where id = pick::uuid and department = r.dept) then raise exception 'มีเครื่องที่อยู่กับหน่วยงานผู้ขออยู่แล้ว'; end if;
      -- เครื่องเดียวกันถูกเลือกซ้ำในคำขอเดียวไม่ได้
      if exists (select 1 from public.allocation_ledger where no = r.no and asset_id = pick::uuid and act = 'grant' and at = now()) then raise exception 'เลือกเครื่องซ้ำ'; end if;
      a := public.allocation_give(pick::uuid, r.no, r.dept, btrim(p_receiver), btrim(p_location), p_on, r.reason);
      added := added || jsonb_build_object('id', a.id, 'code', a.asset_code, 'name', a.name, 'from', coalesce(a.department, ''));
      n := n + 1;
    end loop;
    if jsonb_array_length(line -> 'picks') + jsonb_array_length(added) > (line ->> 'approved')::int then raise exception 'เลือกเครื่องเกินจำนวนที่อนุมัติ'; end if;
    line := jsonb_set(line, '{picks}', (line -> 'picks') || added);
    rest := rest + (line ->> 'approved')::int - jsonb_array_length(line -> 'picks');
    v_lines := v_lines || line; i := i + 1;
  end loop;
  if n = 0 then raise exception 'เลือกครุภัณฑ์อย่างน้อย 1 เครื่อง'; end if;
  update public.allocation_requests set lines = v_lines, given_on = p_on,
    events = events || public.allocation_event('hand', 'จัดสรร ' || n || ' เครื่องให้ ' || btrim(p_receiver) || ' ที่ ' || btrim(p_location) || case when rest > 0 then ' ยังขาดอีก ' || rest || ' เครื่อง' else '' end)
  where id = r.id;
end $$;

create or replace function public.allocation_grant(p_ids uuid[], p_to text, p_person text, p_location text, p_on date, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare v_no text; v_id uuid;
begin
  perform public.allocation_staff();
  if coalesce(array_length(p_ids, 1), 0) not between 1 and 200 then raise exception 'เลือกครุภัณฑ์ 1 ถึง 200 เครื่อง'; end if;
  if btrim(coalesce(p_to, '')) = '' or btrim(coalesce(p_location, '')) = '' then raise exception 'เลือกหน่วยงานที่รับและกรอกสถานที่ตั้ง'; end if;
  if p_on is null or p_on > public.allocation_today() then raise exception 'เลือกวันที่จัดสรรไม่เกินวันนี้'; end if;
  if btrim(coalesce(p_person, '')) = '' and exists (select 1 from public.it_assets where id = any(p_ids) and department = btrim(p_to)) then
    raise exception 'มีเครื่องที่อยู่กับหน่วยงานนี้อยู่แล้ว';
  end if;
  v_no := public.allocation_number('จต');
  for v_id in select distinct x from unnest(p_ids) x loop
    perform public.allocation_give(v_id, v_no, btrim(p_to), btrim(coalesce(p_person, '')), btrim(p_location), p_on, btrim(coalesce(p_note, '')));
  end loop;
  return v_no;
end $$;

-- p_grant = id ของรายการจัดสรรในสมุดประวัติ
create or replace function public.allocation_return(p_grant bigint, p_to text, p_location text, p_status text, p_on date, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare g public.allocation_ledger; a public.it_assets;
begin
  perform public.allocation_staff();
  select * into g from public.allocation_ledger where id = p_grant and act = 'grant';
  if not found then raise exception 'ไม่พบรายการจัดสรร'; end if;
  select * into a from public.it_assets where id = g.asset_id for update;
  if not found then raise exception 'ไม่พบครุภัณฑ์ในทะเบียน'; end if;
  if exists (select 1 from public.allocation_ledger where asset_id = g.asset_id and id > g.id and act in ('grant', 'return')) then raise exception 'เครื่องนี้รับคืนหรือจัดสรรต่อไปแล้ว'; end if;
  if a.status = 'อยู่ระหว่างยืม-คืน' then raise exception 'เครื่องนี้อยู่ระหว่างยืม ให้รับคืนการยืมก่อน'; end if;
  if p_status not in ('พร้อมใช้งาน', 'ซ่อมบำรุง') then raise exception 'เลือกสภาพเครื่อง'; end if;
  if btrim(coalesce(p_to, '')) = '' or btrim(coalesce(p_location, '')) = '' then raise exception 'เลือกหน่วยงานที่รับเครื่องคืนและกรอกสถานที่เก็บ'; end if;
  if p_on is null or p_on > public.allocation_today() or p_on < g.moved_on then raise exception 'วันที่รับคืนต้องอยู่ระหว่างวันที่จัดสรรถึงวันนี้'; end if;
  perform public.allocation_log('return', a, g.no, btrim(p_to), '', btrim(p_location), p_status, p_on, btrim(coalesce(p_note, '')));
  update public.it_assets set department = btrim(p_to), assignee = null, location = btrim(p_location), status = p_status where id = a.id;
end $$;

create or replace function public.allocation_stop(p_id uuid, p_kind text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.allocation_requests; v_reason text := btrim(coalesce(p_reason, '')); got integer; ok integer;
begin
  select * into r from public.allocation_requests where id = p_id for update;
  if not found or r.closed is not null then raise exception 'คำขอนี้ปิดไปแล้ว'; end if;
  if p_kind not in ('rejected', 'cancelled') then raise exception 'ไม่รู้จักรายการ'; end if;
  if not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']) and (p_kind <> 'cancelled' or not public.can_edit_department(r.dept)) then
    raise exception 'ไม่มีสิทธิ์ปิดคำขอนี้';
  end if;
  if v_reason = '' then raise exception 'กรอกเหตุผลก่อนยืนยัน'; end if;
  select coalesce(sum(jsonb_array_length(l -> 'picks')), 0), coalesce(sum(coalesce((l ->> 'approved')::int, 0)), 0) into got, ok from jsonb_array_elements(r.lines) l;
  if r.approved_on is not null and got >= ok then raise exception 'คำขอนี้จัดสรรครบแล้ว'; end if;
  if got > 0 then -- จัดสรรไปแล้วบางส่วน ปิดเฉพาะส่วนที่เหลือ
    update public.allocation_requests set note = v_reason,
      lines = (select jsonb_agg(l || jsonb_build_object('approved', jsonb_array_length(l -> 'picks')) order by i) from jsonb_array_elements(r.lines) with ordinality x(l, i)),
      events = events || public.allocation_event('cancel', case when p_kind = 'rejected' then 'ไม่อนุมัติ' else 'ยกเลิก' end || 'ส่วนที่ค้าง ' || (ok - got) || ' เครื่อง: ' || v_reason)
    where id = r.id;
  else
    update public.allocation_requests set note = v_reason, closed = p_kind, stopped_at = case when r.approved_on is null then 1 else 2 end,
      events = events || public.allocation_event(case when p_kind = 'rejected' then 'reject' else 'cancel' end, case when p_kind = 'rejected' then 'ไม่อนุมัติการจัดสรร' else 'ยกเลิกคำขอ' end || ': ' || v_reason)
    where id = r.id;
  end if;
end $$;

-- p_ids = เครื่องทั้งหมดของหน่วยงานที่ติ๊กไว้
create or replace function public.allocation_offer(p_dept text, p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.it_assets; added integer := 0; removed integer := 0; has boolean;
begin
  if not public.can_edit_department(p_dept) then raise exception 'ไม่มีสิทธิ์กำหนดครุภัณฑ์ของหน่วยงานนี้'; end if;
  for a in select * from public.it_assets where department = p_dept loop
    has := exists (select 1 from public.allocation_offers where asset_id = a.id);
    if a.id = any(p_ids) and not has then
      insert into public.allocation_offers(asset_id, by_name) values (a.id, public.current_user_display_name());
      perform public.allocation_log('offer', a); added := added + 1;
    elsif not (a.id = any(p_ids)) and has then
      delete from public.allocation_offers where asset_id = a.id;
      perform public.allocation_log('withdraw', a); removed := removed + 1;
    end if;
  end loop;
  return jsonb_build_object('added', added, 'removed', removed);
end $$;

create or replace function public.allocation_withdraw(p_asset uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.it_assets;
begin
  select * into a from public.it_assets where id = p_asset;
  if not found or not public.can_edit_department(a.department) then raise exception 'ไม่มีสิทธิ์ยกเลิกการกำหนดของหน่วยงานนี้'; end if;
  delete from public.allocation_offers where asset_id = a.id;
  if found then perform public.allocation_log('withdraw', a); end if;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'allocation\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname = any(array['allocation_create', 'allocation_decide', 'allocation_fulfil', 'allocation_grant', 'allocation_return', 'allocation_stop', 'allocation_offer', 'allocation_withdraw']) then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- เปลี่ยนชื่อหน่วยงานในตั้งค่าระบบแล้ว คำขอและประวัติตามชื่อใหม่
create or replace function public.follow_department_allocation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.allocation_requests set dept = new.value where dept = old.value;
  update public.allocation_ledger set from_dept = new.value where from_dept = old.value;
  update public.allocation_ledger set to_dept = new.value where to_dept = old.value;
  return new;
end $$;
drop trigger if exists follow_department_allocation on public.system_options;
create trigger follow_department_allocation after update of value on public.system_options
for each row when (old.option_type = 'departments' and new.value is distinct from old.value)
execute function public.follow_department_allocation();

-- ให้ซ่อนเมนูจัดสรรอุปกรณ์จากผู้ใช้ทั่วไปได้ในตั้งค่าระบบ
do $$ begin
  if to_regclass('public.menu_visibility') is not null then
    alter table public.menu_visibility drop constraint if exists menu_visibility_menu_key_check;
    alter table public.menu_visibility add constraint menu_visibility_menu_key_check
      check (menu_key in ('qr-labels', 'materials', 'allocation', 'borrow-return', 'annual-inventory', 'reports', 'settings'));
  end if;
end $$;

commit;
