-- ระบบจัดการผู้ใช้ 4 ระดับสิทธิ์
--   super_admin  = ผู้ดูแลระบบสูงสุด (Admin)
--   it_staff     = เจ้าหน้าที่ไอที      (เดิมคือ asset_manager / ผู้บันทึกครุภัณฑ์)
--   supply_staff = เจ้าหน้าที่พัสดุ
--   viewer       = ผู้ใช้งานทั่วไป
-- Run once in Supabase SQL Editor after all earlier migrations. Safe to re-run.
begin;

-- 1) Roles, display name and active flag -------------------------------------------------
alter table public.user_roles drop constraint if exists user_roles_role_check;
update public.user_roles set role = 'it_staff', updated_at = now() where role = 'asset_manager';
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('super_admin', 'it_staff', 'supply_staff', 'viewer'));
alter table public.user_roles add column if not exists full_name text;
alter table public.user_roles add column if not exists is_active boolean not null default true;

-- Accounts that exist in Authentication but never got a role row become general users.
insert into public.user_roles (user_id, email, role)
select id, lower(email), 'viewer' from auth.users where email is not null
on conflict (user_id) do nothing;

-- A disabled account keeps its login but loses every permission checked by RLS.
create or replace function public.has_access_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and is_active and role = any(allowed_roles)
  );
$$;
revoke all on function public.has_access_role(text[]) from public;
grant execute on function public.has_access_role(text[]) to authenticated;

