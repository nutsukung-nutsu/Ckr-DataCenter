-- ผู้ใช้ทุกคนแก้ชื่อ-นามสกุลของตนเองได้ (รหัสผ่านเปลี่ยนผ่าน Supabase Auth โดยตรง)
-- Run once in Supabase SQL Editor after 202612150001_four_level_user_roles.sql. Safe to re-run.
begin;

create or replace function public.update_my_profile(p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'กรุณาเข้าสู่ระบบ';
  end if;
  if length(coalesce(p_full_name, '')) > 120 then
    raise exception 'ชื่อยาวเกินไป';
  end if;
  -- Only the name column is touched, so a user cannot change their own role or status here.
  update public.user_roles
  set full_name = nullif(btrim(p_full_name), ''), updated_at = now()
  where user_id = auth.uid();
end;
$$;
revoke all on function public.update_my_profile(text) from public;
grant execute on function public.update_my_profile(text) to authenticated;

commit;
