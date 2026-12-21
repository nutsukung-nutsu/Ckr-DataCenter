-- บันทึกการเคลื่อนย้ายครุภัณฑ์ (ย้ายที่ตั้ง) ลงประวัติ it_asset_history เป็น action 'move'
-- Run once in Supabase SQL Editor after 202612170003_asset_inspections.sql. Safe to re-run.
begin;

alter table public.it_asset_history drop constraint if exists it_asset_history_action_check;
alter table public.it_asset_history add constraint it_asset_history_action_check
  check (action in ('insert', 'update', 'delete', 'inspect', 'move'));
create index if not exists it_asset_history_move_idx on public.it_asset_history(changed_at desc) where action = 'move';

-- Same history trigger as before, but an update made by record_asset_move is logged once, as 'move', not also as 'update'.
create or replace function public.it_assets_log_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  diff jsonb := '{}';
  k text;
  o jsonb;
  n jsonb;
  skip constant text[] := array['updated_at', 'updated_by', 'updated_by_name', 'created_at', 'created_by', 'created_by_name'];
begin
  if tg_op = 'UPDATE' then
    if coalesce(current_setting('app.asset_move', true), '') = '1' then return new; end if;
    o := to_jsonb(old); n := to_jsonb(new);
    for k in select jsonb_object_keys(n) loop
      if not (k = any(skip)) and (o -> k) is distinct from (n -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('old', o -> k, 'new', n -> k));
      end if;
    end loop;
    if diff = '{}' then return new; end if;
    insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
    values (new.id, new.asset_code, new.name, 'update', diff, auth.uid(), public.current_user_display_name());
    return new;
  elsif tg_op = 'INSERT' then
    insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
    values (new.id, new.asset_code, new.name, 'insert', to_jsonb(new), auth.uid(), public.current_user_display_name());
    return new;
  else
    insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
    values (old.id, old.asset_code, old.name, 'delete', to_jsonb(old), auth.uid(), public.current_user_display_name());
    return old;
  end if;
end;
$$;

-- Move an asset: updates building/floor/location/department/assignee and logs one 'move' row
-- {"fields": {"location": {"old":..,"new":..}, ...}, "moved_on": "YYYY-MM-DD", "reason": ".."}
create or replace function public.record_asset_move(p_asset_id uuid, p_to jsonb, p_moved_on date default current_date, p_reason text default null)
returns public.it_asset_history
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.it_assets;
  r public.it_asset_history;
  diff jsonb := '{}';
  k text;
  allowed constant text[] := array['building', 'floor', 'location', 'department', 'assignee'];
  nv text;
begin
  if not public.has_access_role(array['super_admin', 'it_staff']) then
    raise exception 'ไม่มีสิทธิ์บันทึกการย้ายครุภัณฑ์';
  end if;
  if length(coalesce(p_reason, '')) > 2000 then raise exception 'เหตุผลยาวเกินไป'; end if;
  select * into a from public.it_assets where id = p_asset_id for update;
  if not found then raise exception 'ไม่พบครุภัณฑ์'; end if;
  for k in select jsonb_object_keys(coalesce(p_to, '{}')) loop
    if not (k = any(allowed)) then raise exception 'ไม่สามารถย้ายข้อมูล %', k; end if;
    nv := nullif(btrim(coalesce(p_to ->> k, '')), '');
    if (to_jsonb(a) ->> k) is distinct from nv then
      diff := diff || jsonb_build_object(k, jsonb_build_object('old', to_jsonb(a) -> k, 'new', to_jsonb(nv)));
    end if;
  end loop;
  if diff = '{}' then raise exception 'ที่ตั้งใหม่ไม่ต่างจากเดิม'; end if;

  perform set_config('app.asset_move', '1', true);
  update public.it_assets set
    building   = case when diff ? 'building'   then diff -> 'building'   ->> 'new' else building end,
    floor      = case when diff ? 'floor'      then diff -> 'floor'      ->> 'new' else floor end,
    location   = case when diff ? 'location'   then diff -> 'location'   ->> 'new' else location end,
    department = case when diff ? 'department' then diff -> 'department' ->> 'new' else department end,
    assignee   = case when diff ? 'assignee'   then diff -> 'assignee'   ->> 'new' else assignee end
  where id = a.id;
  perform set_config('app.asset_move', '0', true);

  insert into public.it_asset_history(asset_id, asset_code, asset_name, action, changes, changed_by, changed_by_name)
  values (a.id, a.asset_code, a.name, 'move',
          jsonb_build_object('fields', diff, 'moved_on', coalesce(p_moved_on, current_date), 'reason', nullif(btrim(coalesce(p_reason, '')), '')),
          auth.uid(), public.current_user_display_name())
  returning * into r;
  return r;
end;
$$;
revoke all on function public.record_asset_move(uuid, jsonb, date, text) from public;
grant execute on function public.record_asset_move(uuid, jsonb, date, text) to authenticated;

commit;