-- 2) Pre-registered users: Admin sets the role by e-mail before the account exists ----------
create table if not exists public.user_invitations (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  full_name text,
  role text not null default 'viewer' check (role in ('super_admin', 'it_staff', 'supply_staff', 'viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.user_invitations enable row level security;
drop policy if exists "Super admins manage invitations" on public.user_invitations;
create policy "Super admins manage invitations"
on public.user_invitations for all to authenticated
using (public.has_access_role(array['super_admin']))
with check (public.has_access_role(array['super_admin']));
grant select, insert, update, delete on public.user_invitations to authenticated;

create or replace function public.assign_default_user_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.user_invitations%rowtype;
begin
  select * into v_invite from public.user_invitations where email = lower(new.email);
  insert into public.user_roles (user_id, email, role, full_name)
  values (
    new.id,
    lower(new.email),
    case when lower(new.email) = 'aphisit.s@ckr.ac.th' then 'super_admin' else coalesce(v_invite.role, 'viewer') end,
    v_invite.full_name
  )
  on conflict (user_id) do update
    set email = excluded.email,
        role = case when excluded.email = 'aphisit.s@ckr.ac.th' then 'super_admin' else public.user_roles.role end,
        updated_at = now();
  delete from public.user_invitations where email = lower(new.email);
  return new;
end;
$$;

-- 3) Guard rails: keep one active Admin, and nobody can demote or disable themselves --------
create or replace function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.user_id = auth.uid()
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'ไม่สามารถเปลี่ยนสิทธิ์หรือปิดใช้งานบัญชีของตนเองได้';
  end if;
  if old.role = 'super_admin' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or not new.is_active) then
    if (select count(*) from public.user_roles where role = 'super_admin' and is_active) <= 1 then
      raise exception 'ต้องมีผู้ดูแลระบบสูงสุดที่ใช้งานได้อย่างน้อย 1 บัญชี';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists user_roles_protect_last_super_admin on public.user_roles;
create trigger user_roles_protect_last_super_admin
before update of role, is_active or delete on public.user_roles
for each row execute function public.protect_last_super_admin();

-- 4) Admin helpers (no service_role key needed in the browser) -----------------------------
create or replace function public.list_app_users()
returns table (
  user_id uuid, email text, full_name text, role text, is_active boolean,
  created_at timestamptz, last_sign_in_at timestamptz, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_access_role(array['super_admin']) then
    raise exception 'เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น';
  end if;
  return query
    select r.user_id, r.email, r.full_name, r.role, r.is_active,
           u.created_at, u.last_sign_in_at, r.updated_at
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    order by r.email;
end;
$$;
revoke all on function public.list_app_users() from public;
grant execute on function public.list_app_users() to authenticated;

-- Sets the role of an existing account, or pre-registers the e-mail if the account does not exist yet.
create or replace function public.admin_set_user_access(p_email text, p_role text, p_full_name text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(p_email));
  v_user_id uuid;
begin
  if not public.has_access_role(array['super_admin']) then
    raise exception 'เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น';
  end if;
  if p_role not in ('super_admin', 'it_staff', 'supply_staff', 'viewer') then
    raise exception 'บทบาทไม่ถูกต้อง';
  end if;
  if v_email is null or position('@' in v_email) < 2 then
    raise exception 'อีเมลไม่ถูกต้อง';
  end if;
  select id into v_user_id from auth.users where lower(email) = v_email;
  if v_user_id is not null then
    insert into public.user_roles (user_id, email, role, full_name, assigned_by)
    values (v_user_id, v_email, p_role, nullif(btrim(p_full_name), ''), auth.uid())
    on conflict (user_id) do update
      set role = excluded.role,
          full_name = coalesce(excluded.full_name, public.user_roles.full_name),
          is_active = true,
          assigned_by = auth.uid(),
          updated_at = now();
    return 'updated';
  end if;
  insert into public.user_invitations (email, role, full_name, invited_by)
  values (v_email, p_role, nullif(btrim(p_full_name), ''), auth.uid())
  on conflict (email) do update set role = excluded.role, full_name = excluded.full_name, invited_by = excluded.invited_by, created_at = now();
  return 'invited';
end;
$$;
revoke all on function public.admin_set_user_access(text, text, text) from public;
grant execute on function public.admin_set_user_access(text, text, text) to authenticated;

-- 5) RLS by role ----------------------------------------------------------------------------
-- ครุภัณฑ์ IT: ทุกบทบาทดูได้ · Admin + เจ้าหน้าที่ไอที เพิ่ม/แก้ไข · Admin ลบ
-- Remove the broad "any logged-in user" policies from schema.sql in case it was re-run after role_access.sql.
drop policy if exists "Authenticated users can read assets" on public.it_assets;
drop policy if exists "Authenticated users can add assets" on public.it_assets;
drop policy if exists "Authenticated users can update assets" on public.it_assets;
drop policy if exists "Authenticated users can delete assets" on public.it_assets;
drop policy if exists "Super admins can delete assets" on public.it_assets;
create policy "Super admins can delete assets"
on public.it_assets for delete to authenticated
using (public.has_access_role(array['super_admin']));
drop policy if exists "Users with an app role can read assets" on public.it_assets;
drop policy if exists "Asset managers can add assets" on public.it_assets;
drop policy if exists "Super admins can update assets" on public.it_assets;
drop policy if exists "IT staff can add assets" on public.it_assets;
drop policy if exists "IT staff can update assets" on public.it_assets;
create policy "Users with an app role can read assets"
on public.it_assets for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
create policy "IT staff can add assets"
on public.it_assets for insert to authenticated
with check (public.has_access_role(array['super_admin', 'it_staff']));
create policy "IT staff can update assets"
on public.it_assets for update to authenticated
using (public.has_access_role(array['super_admin', 'it_staff']))
with check (public.has_access_role(array['super_admin', 'it_staff']));

