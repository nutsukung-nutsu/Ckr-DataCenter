-- ประวัติการเพิ่ม / แก้ไข / ลบ ครุภัณฑ์ทุกครั้ง (สำหรับรายงานตรวจสอบรายเดือนและประจำปีในอนาคต)
-- Run once in Supabase SQL Editor after 202612170001_asset_audit_names.sql. Safe to re-run.
begin;

create table if not exists public.it_asset_history (
  id bigint generated always as identity primary key,
  asset_id uuid not null,              -- no FK: history stays after an asset is deleted
  asset_code text,
  asset_name text,
  action text not null check (action in ('insert', 'update', 'delete')),
  changes jsonb not null default '{}', -- update: {"field": {"old": .., "new": ..}}; insert/delete: full record
  changed_by uuid references auth.users(id) on delete set null,
  changed_by_name text,
  changed_at timestamptz not null default now()
);
create index if not exists it_asset_history_asset_idx on public.it_asset_history(asset_id, changed_at desc);
create index if not exists it_asset_history_changed_at_idx on public.it_asset_history(changed_at desc);

alter table public.it_asset_history enable row level security;
drop policy if exists "Users with an app role can read asset history" on public.it_asset_history;
create policy "Users with an app role can read asset history"
on public.it_asset_history for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
-- No insert/update/delete policies: only the trigger below writes, and nobody can edit or erase history.
revoke insert, update, delete on public.it_asset_history from anon, authenticated;
grant select on public.it_asset_history to authenticated;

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

drop trigger if exists it_assets_log_history on public.it_assets;
create trigger it_assets_log_history after insert or update or delete on public.it_assets
for each row execute function public.it_assets_log_history();

commit;
