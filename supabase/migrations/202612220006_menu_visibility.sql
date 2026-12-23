-- กำหนดเมนูที่ผู้ลงข้อมูลหน่วยงานและผู้ใช้งานทั่วไปมองเห็น (ผู้ดูแลระบบสูงสุด ไอที และพัสดุ เป็นผู้กำหนด)
-- ซ่อนเฉพาะเมนูและหน้าในเว็บ ไม่ได้เปลี่ยนสิทธิ์อ่านข้อมูลใน RLS · Keep keys in sync with src/menu-visibility.js
-- Run once in Supabase SQL Editor after 202612220002_department_recorders.sql. Safe to re-run.
begin;

-- No row = visible. Only the two general roles can be limited, so staff can never lock themselves out.
create table if not exists public.menu_visibility (
  role text not null check (role in ('dept_staff', 'viewer')),
  menu_key text not null check (menu_key in ('qr-labels', 'materials', 'borrow-return', 'annual-inventory', 'reports', 'settings')),
  visible boolean not null default true,
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (role, menu_key)
);
alter table public.menu_visibility enable row level security;
revoke all on public.menu_visibility from anon;
grant select, insert, update on public.menu_visibility to authenticated;

drop policy if exists "Users with an app role can read menu visibility" on public.menu_visibility;
create policy "Users with an app role can read menu visibility"
on public.menu_visibility for select to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff', 'viewer']));
drop policy if exists "Staff can add menu visibility" on public.menu_visibility;
create policy "Staff can add menu visibility"
on public.menu_visibility for insert to authenticated
with check (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
drop policy if exists "Staff can update menu visibility" on public.menu_visibility;
create policy "Staff can update menu visibility"
on public.menu_visibility for update to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']))
with check (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));

-- ค่าเริ่มต้น: ผู้ใช้งานทั่วไปไม่เห็นหน้าพิมพ์สติ๊กเกอร์ และทั้งสองกลุ่มไม่เห็นหน้าตั้งค่าระบบ (ดูได้อย่างเดียวอยู่แล้ว)
insert into public.menu_visibility (role, menu_key, visible, updated_by) values
  ('viewer', 'qr-labels', false, null),
  ('viewer', 'settings', false, null),
  ('dept_staff', 'settings', false, null)
on conflict (role, menu_key) do nothing;

commit;