drop policy if exists "Authenticated users can read asset images" on storage.objects;
create policy "Authenticated users can read asset images" on storage.objects
for select to authenticated
using (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "Authenticated users can upload asset images" on storage.objects;
create policy "Authenticated users can upload asset images" on storage.objects
for insert to authenticated
with check (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff']));
drop policy if exists "Authenticated users can replace asset images" on storage.objects;
create policy "Authenticated users can replace asset images" on storage.objects
for update to authenticated
using (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff']))
with check (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff']));
drop policy if exists "Authenticated users can delete asset images" on storage.objects;
create policy "Authenticated users can delete asset images" on storage.objects
for delete to authenticated
using (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff']));

-- คลังวัสดุ: ทุกบทบาทดูได้ · Admin + เจ้าหน้าที่พัสดุ เพิ่ม/แก้ไข/รับเข้า/เบิกจ่าย
drop policy if exists "Users with an app role can read inventory materials" on public.inventory_materials;
create policy "Users with an app role can read inventory materials"
on public.inventory_materials for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "Inventory managers can add materials" on public.inventory_materials;
create policy "Inventory managers can add materials"
on public.inventory_materials for insert to authenticated
with check (public.has_access_role(array['super_admin', 'supply_staff']));
drop policy if exists "Inventory managers can update materials" on public.inventory_materials;
create policy "Inventory managers can update materials"
on public.inventory_materials for update to authenticated
using (public.has_access_role(array['super_admin', 'supply_staff']))
with check (public.has_access_role(array['super_admin', 'supply_staff']));
drop policy if exists "Users with an app role can read inventory movements" on public.inventory_movements;
create policy "Users with an app role can read inventory movements"
on public.inventory_movements for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));

drop policy if exists "Users with an app role can read inventory material images" on storage.objects;
create policy "Users with an app role can read inventory material images"
on storage.objects for select to authenticated
using (bucket_id = 'inventory-material-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "Inventory managers can upload material images" on storage.objects;
create policy "Inventory managers can upload material images"
on storage.objects for insert to authenticated
with check (bucket_id = 'inventory-material-images' and public.has_access_role(array['super_admin', 'supply_staff']));
drop policy if exists "Inventory managers can remove material images" on storage.objects;
create policy "Inventory managers can remove material images"
on storage.objects for delete to authenticated
using (bucket_id = 'inventory-material-images' and public.has_access_role(array['super_admin', 'supply_staff']));

create or replace function public.record_inventory_movement(
  p_material_id uuid,
  p_type text,
  p_quantity numeric,
  p_recipient text default null,
  p_reference text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock numeric(14,3);
  v_next_stock numeric(14,3);
begin
  if auth.uid() is null or not public.has_access_role(array['super_admin', 'supply_staff']) then
    raise exception 'ไม่มีสิทธิ์จัดการคลังวัสดุ';
  end if;
  if p_type not in ('receive', 'issue') then
    raise exception 'ประเภทรายการรับเข้า/เบิกจ่ายไม่ถูกต้อง';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'จำนวนต้องมากกว่าศูนย์';
  end if;

  select quantity into v_stock
  from public.inventory_materials
  where id = p_material_id
  for update;
  if not found then raise exception 'ไม่พบวัสดุในคลัง'; end if;
  if p_type = 'issue' and v_stock < p_quantity then
    raise exception 'จำนวนคงเหลือไม่เพียงพอ';
  end if;
  v_next_stock := v_stock + case when p_type = 'receive' then p_quantity else -p_quantity end;

  update public.inventory_materials set quantity = v_next_stock where id = p_material_id;
  insert into public.inventory_movements(material_id, transaction_type, quantity, recipient, reference, note, actor_id)
  values (p_material_id, p_type, p_quantity, nullif(trim(p_recipient), ''), nullif(trim(p_reference), ''), nullif(trim(p_note), ''), auth.uid());

  return jsonb_build_object('material_id', p_material_id, 'quantity', v_next_stock, 'transaction_type', p_type);
end;
$$;
revoke all on function public.record_inventory_movement(uuid, text, numeric, text, text, text) from public;
grant execute on function public.record_inventory_movement(uuid, text, numeric, text, text, text) to authenticated;

-- ตั้งค่าระบบ: ทุกบทบาทที่ใช้งานได้อ่านได้ · Admin จัดการทั้งหมด · เจ้าหน้าที่ไอทีเพิ่ม/แก้รายชื่อผู้รับผิดชอบได้
drop policy if exists "Authenticated users can read system options" on public.system_options;
create policy "Authenticated users can read system options" on public.system_options
for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "IT staff can add assignees" on public.system_options;
create policy "IT staff can add assignees" on public.system_options
for insert to authenticated
with check (option_type = 'assignees' and public.has_access_role(array['it_staff']));
drop policy if exists "IT staff can update assignees" on public.system_options;
create policy "IT staff can update assignees" on public.system_options
for update to authenticated
using (option_type = 'assignees' and public.has_access_role(array['it_staff']))
with check (option_type = 'assignees' and public.has_access_role(array['it_staff']));

commit;
