// Supabase Edge Function: admin-create-user
// Lets a ผู้ดูแลระบบสูงสุด (super_admin) create an account with a password, or reset a user's password.
// The service_role key never leaves Supabase: Edge Functions receive it as SUPABASE_SERVICE_ROLE_KEY automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ROLES = ['super_admin', 'it_staff', 'supply_staff', 'viewer'];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Caller must be an active super_admin (checked by the database, same rule as RLS).
    const { data: isAdmin, error: roleError } = await userClient.rpc('has_access_role', { allowed_roles: ['super_admin'] });
    if (roleError || isAdmin !== true) return json({ error: 'เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น' }, 403);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8) return json({ error: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' }, 400);

    if (body.action === 'set_password') {
      if (typeof body.user_id !== 'string') return json({ error: 'ไม่พบผู้ใช้' }, 400);
      const { error } = await admin.auth.admin.updateUserById(body.user_id, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ status: 'password_updated' });
    }

    if (body.action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const role = String(body.role ?? 'viewer');
      const fullName = String(body.full_name ?? '').trim() || null;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'อีเมลไม่ถูกต้อง' }, 400);
      if (!ROLES.includes(role)) return json({ error: 'บทบาทไม่ถูกต้อง' }, 400);

      // Records the role (and name) first, as the caller, so the database's own checks apply.
      const { data: result, error: accessError } = await userClient.rpc('admin_set_user_access', {
        p_email: email, p_role: role, p_full_name: fullName,
      });
      if (accessError) return json({ error: accessError.message }, 400);

      if (result === 'updated') {
        // Account already exists: update its password.
        const { data: row, error: lookupError } = await userClient.from('user_roles').select('user_id').eq('email', email).single();
        if (lookupError || !row) return json({ error: lookupError?.message ?? 'ไม่พบผู้ใช้' }, 400);
        const { error } = await admin.auth.admin.updateUserById(row.user_id, { password });
        if (error) return json({ error: error.message }, 400);
        return json({ status: 'updated' });
      }

      // New account: the database trigger applies the role saved above.
      const { error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: fullName ? { full_name: fullName } : {},
      });
      if (error) return json({ error: error.message }, 400);
      return json({ status: 'created' });
    }

    return json({ error: 'คำสั่งไม่ถูกต้อง' }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
