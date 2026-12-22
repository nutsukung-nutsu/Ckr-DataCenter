-- ผู้ลงข้อมูลหน่วยงาน (dept_staff): เพิ่ม / แก้ไข / ตรวจสอบ / ย้ายครุภัณฑ์ได้เฉพาะหน่วยงานที่ผู้ดูแลระบบสูงสุดกำหนดให้
-- ส่วนอื่นดูได้อย่างเดียวเหมือนผู้ใช้งานทั่วไป · Keep in sync with src/roles.js
-- Run once in Supabase SQL Editor after 202612220001_supply_staff_manages_assets.sql. Safe to re-run.
begin;

-- 1) บทบาทใหม่ และหน่วยงานที่รับผิดชอบ (เก็บเป็น id ของหน่วยงาน เปลี่ยนชื่อหน่วยงานแล้วสิทธิ์ไม่หลุด) ------------
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('super_admin', 'it_staff', 'supply_staff', 'dept_staff', 'viewer'));
alter table public.user_roles add column if not exists department_ids uuid[] not null default '{}';
alter table public.user_invitations drop constraint if exists user_invitations_role_check;
alter table public.user_invitations add constraint user_invitations_role_check
  check (role in ('super_admin', 'it_staff', 'supply_staff', 'dept_staff', 'viewer'));
alter table public.user_invitations add column if not exists department_ids uuid[] not null default '{}';

-- A department recorder can do everything a viewer can, so every "viewer" rule also covers dept_staff.
create or replace function public.has_access_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and is_active
      and (role = any(allowed_roles) or (role = 'dept_staff' and 'viewer' = any(allowed_roles)))
  );
$$;

-- 2) ใครแก้ไขครุภัณฑ์ของหน่วยงานใดได้ -------------------------------------------------------------
create or replace function public.can_edit_department(p_department text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_access_role(array['super_admin', 'it_staff', 'supply_staff'])
    or exists (
      select 1
      from public.user_roles r
      join public.system_options o on o.id = any(r.department_ids) and o.option_type = 'departments'
      where r.user_id = auth.uid() and r.is_active and r.role = 'dept_staff' and o.value = btrim(p_department)
    );
$$;
revoke all on function public.can_edit_department(text) from public;
grant execute on function public.can_edit_department(text) to authenticated;

-- A department recorder may write an image file unless an asset of another department uses it.
create or replace function public.can_edit_asset_image(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_access_role(array['super_admin', 'it_staff', 'supply_staff'])
    or (public.has_access_role(array['dept_staff'])
        and not exists (
          select 1 from public.it_assets a
          where (a.image_path = p_path or p_path = any(a.image_paths))
            and not public.can_edit_department(a.department)
        ));
$$;
revoke all on function public.can_edit_asset_image(text) from public;
grant execute on function public.can_edit_asset_image(text) to authenticated;

-- 3) RLS ------------------------------------------------------------------------------------------
drop policy if exists "Asset staff can add assets" on public.it_assets;
create policy "Asset staff can add assets"
on public.it_assets for insert to authenticated
with check (public.can_edit_department(department));
drop policy if exists "Asset staff can update assets" on public.it_assets;
create policy "Asset staff can update assets"
on public.it_assets for update to authenticated
using (public.can_edit_department(department))
with check (public.can_edit_department(department));

drop policy if exists "Authenticated users can upload asset images" on storage.objects;
create policy "Authenticated users can upload asset images" on storage.objects
for insert to authenticated
with check (bucket_id = 'it-asset-images' and public.can_edit_asset_image(name));
drop policy if exists "Authenticated users can replace asset images" on storage.objects;
create policy "Authenticated users can replace asset images" on storage.objects
for update to authenticated
using (bucket_id = 'it-asset-images' and public.can_edit_asset_image(name))
with check (bucket_id = 'it-asset-images' and public.can_edit_asset_image(name));

-- 4) ฟังก์ชันเดิม: เปลี่ยนเฉพาะเงื่อนไขสิทธิ์ ---------------------------------------------------------
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text)
returns void
language plpgsql
as $$
declare
  def text;
begin
  if to_regprocedure(sig) is null then
    raise exception 'ไม่พบฟังก์ชัน % กรุณารันไฟล์ migration ก่อนหน้าให้ครบก่อน', sig;
  end if;
  def := pg_get_functiondef(to_regprocedure(sig));
  if position(new_text in def) > 0 then return; end if;
  if position(old_text in def) = 0 then
    raise exception 'ปรับสิทธิ์ในฟังก์ชัน % ไม่สำเร็จ กรุณารัน 202612220001_supply_staff_manages_assets.sql ก่อน', sig;
  end if;
  execute replace(def, old_text, new_text);
end;
$$;

select pg_temp.patch_function('public.record_asset_inspection(uuid, text, text, jsonb)',
  'not public.has_access_role(array[''super_admin'', ''it_staff'', ''supply_staff''])',
  'not public.can_edit_department((select department from public.it_assets where id = p_asset_id))');
-- Both the current and the new department must be the caller's.
select pg_temp.patch_function('public.record_asset_move(uuid, jsonb, date, text)',
  'not public.has_access_role(array[''super_admin'', ''it_staff'', ''supply_staff''])',
  'not public.can_edit_department((select department from public.it_assets where id = p_asset_id)) or (coalesce(p_to ? ''department'', false) and not public.can_edit_department(p_to ->> ''department''))');
select pg_temp.patch_function('public.admin_set_user_access(text, text, text)',
  '''supply_staff'', ''viewer''', '''supply_staff'', ''dept_staff'', ''viewer''');
-- A pre-registered user gets the chosen departments when the account is created.
select pg_temp.patch_function('public.assign_default_user_role()',
  '(user_id, email, role, full_name)', '(user_id, email, role, full_name, department_ids)');
select pg_temp.patch_function('public.assign_default_user_role()',
  'v_invite.full_name
  )', 'v_invite.full_name,
    coalesce(v_invite.department_ids, ''{}'')
  )');

commit;
