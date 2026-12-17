-- บันทึกการตรวจสอบครุภัณฑ์ (ผลตรวจ + หมายเหตุ) ลงในประวัติ it_asset_history
-- Run once in Supabase SQL Editor after 202612170002_asset_history_log.sql. Safe to re-run.
begin;

alter table public.it_asset_history drop constraint if exists it_asset_history_action_check;
alter table public.it_asset_history add constraint it_asset_history_action_check
  check (action in ('insert', 'update', 'delete', 'inspect'));
create index if not exists it_asset_history_inspect_idx on public.it_asset_history(changed_at desc) where action = 'inspect';

-- Same people who can edit assets can record an inspection. Who/when are stamped by the server.
create or replace function public.record_asset_inspection(p_asset_id uuid, p_result text, p_note text default null, p_checks jsonb default '{}')
returns public.it_asset_history
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.it_assets;
  r public.it_asset_history;
begin
  if not public.has_access_role(array['super_admin', 'it_staff']) then
    raise exception 'ไม่มีสิทธิ์บันทึกการตรวจสอบ';
  end if;
  if coalesce(btrim(p_result), '') = '' then raise exception 'กรุณาเลือกผลการตรวจสอบ'; end if;
  if length(coalesce(p_note, '')) > 2000 then raise exception 'หมายเหตุยาวเกินไป'; end if;
  select * into a from public.it_assets where id = p_asset_id;
  if not found then raise exception 'ไม่พบครุภัณฑ์'; end if;
  insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
  values (a.id, a.asset_code, a.name, 'inspect',
          jsonb_build_object('result', btrim(p_result), 'note', nullif(btrim(coalesce(p_note, '')), ''), 'checks', coalesce(p_checks, '{}'::jsonb), 'status', a.status, 'location', a.location),
          auth.uid(), public.current_user_display_name())
  returning * into r;
  return r;
end;
$$;
revoke all on function public.record_asset_inspection(uuid, text, text, jsonb) from public;
grant execute on function public.record_asset_inspection(uuid, text, text, jsonb) to authenticated;

commit;
