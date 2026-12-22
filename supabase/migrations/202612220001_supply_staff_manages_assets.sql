-- เจ้าหน้าที่พัสดุ (supply_staff) จัดการได้ทุกส่วน ยกเว้นจัดการผู้ใช้งาน กำหนดสิทธิ์ และปิดการใช้งานบัญชี
-- บทบาทอื่นคงเดิม · Keep in sync with src/roles.js
-- Run once in Supabase SQL Editor after 202612210001_asset_moves.sql. Safe to re-run.
begin;

-- 1) ครุภัณฑ์: เพิ่ม / แก้ไข (รวมนำเข้า CSV) และลบ --------------------------------------------
drop policy if exists "IT staff can add assets" on public.it_assets;
drop policy if exists "Asset staff can add assets" on public.it_assets;
create policy "Asset staff can add assets"
on public.it_assets for insert to authenticated
with check (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));

drop policy if exists "IT staff can update assets" on public.it_assets;
drop policy if exists "Asset staff can update assets" on public.it_assets;
create policy "Asset staff can update assets"
on public.it_assets for update to authenticated
using (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']))
with check (public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));

drop policy if exists "Super admins can delete assets" on public.it_assets;
drop policy if exists "Admins and supply staff can delete assets" on public.it_assets;
create policy "Admins and supply staff can delete assets"
on public.it_assets for delete to authenticated
using (public.has_access_role(array['super_admin', 'supply_staff']));

-- 2) ภาพครุภัณฑ์ -----------------------------------------------------------------------------
drop policy if exists "Authenticated users can upload asset images" on storage.objects;
create policy "Authenticated users can upload asset images" on storage.objects
for insert to authenticated
with check (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
drop policy if exists "Authenticated users can replace asset images" on storage.objects;
create policy "Authenticated users can replace asset images" on storage.objects
for update to authenticated
using (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']))
with check (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));
drop policy if exists "Authenticated users can delete asset images" on storage.objects;
create policy "Authenticated users can delete asset images" on storage.objects
for delete to authenticated
using (bucket_id = 'it-asset-images' and public.has_access_role(array['super_admin', 'it_staff', 'supply_staff']));

-- 3) ตั้งค่าระบบ รวมถึงรายชื่อผู้รับผิดชอบ -------------------------------------------------------
drop policy if exists "Super admins can add system options" on public.system_options;
drop policy if exists "Admins and supply staff can add system options" on public.system_options;
create policy "Admins and supply staff can add system options" on public.system_options
for insert to authenticated
with check (public.has_access_role(array['super_admin', 'supply_staff']));
drop policy if exists "Super admins can update system options" on public.system_options;
drop policy if exists "Admins and supply staff can update system options" on public.system_options;
create policy "Admins and supply staff can update system options" on public.system_options
for update to authenticated
using (public.has_access_role(array['super_admin', 'supply_staff']))
with check (public.has_access_role(array['super_admin', 'supply_staff']));
drop policy if exists "Super admins can delete system options" on public.system_options;
drop policy if exists "Admins and supply staff can delete system options" on public.system_options;
create policy "Admins and supply staff can delete system options" on public.system_options
for delete to authenticated
using (public.has_access_role(array['super_admin', 'supply_staff']));

-- 4) บันทึกการตรวจสอบ และย้ายที่ตั้ง: เปลี่ยนเฉพาะรายชื่อบทบาทในฟังก์ชันเดิม ----------------------
do $do$
declare
  sig text;
  def text;
begin
  foreach sig in array array[
    'public.record_asset_inspection(uuid, text, text, jsonb)',
    'public.record_asset_move(uuid, jsonb, date, text)'
  ] loop
    if to_regprocedure(sig) is null then
      raise exception 'ไม่พบฟังก์ชัน % กรุณารัน 202612170003_asset_inspections.sql และ 202612210001_asset_moves.sql ก่อน', sig;
    end if;
    def := pg_get_functiondef(to_regprocedure(sig));
    -- can_edit_department = already upgraded by 202612220002_department_recorders.sql
    if position('''supply_staff''' in def) = 0 and position('can_edit_department' in def) = 0 then
      def := replace(def, 'array[''super_admin'', ''it_staff'']', 'array[''super_admin'', ''it_staff'', ''supply_staff'']');
      if position('''supply_staff''' in def) = 0 then
        raise exception 'ปรับสิทธิ์ในฟังก์ชัน % ไม่สำเร็จ', sig;
      end if;
      execute def;
    end if;
  end loop;
end;
$do$;

commit;
