-- จัดสรรครุภัณฑ์: บันทึกอาคารและชั้นตอนจัดสรรและรับคืน
-- Run once in Supabase SQL Editor after 202612230004_allocation.sql. Safe to re-run.
begin;

alter table public.allocation_ledger
  add column if not exists building text not null default '',
  add column if not exists floor text not null default '',
  add column if not exists from_building text not null default '',
  add column if not exists from_floor text not null default '';

drop function if exists public.allocation_log(text, public.it_assets, text, text, text, text, text, date, text);
drop function if exists public.allocation_give(uuid, text, text, text, text, date, text);
drop function if exists public.allocation_fulfil(uuid, jsonb, text, text, date);
drop function if exists public.allocation_grant(uuid[], text, text, text, date, text);
drop function if exists public.allocation_return(bigint, text, text, text, date, text);

create or replace function public.allocation_log(p_act text, a public.it_assets, p_no text default null, p_to text default '', p_person text default '',
  p_location text default '', p_status text default '', p_on date default null, p_note text default '', p_building text default '', p_floor text default '')
returns void language sql security definer set search_path = public as $$
  insert into public.allocation_ledger(act, no, asset_id, code, name, type, from_dept, from_person, from_location, from_status, to_dept, person, location, status, moved_on, note, by_name, building, floor, from_building, from_floor)
  values (p_act, p_no, a.id, coalesce(a.asset_code, ''), coalesce(a.name, ''), coalesce(a.asset_type, ''), coalesce(a.department, ''), coalesce(a.assignee, ''),
    coalesce(a.location, ''), coalesce(a.status, ''), coalesce(p_to, ''), coalesce(p_person, ''), coalesce(p_location, ''), coalesce(p_status, ''), p_on, coalesce(p_note, ''), public.current_user_display_name(),
    coalesce(p_building, ''), coalesce(p_floor, ''), coalesce(a.building, ''), coalesce(a.floor, ''))
$$;

create or replace function public.allocation_give(p_asset uuid, p_no text, p_to text, p_person text, p_location text, p_on date, p_note text, p_building text default '', p_floor text default '')
returns public.it_assets language plpgsql security definer set search_path = public as $$
declare a public.it_assets;
begin
  select * into a from public.it_assets where id = p_asset for update;
  if not found then raise exception 'ไม่พบครุภัณฑ์'; end if;
  if coalesce(a.status, '') = any(array['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม', 'รอแทงจำหน่าย', 'รอจำหน่าย', 'แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว', 'อยู่ระหว่างยืม-คืน']) then
    raise exception '% จัดสรรไม่ได้ เพราะสถานะเป็น %', coalesce(a.asset_code, a.name), a.status;
  end if;
  perform public.allocation_log('grant', a, p_no, p_to, p_person, p_location, 'กำลังใช้งาน', p_on, p_note, p_building, p_floor);
  update public.it_assets set department = p_to, assignee = nullif(p_person, ''), location = p_location, building = coalesce(nullif(btrim(p_building), ''), building), floor = coalesce(nullif(btrim(p_floor), ''), floor), status = 'กำลังใช้งาน' where id = a.id;
  delete from public.allocation_offers where asset_id = a.id;
  return a;
end $$;

create or replace function public.allocation_fulfil(p_id uuid, p_picks jsonb, p_receiver text, p_location text, p_on date, p_building text default '', p_floor text default '')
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
      a := public.allocation_give(pick::uuid, r.no, r.dept, btrim(p_receiver), btrim(p_location), p_on, r.reason, p_building, p_floor);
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

create or replace function public.allocation_grant(p_ids uuid[], p_to text, p_person text, p_location text, p_on date, p_note text, p_building text default '', p_floor text default '')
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
    perform public.allocation_give(v_id, v_no, btrim(p_to), btrim(coalesce(p_person, '')), btrim(p_location), p_on, btrim(coalesce(p_note, '')), p_building, p_floor);
  end loop;
  return v_no;
end $$;

create or replace function public.allocation_return(p_grant bigint, p_to text, p_location text, p_status text, p_on date, p_note text, p_building text default '', p_floor text default '')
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
  perform public.allocation_log('return', a, g.no, btrim(p_to), '', btrim(p_location), p_status, p_on, btrim(coalesce(p_note, '')), p_building, p_floor);
  update public.it_assets set department = btrim(p_to), assignee = null, location = btrim(p_location), building = coalesce(nullif(btrim(p_building), ''), building), floor = coalesce(nullif(btrim(p_floor), ''), floor), status = p_status where id = a.id;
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

commit;
