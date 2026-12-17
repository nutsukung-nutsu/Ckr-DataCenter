-- เก็บชื่อผู้ลงข้อมูล / ผู้อัปเดตล่าสุดของครุภัณฑ์ (it_assets)
-- Run once in Supabase SQL Editor. Safe to re-run.
begin;

alter table public.it_assets add column if not exists created_by_name text;
alter table public.it_assets add column if not exists updated_by uuid references auth.users(id) on delete set null;
alter table public.it_assets add column if not exists updated_by_name text;

-- Name of the signed-in user: full name from user_roles, else email.
create or replace function public.current_user_display_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(btrim(r.full_name), ''), r.email, (select email from auth.users where id = auth.uid()))
  from (select 1) x
  left join public.user_roles r on r.user_id = auth.uid();
$$;

-- Stamp who/when on every insert and update (the browser cannot fake these).
create or replace function public.it_assets_stamp_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_by_name := coalesce(public.current_user_display_name(), new.created_by_name);
    new.updated_at := new.created_at;
    new.updated_by := null;
    new.updated_by_name := null;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.updated_at := now();
    if auth.uid() is not null then
      new.updated_by := auth.uid();
      new.updated_by_name := public.current_user_display_name();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists it_assets_stamp_audit on public.it_assets;
create trigger it_assets_stamp_audit before insert or update on public.it_assets
for each row execute function public.it_assets_stamp_audit();

-- Fill names for records entered before this migration.
alter table public.it_assets disable trigger it_assets_stamp_audit;
alter table public.it_assets disable trigger it_assets_set_updated_at;
update public.it_assets a
set created_by_name = coalesce(nullif(btrim(r.full_name), ''), r.email, u.email)
from auth.users u
left join public.user_roles r on r.user_id = u.id
where a.created_by = u.id and a.created_by_name is null;
alter table public.it_assets enable trigger it_assets_set_updated_at;
alter table public.it_assets enable trigger it_assets_stamp_audit;

commit;
