-- สถานะ "จัดสรรแล้ว" เมื่อจัดสรร และกลับเป็นพร้อมจัดสรรเมื่อรับคืน
-- รันใน Supabase SQL Editor หลัง 202612230005_allocation_place.sql (รันซ้ำได้)
begin;

insert into public.system_options(option_type, value, sort_order) values ('asset_statuses', 'จัดสรรแล้ว', 2)
on conflict (option_type, value) do nothing;

create or replace function public.allocation_give(p_asset uuid, p_no text, p_to text, p_person text, p_location text, p_on date, p_note text, p_building text default '', p_floor text default '')
returns public.it_assets language plpgsql security definer set search_path = public as $$
declare a public.it_assets;
begin
  select * into a from public.it_assets where id = p_asset for update;
  if not found then raise exception 'ไม่พบครุภัณฑ์'; end if;
  if coalesce(a.status, '') = any(array['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม', 'รอแทงจำหน่าย', 'รอจำหน่าย', 'แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว', 'อยู่ระหว่างยืม-คืน']) then
    raise exception '% จัดสรรไม่ได้ เพราะสถานะเป็น %', coalesce(a.asset_code, a.name), a.status;
  end if;
  perform public.allocation_log('grant', a, p_no, p_to, p_person, p_location, 'จัดสรรแล้ว', p_on, p_note, p_building, p_floor);
  update public.it_assets set department = p_to, assignee = nullif(p_person, ''), location = p_location, building = coalesce(nullif(btrim(p_building), ''), building), floor = coalesce(nullif(btrim(p_floor), ''), floor), status = 'จัดสรรแล้ว' where id = a.id;
  delete from public.allocation_offers where asset_id = a.id;
  return a;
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
  -- เครื่องที่ใช้งานได้กลับเข้ารายการพร้อมจัดสรร
  if p_status = 'พร้อมใช้งาน' then
    insert into public.allocation_offers(asset_id, by_name) values (a.id, public.current_user_display_name()) on conflict (asset_id) do nothing;
  end if;
end $$;

-- ปรับเครื่องที่จัดสรรไปแล้วและยังไม่ได้รับคืน
update public.it_assets a set status = 'จัดสรรแล้ว'
where a.status = 'กำลังใช้งาน'
  and (select l.act from public.allocation_ledger l where l.asset_id = a.id and l.act in ('grant', 'return') order by l.id desc limit 1) = 'grant';

-- เครื่องที่รับคืนแบบใช้งานได้ก่อนหน้านี้ กลับเข้ารายการพร้อมจัดสรร
insert into public.allocation_offers(asset_id, by_name)
select a.id, l.by_name from public.it_assets a
  join lateral (select act, status, by_name from public.allocation_ledger where asset_id = a.id order by id desc limit 1) l on true
where l.act = 'return' and l.status = 'พร้อมใช้งาน' and a.status = 'พร้อมใช้งาน'
on conflict (asset_id) do nothing;

commit;
