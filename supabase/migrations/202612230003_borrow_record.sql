-- ผู้ดูแลระบบสูงสุดบันทึกการยืมแทนผู้อื่น และบันทึกข้อมูลย้อนหลัง
-- Run once in Supabase SQL Editor after 202612220005_borrow_notices.sql. Safe to re-run.
begin;

do $$ begin
  if to_regclass('public.borrow_loans') is null then
    raise exception 'ยังไม่มีตารางยืม-คืน กรุณารัน 202612220003_borrow_return.sql ก่อน';
  end if;
end $$;

-- บันทึกใบยืมเก่าที่คืนแล้ว ต้องไม่ทำให้ของที่ยังอยู่กับผู้ยืมรายอื่นกลายเป็น "พร้อมใช้งาน"
create or replace function public.borrow_loan_asset_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare line jsonb; cond text;
begin
  for line in select x from jsonb_array_elements(new.lines) x loop
    if new.state = 'out' and public.borrow_line_left(line) > 0 then
      perform public.borrow_set_asset_status((line ->> 'item')::uuid, 'อยู่ระหว่างยืม-คืน');
    elsif public.borrow_line_left(line) = 0 and not exists (
      select 1 from public.borrow_loans o cross join lateral jsonb_array_elements(o.lines) y
      where o.id <> new.id and o.state = 'out' and y ->> 'item' = line ->> 'item' and public.borrow_line_left(y) > 0
    ) then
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

-- p_state: request = ส่งคำขอแทน (วันนี้เป็นต้นไป), out = ยืมอยู่ยังไม่คืน, returned = คืนแล้ว
create or replace function public.borrow_record(p_lines jsonb, p_start date, p_due date, p_borrower_id uuid, p_borrower text, p_borrower_dept text, p_state text, p_returned date default null)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  today date := public.borrow_today();
  who text := left(btrim(coalesce(p_borrower, '')), 200);
  dept_owner text; fiscal int; n int; loan_no text; made text[] := '{}';
  i record; free int; happened jsonb;
