import { ROLES, PERMISSIONS, roleInfo, roleLabel } from './roles.js';
import './users.css';

const MIGRATION_FILE = 'supabase/migrations/202612150001_four_level_user_roles.sql';

// Demo data so the page can be previewed without Supabase.
const demoUsers = [
  { user_id: 'demo-admin', email: 'aphisit.s@ckr.ac.th', full_name: 'ผู้ดูแลระบบ', role: 'super_admin', is_active: true, last_sign_in_at: new Date().toISOString() },
  { user_id: 'demo-it', email: 'it.staff@ckr.ac.th', full_name: 'เจ้าหน้าที่ไอที ตัวอย่าง', role: 'it_staff', is_active: true, last_sign_in_at: new Date(Date.now() - 864e5).toISOString() },
  { user_id: 'demo-supply', email: 'supply@ckr.ac.th', full_name: 'เจ้าหน้าที่พัสดุ ตัวอย่าง', role: 'supply_staff', is_active: true, last_sign_in_at: null },
  { user_id: 'demo-viewer', email: 'teacher@ckr.ac.th', full_name: 'อาจารย์ ตัวอย่าง', role: 'viewer', is_active: false, last_sign_in_at: new Date(Date.now() - 30 * 864e5).toISOString() },
];
const demoInvites = [{ email: 'new.staff@ckr.ac.th', full_name: 'บุคลากรใหม่', role: 'supply_staff', created_at: new Date().toISOString() }];

let search = '';
let roleFilter = 'all';

