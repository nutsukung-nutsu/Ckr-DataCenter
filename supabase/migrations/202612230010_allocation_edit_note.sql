-- แก้ไขรายการจัดสรร: เพิ่มช่องหมายเหตุการจัดสรร
-- รันใน Supabase SQL Editor หลัง 202612230008_allocation_edit.sql (รันซ้ำได้)
begin;

drop function if exists public.allocation_edit(bigint, text, text, text, text, text, text);

create or replace function public.allocation_edit(p_id bigint, p_from text, p_to text, p_person text, p_location text, p_building text default '', p_floor text default '', p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare g public.allocation_ledger; diff jsonb;
begin
  perform public.allocation_staff();
  select * into g from public.allocation_ledger where id = p_id and act = 'grant' for update;
  if not found then raise exception 'ไม่พบรายการจัดสรร'; end if;
  if btrim(coalesce(p_to, '')) = '' or btrim(coalesce(p_location, '')) = '' then raise exception 'เลือกหน่วยงานที่รับและกรอกสถานที่'; end if;
  diff := public.history_diff(
    jsonb_build_object('from_department', g.from_dept, 'department', g.to_dept, 'assignee', g.person, 'location', g.location, 'building', g.building, 'floor', g.floor, 'notes', g.note),
    jsonb_build_object('from_department', btrim(coalesce(p_from, '')), 'department', btrim(p_to), 'assignee', btrim(coalesce(p_person, '')), 'location', btrim(p_location), 'building', btrim(coalesce(p_building, '')), 'floor', btrim(coalesce(p_floor, '')), 'notes', btrim(coalesce(p_note, g.note, ''))));
  if diff = '{}'::jsonb then raise exception 'ยังไม่ได้แก้ไขข้อมูล'; end if;

  update public.allocation_ledger set from_dept = btrim(coalesce(p_from, '')), to_dept = btrim(p_to), person = btrim(coalesce(p_person, '')),
    location = btrim(p_location), building = btrim(coalesce(p_building, '')), floor = btrim(coalesce(p_floor, '')),
    note = left(btrim(coalesce(p_note, g.note, '')), 500),
    edited_by = public.current_user_display_name(), edited_at = now()
  where id = g.id;

  insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
  values (g.asset_id, g.code, g.name, 'alloc_edit', jsonb_build_object('no', g.no, 'fields', diff), auth.uid(), public.current_user_display_name());

  -- ถ้าเครื่องยังอยู่กับผู้รับรายการนี้ แก้ทะเบียนครุภัณฑ์ให้ตรงกันด้วย
  if not exists (select 1 from public.allocation_ledger where asset_id = g.asset_id and id > g.id and act in ('grant', 'return')) then
    perform set_config('app.asset_move', '1', true);
    update public.it_assets set department = btrim(p_to), assignee = nullif(btrim(coalesce(p_person, '')), ''), location = btrim(p_location),
      building = coalesce(nullif(btrim(p_building), ''), building), floor = coalesce(nullif(btrim(p_floor), ''), floor)
    where id = g.asset_id;
  end if;
end $$;

revoke all on function public.allocation_edit(bigint, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.allocation_edit(bigint, text, text, text, text, text, text, text) to authenticated;

commit;