begin
  if not public.has_access_role(array['super_admin']) then raise exception 'เฉพาะผู้ดูแลระบบสูงสุดเท่านั้นที่บันทึกแทนผู้อื่นหรือบันทึกย้อนหลังได้'; end if;
  if who = '' then raise exception 'ระบุชื่อผู้ยืม'; end if;
  if p_borrower_id is not null and not exists (select 1 from public.user_roles where user_id = p_borrower_id) then raise exception 'ไม่พบบัญชีผู้ยืม'; end if;
  if not exists (select 1 from public.system_options where option_type = 'departments' and value = p_borrower_dept) then raise exception 'ระบุหน่วยงานผู้ยืม'; end if;
  if p_state is null or p_state not in ('request', 'out', 'returned') then raise exception 'ระบุสถานะการยืม'; end if;
  if p_start is null or p_due is null or p_due < p_start or p_due - p_start > 365 then raise exception 'วันที่ยืมหรือวันที่คืนไม่ถูกต้อง'; end if;
  if p_state = 'request' and p_start < today then raise exception 'คำขอยืมต้องไม่ก่อนวันนี้'; end if;
  if p_state <> 'request' and p_start > today then raise exception 'บันทึกว่ายืมไปแล้วได้เฉพาะวันยืมถึงวันนี้'; end if;
  if p_state = 'returned' and (p_returned is null or p_returned < p_start or p_returned > today) then raise exception 'วันที่คืนจริงต้องอยู่ระหว่างวันยืมถึงวันนี้'; end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then raise exception 'เลือกของที่ยืมอย่างน้อย 1 รายการ'; end if;
  if (select count(*) <> count(distinct x ->> 'item') from jsonb_array_elements(p_lines) x) then raise exception 'มีรายการซ้ำในคำขอ'; end if;

  perform 1 from public.borrow_items where id in (select (x ->> 'item')::uuid from jsonb_array_elements(p_lines) x) order by id for update;
  for i in select x ->> 'item' as item, (x ->> 'qty')::int as qty, b.name, b.unit, b.qty as total, b.active
           from jsonb_array_elements(p_lines) x left join public.borrow_items b on b.id = (x ->> 'item')::uuid loop
    if i.name is null or not i.active then raise exception 'มีรายการที่เลิกให้ยืมแล้ว กรุณาโหลดหน้าใหม่'; end if;
    if coalesce(i.qty, 0) < 1 or i.qty > i.total then raise exception 'จำนวนของ % ไม่ถูกต้อง', i.name; end if;
    -- ของที่คืนแล้วเป็นประวัติ ไม่กินจำนวนว่าง จึงตรวจเฉพาะคำขอและของที่ยังไม่คืน
    if p_state <> 'returned' then
      free := public.borrow_available(i.item::uuid, p_start, case when p_state = 'out' then greatest(p_due, today) else p_due end);
      if i.qty > free then raise exception '% ว่างเพียง % % ในช่วงวันที่เลือก', i.name, free, i.unit; end if;
    end if;
  end loop;

  -- เหตุการณ์ย้อนหลังรู้เพียงวันที่ จึงไม่แสดงเวลา
  happened := jsonb_build_array(jsonb_build_object('at', p_start::text || 'T12:00:00+07:00', 'dateOnly', true, 'by', who, 'type', 'book', 'text', case when p_state = 'request' then 'ส่งคำขอยืม' else 'ยืมของ' end));
  if p_state <> 'request' then
    happened := happened || jsonb_build_object('at', p_start::text || 'T12:00:00+07:00', 'dateOnly', true, 'by', '', 'type', 'out', 'text', 'ส่งมอบของให้ผู้ยืม');
  end if;
  if p_state = 'returned' then
    happened := happened || jsonb_build_object('at', p_returned::text || 'T12:00:00+07:00', 'dateOnly', true, 'by', '', 'type', 'return', 'text', 'รับคืนครบ');
  end if;
  happened := happened || public.borrow_event('record', case when p_state = 'request' then 'บันทึกคำขอแทนผู้ยืม' else 'บันทึกข้อมูลย้อนหลัง' end);

  fiscal := extract(year from p_start)::int + 543 + case when extract(month from p_start) >= 10 then 1 else 0 end;
  for dept_owner in select distinct b.department from jsonb_array_elements(p_lines) x join public.borrow_items b on b.id = (x ->> 'item')::uuid order by 1 loop
    insert into public.borrow_counters(year, seq) values (fiscal, 1)
    on conflict (year) do update set seq = borrow_counters.seq + 1 returning seq into n;
    loan_no := 'ยค-' || fiscal || '-' || lpad(n::text, 4, '0');
    insert into public.borrow_loans(no, owner, borrower_id, borrower, borrower_dept, start_date, due_date, state, lines, events)
    select loan_no, dept_owner, coalesce(p_borrower_id, '00000000-0000-0000-0000-000000000000'), who, p_borrower_dept, p_start, p_due, p_state,
      jsonb_agg(jsonb_build_object('item', b.id, 'name', b.name, 'code', b.code, 'unit', b.unit, 'qty', (x.v ->> 'qty')::int,
        'returns', case when p_state = 'returned' then jsonb_build_array(jsonb_build_object('date', p_returned, 'qty', (x.v ->> 'qty')::int, 'cond', 'ปกติ')) else '[]'::jsonb end) order by x.ord),
      happened
    from jsonb_array_elements(p_lines) with ordinality x(v, ord) join public.borrow_items b on b.id = (x.v ->> 'item')::uuid
    where b.department = dept_owner;
    made := made || loan_no;
  end loop;
  return made;
end $$;

revoke all on function public.borrow_record(jsonb, date, date, uuid, text, text, text, date) from public, anon;
grant execute on function public.borrow_record(jsonb, date, date, uuid, text, text, text, date) to authenticated;

commit;
