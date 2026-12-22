-- ผู้ยืมแจ้งคืน และขอขยายเวลายืม (ผู้ดูแลหน่วยงานเจ้าของเป็นผู้รับคืน/อนุมัติ)
-- Run once in Supabase SQL Editor after 202612220004_borrow_asset_status.sql. Safe to re-run.
begin;

alter table public.borrow_loans add column if not exists return_notice timestamptz;
alter table public.borrow_loans add column if not exists extend_due date;
alter table public.borrow_loans add column if not exists extend_reason text not null default '';

-- คำขอค้างจะถูกล้างเองเมื่อมีการคืนของ ขยายวัน หรือใบยืมจบแล้ว
create or replace function public.borrow_clear_notice()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.state <> 'out' or new.lines is distinct from old.lines then new.return_notice := null; end if;
  if new.state <> 'out' or new.due_date <> old.due_date then new.extend_due := null; new.extend_reason := ''; end if;
  return new;
end $$;
drop trigger if exists borrow_clear_notice on public.borrow_loans;
create trigger borrow_clear_notice before update on public.borrow_loans
for each row execute function public.borrow_clear_notice();

create or replace function public.borrow_notify(p_loan uuid, p_action text, p_data jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare
  l public.borrow_loans;
  new_due date; line jsonb; q int;
  why text := left(btrim(coalesce(p_data ->> 'reason', '')), 500);
begin
  select * into l from public.borrow_loans where id = p_loan for update;
  if not found then raise exception 'ไม่พบใบยืม'; end if;
  if not public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']) then raise exception 'บัญชีนี้ไม่มีสิทธิ์ใช้งาน'; end if;
  if l.state <> 'out' then raise exception 'สถานะใบยืมเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่'; end if;

  if p_action = 'decline' then
    if not coalesce(public.can_edit_department(l.owner), false) then raise exception 'เฉพาะผู้ดูแลของหน่วยงาน % เท่านั้น', l.owner; end if;
    if l.extend_due is null then raise exception 'ไม่มีคำขอขยายเวลาค้างอยู่'; end if;
    update public.borrow_loans set extend_due = null, extend_reason = '',
      events = events || public.borrow_event('decline', 'ไม่อนุมัติการขยายเวลา' || case when why <> '' then ' · ' || why else '' end)
    where id = p_loan;
    return;
  end if;

  if l.borrower_id is distinct from auth.uid() then raise exception 'แจ้งได้เฉพาะผู้ยืมของใบนี้'; end if;
  if p_action = 'return' then
    if l.return_notice is not null then raise exception 'แจ้งคืนไว้แล้ว'; end if;
    update public.borrow_loans set return_notice = now(),
      events = events || public.borrow_event('notice', 'ผู้ยืมแจ้งคืนของ' || case when why <> '' then ' · ' || why else '' end)
    where id = p_loan;
  elsif p_action = 'extend' then
    new_due := (p_data ->> 'due')::date;
    if new_due is null or new_due <= l.due_date or new_due < public.borrow_today() then raise exception 'วันที่คืนใหม่ต้องหลังกำหนดเดิม'; end if;
    if new_due > l.start_date + 365 then raise exception 'ยืมได้ไม่เกิน 366 วัน'; end if;
    for line in select x from jsonb_array_elements(l.lines) x loop
      q := public.borrow_line_left(line);
      if q > 0 and public.borrow_available((line ->> 'item')::uuid, l.due_date + 1, new_due, p_loan) < q then
        raise exception '% มีผู้จองต่อในช่วงที่ขอขยาย', line ->> 'name';
      end if;
    end loop;
    update public.borrow_loans set extend_due = new_due, extend_reason = why,
      events = events || public.borrow_event('ask', 'ขอขยายกำหนดคืนเป็น ' || public.borrow_thai_date(new_due) || case when why <> '' then ' · ' || why else '' end)
    where id = p_loan;
  else
    raise exception 'ไม่รู้จักคำสั่ง %', p_action;
  end if;
end $$;

revoke all on function public.borrow_notify(uuid, text, jsonb), public.borrow_clear_notice() from public, anon;
grant execute on function public.borrow_notify(uuid, text, jsonb) to authenticated;

commit;