export async function renderUserAccess(context) {
  const { content, supabase, session, supabaseUrl, icon, renderIcons, toast, escapeHtml } = context;
  const projectId = supabaseUrl?.match(/^https:\/\/([^.]+)/)?.[1];
  const authUsersUrl = projectId ? `https://supabase.com/dashboard/project/${projectId}/auth/users` : 'https://supabase.com/dashboard';
  const currentUserId = session?.user?.id || 'demo-admin';
  let users = [];
  let invites = [];
  let loadError = '';

  const when = value => value ? new Date(value).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'ยังไม่เคยเข้าใช้';
  const roleOptions = selected => ROLES.map(role => `<option value="${role.key}" ${roleInfo(selected)?.key === role.key ? 'selected' : ''}>${role.label}</option>`).join('');
  const roleBadge = role => { const info = roleInfo(role); return `<span class="role-badge role-${info?.tone || 'none'}">${icon(info?.icon || 'circle-help', 13)} ${escapeHtml(roleLabel(role))}</span>`; };

  async function load() {
    loadError = '';
    if (!supabase) { users = demoUsers; invites = demoInvites; return; }
    const [usersResult, invitesResult] = await Promise.all([
      supabase.rpc('list_app_users'),
      supabase.from('user_invitations').select('email,full_name,role,created_at').order('created_at', { ascending: false }),
    ]);
    if (usersResult.error) {
      loadError = usersResult.error.message;
      // Fall back to the older table so the page still works before the migration is run.
      const fallback = await supabase.from('user_roles').select('user_id,email,role').order('email');
      users = (fallback.data || []).map(user => ({ ...user, is_active: true }));
    } else users = usersResult.data || [];
    invites = invitesResult.error ? [] : invitesResult.data || [];
  }

  function visibleUsers() {
    const term = search.trim().toLowerCase();
    return users.filter(user => (roleFilter === 'all' || roleInfo(user.role)?.key === roleFilter) && (!term || `${user.email} ${user.full_name || ''}`.toLowerCase().includes(term)));
  }

  function userRows() {
    const rows = visibleUsers();
    if (!rows.length) return `<tr><td colspan="5"><div class="table-empty">${icon('search-x', 21)}<span>ไม่พบผู้ใช้งานที่ตรงกับการค้นหา</span></div></td></tr>`;
    return rows.map(user => {
      const self = user.user_id === currentUserId;
      const lock = self ? 'disabled title="ไม่สามารถเปลี่ยนสิทธิ์บัญชีที่กำลังใช้งาน"' : '';
      return `<tr class="${user.is_active === false ? 'user-disabled' : ''}">
        <td><div class="user-cell"><span class="user-avatar role-${roleInfo(user.role)?.tone || 'none'}">${escapeHtml((user.full_name || user.email || '?')[0].toUpperCase())}</span><div><input class="user-name-input" data-user-id="${escapeHtml(user.user_id)}" value="${escapeHtml(user.full_name || '')}" placeholder="เพิ่มชื่อ-นามสกุล" aria-label="ชื่อของ ${escapeHtml(user.email)}" maxlength="120" /><small>${escapeHtml(user.email)}${self ? ' · <b>บัญชีของคุณ</b>' : ''}</small></div></div></td>
        <td><select class="role-select" data-user-id="${escapeHtml(user.user_id)}" ${lock}>${roleOptions(user.role)}</select></td>
        <td><button type="button" class="user-status-toggle ${user.is_active === false ? 'off' : 'on'}" data-user-id="${escapeHtml(user.user_id)}" ${lock}>${icon(user.is_active === false ? 'user-x' : 'user-check', 15)} ${user.is_active === false ? 'ปิดใช้งาน' : 'ใช้งานได้'}</button></td>
        <td><span class="user-last-seen">${escapeHtml(when(user.last_sign_in_at))}</span></td>
        <td>${roleBadge(user.role)}</td>
      </tr>`;
    }).join('');
  }

  function inviteRows() {
    if (!invites.length) return '';
    return `<section class="panel user-invites"><div class="asset-panel-head"><div><h3>รอสร้างบัญชี (${invites.length})</h3><p>กำหนดสิทธิ์ไว้แล้ว ระบบจะใช้สิทธิ์นี้ทันทีเมื่อสร้างบัญชีด้วยอีเมลนี้</p></div><a class="button secondary" href="${authUsersUrl}" target="_blank" rel="noopener noreferrer">${icon('external-link', 15)} สร้างบัญชีใน Supabase</a></div><div class="table-scroll"><table><thead><tr><th>อีเมล</th><th>ชื่อ</th><th>สิทธิ์ที่จะได้รับ</th><th>บันทึกเมื่อ</th><th></th></tr></thead><tbody>${invites.map(invite => `<tr><td>${escapeHtml(invite.email)}</td><td>${escapeHtml(invite.full_name || '—')}</td><td>${roleBadge(invite.role)}</td><td>${escapeHtml(when(invite.created_at))}</td><td><button type="button" class="catalog-delete" data-cancel-invite="${escapeHtml(invite.email)}">ยกเลิก</button></td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function matrix() {
    return `<section class="panel permission-matrix"><div class="asset-panel-head"><div><h3>ตารางสิทธิ์การใช้งาน</h3><p>สิ่งที่แต่ละบทบาททำได้ · ฐานข้อมูลบังคับใช้ตามตารางนี้ด้วย</p></div></div><div class="table-scroll"><table><thead><tr><th>การใช้งาน</th>${ROLES.map(role => `<th class="matrix-role">${role.label}</th>`).join('')}</tr></thead><tbody>${PERMISSIONS.map(permission => `<tr><td>${permission.label}</td>${ROLES.map(role => `<td class="matrix-cell">${permission.roles.includes(role.key) ? `<span class="matrix-yes" aria-label="ได้">${icon('check', 16)}</span>` : '<span class="matrix-no" aria-label="ไม่ได้">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  }

  function draw() {
    const counts = Object.fromEntries(ROLES.map(role => [role.key, users.filter(user => roleInfo(user.role)?.key === role.key && user.is_active !== false).length]));
    const disabled = users.filter(user => user.is_active === false).length;
    content.innerHTML = `<div class="page-heading"><div><span class="section-kicker">USER MANAGEMENT</span><h1>จัดการผู้ใช้งาน</h1><p>เพิ่มผู้ใช้ กำหนดสิทธิ์ 4 ระดับ และปิดการใช้งานบัญชีที่ไม่ใช้แล้ว</p></div><div class="heading-actions"><button class="button secondary" id="refresh-users">${icon('rotate-cw', 15)} รีเฟรช</button></div></div>
      ${!supabase ? '<div class="settings-readonly">โหมดตัวอย่าง · ข้อมูลในหน้านี้เป็นตัวอย่างและจะไม่ถูกบันทึก</div>' : ''}
      ${loadError ? `<div class="settings-readonly user-migration-warning">${icon('triangle-alert', 16)} ฐานข้อมูลยังไม่รองรับการจัดการผู้ใช้แบบใหม่ ให้รันไฟล์ <code>${MIGRATION_FILE}</code> ใน Supabase SQL Editor ก่อน (${escapeHtml(loadError)})</div>` : ''}
      <section class="role-summary">${ROLES.map(role => `<button type="button" class="role-card role-${role.tone} ${roleFilter === role.key ? 'active' : ''}" data-role-filter="${role.key}"><span class="role-card-icon">${icon(role.icon, 20)}</span><span class="role-card-text"><strong>${role.label}</strong><small>${role.description}</small></span><b>${counts[role.key]}</b></button>`).join('')}</section>
      <section class="panel user-add"><div class="asset-panel-head"><div><h3>เพิ่มผู้ใช้ / กำหนดสิทธิ์</h3><p>ถ้ามีบัญชีอยู่แล้ว ระบบจะเปลี่ยนสิทธิ์ทันที · ถ้ายังไม่มี ระบบจะจำสิทธิ์ไว้จนกว่าจะสร้างบัญชีใน Supabase</p></div></div>
        <form id="add-user-form" class="user-add-form"><label><span>อีเมล</span><input name="email" type="email" required placeholder="name@ckr.ac.th" autocomplete="off" /></label><label><span>ชื่อ-นามสกุล</span><input name="fullName" maxlength="120" placeholder="ไม่บังคับ" /></label><label><span>สิทธิ์</span><select name="role">${roleOptions('viewer')}</select></label><button type="submit" class="button primary">${icon('user-plus', 16)} บันทึกสิทธิ์</button></form>
        <p class="user-add-note">${icon('info', 14)} การสร้างบัญชีและตั้งรหัสผ่านทำที่ <a href="${authUsersUrl}" target="_blank" rel="noopener noreferrer">Supabase → Authentication → Users</a> (ปุ่ม Add user / Invite user) เพื่อไม่ต้องเก็บกุญแจผู้ดูแลฐานข้อมูลไว้ในหน้าเว็บ</p>
      </section>
      ${inviteRows()}
      <section class="panel asset-panel user-list"><div class="asset-panel-head"><div><h3>บัญชีผู้ใช้งาน (${users.length})</h3><p>${disabled ? `ปิดใช้งานอยู่ ${disabled} บัญชี · ` : ''}บัญชีที่ปิดใช้งานจะเข้าสู่ระบบไม่ได้และมองไม่เห็นข้อมูล</p></div></div>
        <div class="table-toolbar"><label class="search-box">${icon('search', 16)}<input id="user-search" placeholder="ค้นหาชื่อหรืออีเมล…" value="${escapeHtml(search)}" /></label><div class="filters"><select id="user-role-filter"><option value="all">ทุกสิทธิ์</option>${ROLES.map(role => `<option value="${role.key}" ${roleFilter === role.key ? 'selected' : ''}>${role.label}</option>`).join('')}</select></div></div>
        <div class="table-scroll"><table class="user-table"><thead><tr><th>ผู้ใช้งาน</th><th>สิทธิ์</th><th>สถานะ</th><th>เข้าใช้ล่าสุด</th><th>บทบาท</th></tr></thead><tbody id="user-rows">${userRows()}</tbody></table></div>
      </section>
      ${matrix()}`;
    bind();
    renderIcons();
  }

  function redrawRows() {
    const body = content.querySelector('#user-rows');
    if (!body) return;
    body.innerHTML = userRows();
    bindRows();
    renderIcons();
  }

  async function updateUser(userId, changes, successMessage) {
    if (supabase) {
      const { error } = await supabase.from('user_roles').update({ ...changes, assigned_by: session.user.id, updated_at: new Date().toISOString() }).eq('user_id', userId);
      if (error) { toast(`บันทึกไม่สำเร็จ: ${error.message}`, true); await load(); draw(); return false; }
    }
    const user = users.find(item => item.user_id === userId);
    if (user) Object.assign(user, changes);
    toast(successMessage);
    return true;
  }

  function bindRows() {
    content.querySelectorAll('.role-select').forEach(select => select.addEventListener('change', async () => {
      if (await updateUser(select.dataset.userId, { role: select.value }, `เปลี่ยนสิทธิ์เป็น “${roleLabel(select.value)}” แล้ว`)) draw();
    }));
    content.querySelectorAll('.user-status-toggle').forEach(button => button.addEventListener('click', async () => {
      const user = users.find(item => item.user_id === button.dataset.userId);
      if (!user) return;
      const next = user.is_active === false;
      if (!next && !confirm(`ปิดการใช้งานบัญชี ${user.email}?\nบัญชีนี้จะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง`)) return;
      if (await updateUser(user.user_id, { is_active: next }, next ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว')) draw();
    }));
    content.querySelectorAll('.user-name-input').forEach(input => input.addEventListener('change', async () => {
      await updateUser(input.dataset.userId, { full_name: input.value.trim() || null }, 'บันทึกชื่อแล้ว');
    }));
  }

  function bind() {
    content.querySelector('#refresh-users').addEventListener('click', async () => { await load(); draw(); toast('อัปเดตรายชื่อผู้ใช้แล้ว'); });
    content.querySelector('#user-search').addEventListener('input', event => { search = event.target.value; redrawRows(); });
    content.querySelector('#user-role-filter').addEventListener('change', event => { roleFilter = event.target.value; draw(); });
    content.querySelectorAll('[data-role-filter]').forEach(card => card.addEventListener('click', () => { roleFilter = roleFilter === card.dataset.roleFilter ? 'all' : card.dataset.roleFilter; draw(); }));
    content.querySelectorAll('[data-cancel-invite]').forEach(button => button.addEventListener('click', async () => {
      const email = button.dataset.cancelInvite;
      if (supabase) {
        const { error } = await supabase.from('user_invitations').delete().eq('email', email);
        if (error) return toast(`ยกเลิกไม่สำเร็จ: ${error.message}`, true);
      }
      invites = invites.filter(invite => invite.email !== email);
      draw(); toast('ยกเลิกการกำหนดสิทธิ์ล่วงหน้าแล้ว');
    }));
    content.querySelector('#add-user-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const email = form.elements.email.value.trim().toLowerCase();
      const fullName = form.elements.fullName.value.trim();
      const role = form.elements.role.value;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      let result = 'invited';
      if (supabase) {
        const { data, error } = await supabase.rpc('admin_set_user_access', { p_email: email, p_role: role, p_full_name: fullName || null });
        submit.disabled = false;
        if (error) return toast(`บันทึกไม่สำเร็จ: ${error.message}`, true);
        result = data;
        await load();
      } else {
        submit.disabled = false;
        const existing = users.find(user => user.email === email);
        if (existing) { Object.assign(existing, { role, is_active: true, ...(fullName ? { full_name: fullName } : {}) }); result = 'updated'; }
        else invites = [{ email, full_name: fullName, role, created_at: new Date().toISOString() }, ...invites.filter(invite => invite.email !== email)];
      }
      draw();
      toast(result === 'updated' ? `กำหนดสิทธิ์ ${email} เป็น “${roleLabel(role)}” แล้ว` : `บันทึกสิทธิ์ล่วงหน้าแล้ว · สร้างบัญชี ${email} ใน Supabase เพื่อเริ่มใช้งาน`);
    });
    bindRows();
  }

  content.innerHTML = `<div class="materials-loading">กำลังโหลดผู้ใช้งาน…</div>`;
  await load();
  draw();
}
