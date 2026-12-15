import { roleInfo, roleLabel } from './roles.js';
import './users.css';

// "ข้อมูลของฉัน": every signed-in user can change their own name and password.
export async function renderProfile(context) {
  const { content, supabase, session, userRole, icon, renderIcons, toast, escapeHtml, onNameChange } = context;
  const email = session?.user?.email || 'demo@ckr.ac.th';
  let fullName = '';
  if (supabase && session?.user) {
    const { data } = await supabase.from('user_roles').select('full_name').eq('user_id', session.user.id).single();
    fullName = data?.full_name || '';
  } else fullName = localStorage.getItem('bcn-ckr-demo-full-name') || '';
  const [firstName, ...rest] = fullName.split(/\s+/).filter(Boolean);
  const lastName = rest.join(' ');
  const info = roleInfo(userRole);

  content.innerHTML = `<div class="page-heading"><div><span class="section-kicker">MY PROFILE</span><h1>ข้อมูลของฉัน</h1><p>แก้ไขชื่อ นามสกุล และรหัสผ่านสำหรับเข้าสู่ระบบ</p></div></div>
    <div class="profile-grid">
      <section class="panel profile-card"><span class="user-avatar role-${info?.tone || 'none'}">${escapeHtml((fullName || email)[0].toUpperCase())}</span><strong id="profile-display-name">${escapeHtml(fullName || 'ยังไม่ได้ตั้งชื่อ')}</strong><small>${escapeHtml(email)}</small><span class="role-badge role-${info?.tone || 'none'}">${icon(info?.icon || 'circle-help', 13)} ${escapeHtml(roleLabel(userRole))}</span></section>
      <div class="profile-forms">
        <section class="panel"><div class="asset-panel-head"><div><h3>ชื่อ-นามสกุล</h3><p>ชื่อนี้จะแสดงในรายชื่อผู้ใช้งาน</p></div></div>
          <form id="profile-name-form" class="profile-form"><label><span>ชื่อ</span><input name="firstName" maxlength="60" value="${escapeHtml(firstName || '')}" required /></label><label><span>นามสกุล</span><input name="lastName" maxlength="60" value="${escapeHtml(lastName)}" /></label><button type="submit" class="button primary">${icon('save', 16)} บันทึกชื่อ</button></form></section>
        <section class="panel"><div class="asset-panel-head"><div><h3>เปลี่ยนรหัสผ่าน</h3><p>รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร</p></div></div>
          <form id="profile-password-form" class="profile-form"><label class="full"><span>รหัสผ่านปัจจุบัน</span><input name="current" type="password" autocomplete="current-password" required /></label><label><span>รหัสผ่านใหม่</span><input name="password" type="password" minlength="8" autocomplete="new-password" required /></label><label><span>ยืนยันรหัสผ่านใหม่</span><input name="confirm" type="password" minlength="8" autocomplete="new-password" required /></label><button type="submit" class="button primary">${icon('key-round', 16)} เปลี่ยนรหัสผ่าน</button></form></section>
      </div>
    </div>`;
  renderIcons();

  content.querySelector('#profile-name-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = [form.elements.firstName.value.trim(), form.elements.lastName.value.trim()].filter(Boolean).join(' ');
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    if (supabase) {
      const { error } = await supabase.rpc('update_my_profile', { p_full_name: name });
      submit.disabled = false;
      if (error) return toast(/update_my_profile/.test(error.message) ? 'ฐานข้อมูลยังไม่รองรับ · ให้ผู้ดูแลรัน migration 202612150002_self_service_profile.sql' : `บันทึกไม่สำเร็จ: ${error.message}`, true);
    } else { submit.disabled = false; localStorage.setItem('bcn-ckr-demo-full-name', name); }
    content.querySelector('#profile-display-name').textContent = name || 'ยังไม่ได้ตั้งชื่อ';
    onNameChange?.(name);
    toast('บันทึกชื่อแล้ว');
  });

  content.querySelector('#profile-password-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.password.value;
    if (password.length < 8) return toast('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร', true);
    if (password !== form.elements.confirm.value) return toast('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน', true);
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    if (supabase) {
      // Confirm the current password first, then change it.
      const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: form.elements.current.value });
      if (checkError) { submit.disabled = false; return toast('รหัสผ่านปัจจุบันไม่ถูกต้อง', true); }
      const { error } = await supabase.auth.updateUser({ password });
      submit.disabled = false;
      if (error) return toast(`เปลี่ยนรหัสผ่านไม่สำเร็จ: ${error.message}`, true);
    } else submit.disabled = false;
    form.reset();
    toast('เปลี่ยนรหัสผ่านแล้ว');
  });
}
