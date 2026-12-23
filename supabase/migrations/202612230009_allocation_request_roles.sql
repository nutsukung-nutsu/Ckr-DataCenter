-- ผู้ใช้งานทั่วไป (viewer) ขออุปกรณ์จัดสรรไม่ได้
-- รันใน Supabase SQL Editor หลัง 202612230008_allocation_edit.sql (รันซ้ำได้)
begin;

create or replace function public.allocation_create(p_dept text, p_need_by date, p_urgent boolean, p_reason text, p_lines jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_no text; v_lines jsonb; total integer;
begin
  if not exists (select 1 from public.user_roles where user_id = auth.uid() and is_active and role in ('super_admin', 'it_staff', 'supply_staff', 'dept_staff')) then
    raise exception 'ผู้ใช้งานทั่วไปขออุปกรณ์ไม่ได้';
  end if;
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

commit;
