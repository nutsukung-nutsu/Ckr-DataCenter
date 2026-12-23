import { downloadUserTemplate, reviewUserCsv } from './users-csv.js';
import { ROLES, PERMISSIONS, roleInfo, roleLabel } from './roles.js';
import { columnFilter, filterTable } from './column-filter.js';
import './users.css';

const MIGRATION_FILE = 'supabase/migrations/202612150001_four_level_user_roles.sql';
const DEPARTMENT_MIGRATION_FILE = 'supabase/migrations/202612220002_department_recorders.sql';
const DEPT_ROLE = 'dept_staff';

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
const userFilter = columnFilter(); const inviteFilter = columnFilter(); const matrixFilter = columnFilter(); // ตัวกรองที่หัวคอลัมน์

export async function renderUserAccess(context) {
  const { content, departments = [], supabase, session, supabaseUrl, icon, renderIcons, toast, escapeHtml } = context;
  const projectId = supabaseUrl?.match(/^https:\/\/([^.]+)/)?.[1];
  const authUsersUrl = projectId ? `https://supabase.com/dashboard/project/${projectId}/auth/users` : 'https://supabase.com/dashboard';
  const currentUserId = session?.user?.id || 'demo-admin';
  let users = [];
  let invites = [];
  let loadError = '';
  let departmentsReady = true;
  let addDepartments = []; // departments picked in the add-user form

  const when = value => value ? `${new Date(value).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })} เวลา ${new Date(value).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : 'ยังไม่เคยเข้าใช้';
  const roleOptions = selected => ROLES.map(role => `<option value="${role.key}" ${roleInfo(selected)?.key === role.key ? 'selected' : ''}>${role.label}</option>`).join('');
  const roleBadge = role => { const info = roleInfo(role); return `<span class="role-badge role-${info?.tone || 'none'}">${icon(info?.icon || 'circle-help', 13)} ${escapeHtml(roleLabel(role))}</span>`; };

  const departmentNames = ids => (ids || []).map(id => departments.find(dept => String(dept.id) === String(id))?.value).filter(Boolean);
  const departmentButton = (ids, attrs, required = false) => { const names = departmentNames(ids); return `<button type="button" class="user-depts ${names.length ? '' : required ? 'is-empty is-required' : 'is-empty'}" ${attrs} title="${escapeHtml(names.join(', ') || 'ยังไม่ได้กำหนดหน่วยงาน')}">${icon(names.length || required ? 'building-2' : 'plus', 15)}<span>${names.length ? escapeHtml(names[0]) : 'กำหนดหน่วยงาน'}</span>${names.length > 1 ? `<b>+${names.length - 1}</b>` : ''}${icon('chevron-down', 13)}</button>`; };

  // Resolves with the chosen department ids, or null when cancelled.
  function pickDepartments(title, selected = [], heading = 'หน่วยงานที่สังกัด') {
    return new Promise(resolve => {
      const chosen = new Set(selected.map(String));
      const overlay = document.createElement('div');
      overlay.className = 'user-password-dialog user-dept-dialog';
      overlay.innerHTML = `<form class="panel" role="dialog" aria-modal="true" aria-label="${heading}"><h3>${icon('building-2', 18)} ${heading}</h3><p>${escapeHtml(title)}</p><input type="search" placeholder="ค้นหาหน่วยงาน…" aria-label="ค้นหาหน่วยงาน" autocomplete="off" />
        <div class="user-dept-list">${departments.map(dept => `<label data-name="${escapeHtml(dept.value.toLowerCase())}"><input type="checkbox" value="${escapeHtml(dept.id)}" ${chosen.has(String(dept.id)) ? 'checked' : ''} /><span>${escapeHtml(dept.value)}</span></label>`).join('') || '<p>ยังไม่มีหน่วยงาน เพิ่มได้ที่เมนูตั้งค่าระบบ</p>'}</div>
        <div class="user-dialog-actions"><small></small><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">ตกลง</button></div></form>`;
      document.body.append(overlay);
      renderIcons();
      const picked = () => [...overlay.querySelectorAll('[type="checkbox"]:checked')].map(box => box.value);
      const sync = () => { const count = picked().length; overlay.querySelector('small').textContent = `เลือกแล้ว ${count} หน่วยงาน`; overlay.querySelector('[type="submit"]').disabled = !count; };
      const close = value => { overlay.remove(); resolve(value); };
      overlay.addEventListener('click', event => { if (event.target === overlay || event.target.closest('[data-close]')) close(null); });
      overlay.addEventListener('keydown', event => { if (event.key === 'Escape') close(null); });
      overlay.addEventListener('change', sync);
      const searchBox = overlay.querySelector('[type="search"]');
      searchBox.addEventListener('input', () => { const term = searchBox.value.trim().toLowerCase(); overlay.querySelectorAll('[data-name]').forEach(row => { row.hidden = !row.dataset.name.includes(term); }); });
      searchBox.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
      overlay.querySelector('form').addEventListener('submit', event => { event.preventDefault(); close(picked()); });
      sync(); searchBox.focus();
    });
  }

  // Account creation and password reset run in the admin-create-user Edge Function (service key stays in Supabase).
  async function callAdminFunction(body) {
    const { data, error } = await supabase.functions.invoke('admin-create-user', { body });
    if (!error) return { data };
    let message = error.message;
    try { const detail = await error.context?.json?.(); if (detail?.error) message = detail.error; } catch { /* keep generic message */ }
    if (/Failed to send|not found|404/i.test(message)) message = 'ยังไม่ได้ติดตั้ง Edge Function “admin-create-user” ใน Supabase (ดูขั้นตอนใน supabase/ROLES.md)';
    return { error: `ไม่สำเร็จ: ${message}` };
  }

  function openPasswordDialog(userId, email) {
    document.querySelector('.user-password-dialog')?.remove();
    const overlay = document.createElement('div');
    overlay.className = 'user-password-dialog';
    overlay.innerHTML = `<form class="panel" role="dialog" aria-modal="true" aria-label="ตั้งรหัสผ่านใหม่"><h3>${icon('key-round', 18)} ตั้งรหัสผ่านใหม่</h3><p>${escapeHtml(email)}</p><label><span>รหัสผ่านใหม่</span><input name="password" type="password" minlength="6" required autocomplete="new-password" placeholder="อย่างน้อย 6 ตัวอักษร" /></label><label><span>ยืนยันรหัสผ่าน</span><input name="confirm" type="password" minlength="6" required autocomplete="new-password" /></label><div class="user-dialog-actions"><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">บันทึกรหัสผ่าน</button></div></form>`;
    document.body.append(overlay);
    renderIcons();
    const form = overlay.querySelector('form');
    const close = () => overlay.remove();
    overlay.addEventListener('click', event => { if (event.target === overlay || event.target.closest('[data-close]')) close(); });
    form.elements.password.focus();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const password = form.elements.password.value;
      if (password !== form.elements.confirm.value) return toast('รหัสผ่านทั้งสองช่องไม่ตรงกัน', true);
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      if (supabase) {
        const { error } = await callAdminFunction({ action: 'set_password', user_id: userId, password });
        submit.disabled = false;
        if (error) return toast(error, true);
      }
      close();
      toast(`ตั้งรหัสผ่านใหม่ให้ ${email} แล้ว`);
    });
  }

  async function load() {
    loadError = '';
    if (!supabase) { users = demoUsers; invites = demoInvites; return; }
    const [usersResult, invitesResult, userDepts, inviteDepts] = await Promise.all([
      supabase.rpc('list_app_users'),
      supabase.from('user_invitations').select('email,full_name,role,created_at').order('created_at', { ascending: false }),
      supabase.from('user_roles').select('user_id,department_ids'),
      supabase.from('user_invitations').select('email,department_ids'),
    ]);
    departmentsReady = !userDepts.error && !inviteDepts.error;
    if (usersResult.error) {
      loadError = usersResult.error.message;
      // Fall back to the older table so the page still works before the migration is run.
      const fallback = await supabase.from('user_roles').select('user_id,email,role').order('email');
      users = (fallback.data || []).map(user => ({ ...user, is_active: true }));
    } else users = usersResult.data || [];
    invites = invitesResult.error ? [] : invitesResult.data || [];
    const idsByUser = new Map((userDepts.data || []).map(row => [row.user_id, row.department_ids]));
    const idsByEmail = new Map((inviteDepts.data || []).map(row => [row.email, row.department_ids]));
    users.forEach(user => { user.department_ids = idsByUser.get(user.user_id) || []; });
    invites.forEach(invite => { invite.department_ids = idsByEmail.get(invite.email) || []; });
  }

  function visibleUsers() {
    const term = search.trim().toLowerCase();
    const columns = [{ label: 'ผู้ใช้งาน', get: user => user.full_name || user.email }, { label: 'สิทธิ์', get: user => roleLabel(user.role) }, { label: 'หน่วยงาน', get: user => departmentNames(user.department_ids) }, { label: 'สถานะ', get: user => (user.is_active === false ? 'ปิดใช้งาน' : 'ใช้งานได้') }, { label: 'เข้าใช้ล่าสุด', date: user => user.last_sign_in_at }, null];
    return userFilter.rows(columns, users.filter(user => (roleFilter === 'all' || roleInfo(user.role)?.key === roleFilter) && (!term || `${user.email} ${user.full_name || ''}`.toLowerCase().includes(term))));
  }

  function userRows() {
    const rows = visibleUsers();
    if (!rows.length) return `<tr><td colspan="6"><div class="table-empty">${icon('search-x', 21)}<span>ไม่พบผู้ใช้งานที่ตรงกับการค้นหา</span></div></td></tr>`;
    return rows.map(user => {
      const self = user.user_id === currentUserId;
      const lock = self ? 'disabled title="ไม่สามารถเปลี่ยนสิทธิ์บัญชีที่กำลังใช้งาน"' : '';
      return `<tr class="${user.is_active === false ? 'user-disabled' : ''}">
        <td><div class="user-cell"><span class="user-avatar role-${roleInfo(user.role)?.tone || 'none'}">${escapeHtml((user.full_name || user.email || '?')[0].toUpperCase())}</span><div><input class="user-name-input" data-user-id="${escapeHtml(user.user_id)}" value="${escapeHtml(user.full_name || '')}" placeholder="เพิ่มชื่อ-นามสกุล" aria-label="ชื่อของ ${escapeHtml(user.email)}" maxlength="120" /><small>${escapeHtml(user.email)}${self ? ' · <b>บัญชีของคุณ</b>' : ''}</small></div></div></td>
        <td><select class="role-select" data-user-id="${escapeHtml(user.user_id)}" ${lock}>${roleOptions(user.role)}</select></td>
        <td>${user.role === DEPT_ROLE || departmentsReady ? departmentButton(user.department_ids, `data-dept-user="${escapeHtml(user.user_id)}"`, user.role === DEPT_ROLE) : '—'}</td>
        <td><button type="button" class="user-status-toggle ${user.is_active === false ? 'off' : 'on'}" data-user-id="${escapeHtml(user.user_id)}" ${lock}>${icon(user.is_active === false ? 'user-x' : 'user-check', 15)} ${user.is_active === false ? 'ปิดใช้งาน' : 'ใช้งานได้'}</button></td>
        <td><span class="user-last-seen">${escapeHtml(when(user.last_sign_in_at))}</span></td>
        <td><button type="button" class="user-password-button" data-password-user="${escapeHtml(user.user_id)}" data-password-email="${escapeHtml(user.email)}">${icon('key-round', 14)} ตั้งรหัสผ่าน</button></td>
      </tr>`;
    }).join('');
  }

  function inviteRows() {
    if (!invites.length) return '';
    return `<section class="panel user-invites"><div class="asset-panel-head"><div><h3>รอสร้างบัญชี (${invites.length})</h3><p>กำหนดสิทธิ์ไว้แล้ว ระบบจะใช้สิทธิ์นี้ทันทีเมื่อสร้างบัญชีด้วยอีเมลนี้</p></div><a class="button secondary" href="${authUsersUrl}" target="_blank" rel="noopener noreferrer">${icon('external-link', 15)} สร้างบัญชีใน Supabase</a></div><div class="table-scroll"><table><thead><tr><th>อีเมล</th><th>ชื่อ</th><th>สิทธิ์ที่จะได้รับ</th><th>บันทึกเมื่อ</th><th></th></tr></thead><tbody>${invites.map(invite => `<tr><td>${escapeHtml(invite.email)}</td><td>${escapeHtml(invite.full_name || '—')}</td><td>${roleBadge(invite.role)}${invite.role === DEPT_ROLE ? `<small class="invite-depts">${escapeHtml(departmentNames(invite.department_ids).join(', ') || 'ยังไม่ได้กำหนดหน่วยงาน')}</small>` : ''}</td><td>${escapeHtml(when(invite.created_at))}</td><td><button type="button" class="catalog-delete" data-cancel-invite="${escapeHtml(invite.email)}">ยกเลิก</button></td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function matrix() {
    return `<section class="panel permission-matrix"><div class="asset-panel-head"><div><h3>ตารางสิทธิ์การใช้งาน</h3><p>สิ่งที่แต่ละบทบาททำได้ · ฐานข้อมูลบังคับใช้ตามตารางนี้ด้วย</p></div></div><div class="table-scroll"><table><thead><tr><th>การใช้งาน</th>${ROLES.map(role => `<th class="matrix-role">${role.label}</th>`).join('')}</tr></thead><tbody>${PERMISSIONS.map(permission => `<tr><td>${permission.label}</td>${ROLES.map(role => `<td class="matrix-cell">${permission.roles.includes(role.key) ? `<span class="matrix-yes" aria-label="ได้">${icon('check', 16)}</span>` : permission.scoped?.includes(role.key) ? `<span class="matrix-scoped">${icon('building-2', 14)} เฉพาะหน่วยงานตน</span>` : '<span class="matrix-no" aria-label="ไม่ได้">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  }

  function draw() {
    const counts = Object.fromEntries(ROLES.map(role => [role.key, users.filter(user => roleInfo(user.role)?.key === role.key && user.is_active !== false).length]));
    const disabled = users.filter(user => user.is_active === false).length;
    content.innerHTML = `<div class="page-heading"><div><span class="section-kicker">USER MANAGEMENT</span><h1>จัดการผู้ใช้งาน</h1><p>เพิ่มผู้ใช้ กำหนดสิทธิ์ 5 ระดับ และปิดการใช้งานบัญชีที่ไม่ใช้แล้ว</p></div><div class="heading-actions"><button class="button secondary" id="refresh-users">${icon('rotate-cw', 15)} รีเฟรช</button></div></div>
      ${!supabase ? '<div class="settings-readonly">โหมดตัวอย่าง · ข้อมูลในหน้านี้เป็นตัวอย่างและจะไม่ถูกบันทึก</div>' : ''}
      ${loadError ? `<div class="settings-readonly user-migration-warning">${icon('triangle-alert', 16)} ฐานข้อมูลยังไม่รองรับการจัดการผู้ใช้แบบใหม่ ให้รันไฟล์ <code>${MIGRATION_FILE}</code> ใน Supabase SQL Editor ก่อน (${escapeHtml(loadError)})</div>` : ''}
      ${!loadError && !departmentsReady ? `<div class="settings-readonly user-migration-warning">${icon('triangle-alert', 16)} ยังกำหนดผู้ลงข้อมูลหน่วยงานไม่ได้ ให้รันไฟล์ <code>${DEPARTMENT_MIGRATION_FILE}</code> ใน Supabase SQL Editor ก่อน</div>` : ''}
      <section class="role-summary">${ROLES.map(role => `<button type="button" class="role-card role-${role.tone} ${roleFilter === role.key ? 'active' : ''}" data-role-filter="${role.key}"><span class="role-card-icon">${icon(role.icon, 20)}</span><span class="role-card-text"><strong>${role.label}</strong><small>${role.description}</small></span><b>${counts[role.key]}</b></button>`).join('')}</section>
      <section class="panel user-add"><div class="asset-panel-head"><div><h3>เพิ่มผู้ใช้ / กำหนดสิทธิ์</h3><p>ใส่รหัสผ่านเพื่อสร้างบัญชีให้ใช้งานได้ทันที · ถ้ามีบัญชีอยู่แล้ว ระบบจะเปลี่ยนสิทธิ์ (และรหัสผ่านถ้าใส่)</p></div><div class="user-csv"><button type="button" class="button secondary" id="import-users">${icon('file-up', 16)} นำเข้า CSV</button><button type="button" class="button secondary" id="user-csv-template">${icon('file-down', 16)} แบบฟอร์ม CSV</button><input id="user-import-file" type="file" accept=".csv,text/csv" hidden /></div></div>
        <form id="add-user-form" class="user-add-form"><label><span>อีเมล</span><input name="email" type="email" required placeholder="name@ckr.ac.th" autocomplete="off" /></label><label><span>ชื่อ</span><input name="firstName" maxlength="60" placeholder="ชื่อ" /></label><label><span>นามสกุล</span><input name="lastName" maxlength="60" placeholder="นามสกุล" /></label><label><span>รหัสผ่าน</span><input name="password" type="password" minlength="6" autocomplete="new-password" placeholder="อย่างน้อย 6 ตัวอักษร" /></label><label><span>สิทธิ์</span><select name="role">${roleOptions('viewer')}</select></label><div class="user-add-depts" id="add-user-depts" hidden></div><button type="submit" class="button primary">${icon('user-plus', 16)} บันทึกสิทธิ์</button></form>
        <p class="user-add-note">${icon('info', 14)} ถ้าไม่ใส่รหัสผ่าน ระบบจะจำสิทธิ์ไว้ แล้วสร้างบัญชีภายหลังที่ <a href="${authUsersUrl}" target="_blank" rel="noopener noreferrer">Supabase → Authentication → Users</a> · ผู้ใช้เปลี่ยนชื่อและรหัสผ่านเองได้ที่เมนู “ข้อมูลของฉัน” (คลิกชื่อมุมขวาบน)</p>
        <p class="user-add-note">${icon('file-spreadsheet', 14)} ไฟล์ CSV: ช่องสิทธิ์ใส่ ${ROLES.map(role => `“${role.label}”`).join(' ')} · หลายหน่วยงานคั่นด้วย ; · ชื่อหน่วยงานต้องตรงกับในตั้งค่าระบบ</p>
      </section>
      ${inviteRows()}
      <section class="panel asset-panel user-list"><div class="asset-panel-head"><div><h3>บัญชีผู้ใช้งาน (${users.length})</h3><p>${disabled ? `ปิดใช้งานอยู่ ${disabled} บัญชี · ` : ''}บัญชีที่ปิดใช้งานจะเข้าสู่ระบบไม่ได้และมองไม่เห็นข้อมูล</p></div></div>
        <div class="table-toolbar"><label class="search-box">${icon('search', 16)}<input id="user-search" placeholder="ค้นหาชื่อหรืออีเมล…" value="${escapeHtml(search)}" /></label><div class="filters"><select id="user-role-filter"><option value="all">ทุกสิทธิ์</option>${ROLES.map(role => `<option value="${role.key}" ${roleFilter === role.key ? 'selected' : ''}>${role.label}</option>`).join('')}</select></div></div>
        <div class="table-scroll"><table class="user-table"><thead><tr><th>ผู้ใช้งาน</th><th>สิทธิ์</th><th>หน่วยงาน</th><th>สถานะ</th><th>เข้าใช้ล่าสุด</th><th>รหัสผ่าน</th></tr></thead><tbody id="user-rows">${userRows()}</tbody></table></div>
      </section>
      ${matrix()}`;
    mountFilters();
    bind();
    renderIcons();
  }

  function mountFilters() {
    userFilter.mount({ table: content.querySelector('.user-table'), onChange: redrawRows });
    const inviteTable = content.querySelector('.user-invites table'); if (inviteTable) filterTable(inviteFilter, inviteTable);
    filterTable(matrixFilter, content.querySelector('.permission-matrix table'), { text: cell => cell.querySelector('[aria-label]')?.getAttribute('aria-label') || cell.textContent });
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
    if (changes.department_ids && userId === session?.user?.id) context.onOwnDepartments?.(changes.department_ids);
    toast(successMessage);
    return true;
  }

  function bindRows() {
    content.querySelectorAll('.role-select').forEach(select => select.addEventListener('change', async () => {
      const changes = { role: select.value };
      if (select.value === DEPT_ROLE) {
        const user = users.find(item => item.user_id === select.dataset.userId);
        const ids = await pickDepartments(user?.full_name || user?.email || '', user?.department_ids, 'หน่วยงานที่ลงข้อมูลได้');
        if (!ids) return redrawRows();
        changes.department_ids = ids;
      }
      if (await updateUser(select.dataset.userId, changes, `เปลี่ยนสิทธิ์เป็น “${roleLabel(select.value)}” แล้ว`)) draw();
    }));
    content.querySelectorAll('[data-dept-user]').forEach(button => button.addEventListener('click', async () => {
      const user = users.find(item => item.user_id === button.dataset.deptUser);
      const ids = user && await pickDepartments(user.full_name || user.email, user.department_ids, user.role === DEPT_ROLE ? 'หน่วยงานที่ลงข้อมูลได้' : 'หน่วยงานที่สังกัด');
      if (ids && await updateUser(user.user_id, { department_ids: ids }, `กำหนดหน่วยงาน ${ids.length} แห่งแล้ว`)) redrawRows();
    }));
    content.querySelectorAll('.user-status-toggle').forEach(button => button.addEventListener('click', async () => {
      const user = users.find(item => item.user_id === button.dataset.userId);
      if (!user) return;
      const next = user.is_active === false;
      if (!next && !confirm(`ปิดการใช้งานบัญชี ${user.email}?\nบัญชีนี้จะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง`)) return;
      if (await updateUser(user.user_id, { is_active: next }, next ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว')) draw();
    }));
    content.querySelectorAll('[data-password-user]').forEach(button => button.addEventListener('click', () => openPasswordDialog(button.dataset.passwordUser, button.dataset.passwordEmail)));
    content.querySelectorAll('.user-name-input').forEach(input => input.addEventListener('change', async () => {
      await updateUser(input.dataset.userId, { full_name: input.value.trim() || null }, 'บันทึกชื่อแล้ว');
    }));
  }

  // บัญชีเดิมแก้เฉพาะช่องที่มีข้อมูล · บัญชีใหม่สร้างเป็นผู้ใช้ทั่วไปก่อน แล้วจึงกำหนดสิทธิ์ผู้ลงข้อมูลพร้อมหน่วยงาน
  async function saveImported({ email, fullName, password, role, finalRole, deptIds, user, invite }) {
    const changes = { ...(fullName ? { full_name: fullName } : {}), ...(role ? { role } : {}), ...(deptIds.length ? { department_ids: deptIds } : {}) };
    if (!supabase) {
      if (user) Object.assign(user, changes);
      else if (password) { users.push({ user_id: `demo-${Date.now()}-${email}`, email, full_name: fullName, role: finalRole, department_ids: deptIds, is_active: true, last_sign_in_at: null }); const i = invites.indexOf(invite); if (i >= 0) invites.splice(i, 1); }
      else if (invite) Object.assign(invite, changes);
      else invites.unshift({ email, full_name: fullName, role: finalRole, department_ids: deptIds, created_at: new Date().toISOString() });
      return null;
    }
    const update = async (table, column, value, patch) => {
      const { data, error } = await supabase.from(table).update(patch).eq(column, value).select(column);
      return error ? error.message : data?.length ? null : 'ไม่พบบัญชีที่จะบันทึก';
    };
    if (user) {
      if (Object.keys(changes).length) {
        const error = await update('user_roles', 'user_id', user.user_id, { ...changes, assigned_by: session.user.id, updated_at: new Date().toISOString() });
        if (error) return error;
        if (changes.department_ids && user.user_id === session.user.id) context.onOwnDepartments?.(changes.department_ids);
      }
      return password ? (await callAdminFunction({ action: 'set_password', user_id: user.user_id, password })).error || null : null;
    }
    const firstRole = finalRole === DEPT_ROLE ? 'viewer' : finalRole;
    const name = fullName || invite?.full_name || null;
    let status = 'invited';
    if (password) {
      const { data, error } = await callAdminFunction({ action: 'create', email, password, role: firstRole, full_name: name });
      if (error) return error;
      status = data.status;
    } else {
      const { data, error } = await supabase.rpc('admin_set_user_access', { p_email: email, p_role: firstRole, p_full_name: name });
      if (error) return error.message;
      status = data;
    }
    const rest = { ...(firstRole !== finalRole ? { role: finalRole } : {}), ...(deptIds.length ? { department_ids: deptIds } : {}) };
    return Object.keys(rest).length ? update(status === 'invited' ? 'user_invitations' : 'user_roles', 'email', email, rest) : null;
  }

  async function importUsers(file) {
    const entries = await reviewUserCsv(file, { users, invites, departments, departmentsReady, selfEmail: session?.user?.email, toast });
    if (!entries?.length) return;
    const failed = [];
    for (const [index, entry] of entries.entries()) {
      toast(`กำลังนำเข้าผู้ใช้ ${index + 1}/${entries.length}…`);
      const error = await saveImported(entry);
      if (error) failed.push(`${entry.email}: ${error}`);
    }
    if (supabase) await load();
    draw();
    toast(failed.length ? `นำเข้าสำเร็จ ${entries.length - failed.length} รายการ · ไม่สำเร็จ ${failed.length} รายการ (${failed[0]})` : `นำเข้าผู้ใช้สำเร็จ ${entries.length} รายการ`, failed.length > 0);
  }

  function bind() {
    const csvInput = content.querySelector('#user-import-file');
    content.querySelector('#import-users').addEventListener('click', () => csvInput.click());
    content.querySelector('#user-csv-template').addEventListener('click', downloadUserTemplate);
    csvInput.addEventListener('change', async () => { const file = csvInput.files?.[0]; csvInput.value = ''; if (file) await importUsers(file); });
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
    const addForm = content.querySelector('#add-user-form'), addDepts = content.querySelector('#add-user-depts');
    addDepartments = [];
    const drawAddDepts = () => {
      const recorder = addForm.elements.role.value === DEPT_ROLE;
      addDepts.hidden = !recorder && !departmentsReady;
      addDepts.innerHTML = `<span>${recorder ? 'หน่วยงานที่ลงข้อมูลได้' : 'หน่วยงานที่สังกัด'}</span>${departmentButton(addDepartments, 'data-add-depts')}`;
      renderIcons();
    };
    addForm.elements.role.addEventListener('change', drawAddDepts);
    drawAddDepts();
    addDepts.addEventListener('click', async event => {
      if (!event.target.closest('[data-add-depts]')) return;
      const ids = await pickDepartments(addForm.elements.email.value.trim() || 'ผู้ใช้ใหม่', addDepartments, addForm.elements.role.value === DEPT_ROLE ? 'หน่วยงานที่ลงข้อมูลได้' : 'หน่วยงานที่สังกัด');
      if (ids) { addDepartments = ids; drawAddDepts(); }
    });
    addForm.addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const email = form.elements.email.value.trim().toLowerCase();
      const fullName = [form.elements.firstName.value.trim(), form.elements.lastName.value.trim()].filter(Boolean).join(' ');
      const password = form.elements.password.value;
      const role = form.elements.role.value;
      const submit = form.querySelector('button[type="submit"]');
      if (password && password.length < 6) return toast('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร', true);
      const deptIds = departmentsReady ? addDepartments : [];
      if (role === DEPT_ROLE && !departmentsReady) return toast(`ยังไม่ได้รันไฟล์ ${DEPARTMENT_MIGRATION_FILE} ใน Supabase`, true);
      if (role === DEPT_ROLE && !deptIds.length) return toast('เลือกหน่วยงานที่ลงข้อมูลได้อย่างน้อย 1 หน่วยงาน', true);
      // The account is saved as a view-only user first; the department role and its departments are then written together.
      const firstRole = role === DEPT_ROLE ? 'viewer' : role;
      const saveDepartments = async status => {
        if (!deptIds.length) return true;
        const { data, error } = await supabase.from(status === 'invited' ? 'user_invitations' : 'user_roles').update({ role, department_ids: deptIds }).eq('email', email).select('email');
        if (!error && data?.length) return true;
        toast(`บันทึกผู้ใช้แล้วเป็น “${roleLabel(firstRole)}” แต่กำหนดหน่วยงานไม่สำเร็จ${error ? `: ${error.message}` : ''}`, true);
        return false;
      };
      submit.disabled = true;
      let result = 'invited';
      if (supabase && password) {
        const { data, error } = await callAdminFunction({ action: 'create', email, password, role: firstRole, full_name: fullName || null });
        submit.disabled = false;
        if (error) return toast(error, true);
        result = data.status;
        const saved = await saveDepartments(result);
        await load();
        if (!saved) return draw();
      } else if (supabase) {
        const { data, error } = await supabase.rpc('admin_set_user_access', { p_email: email, p_role: firstRole, p_full_name: fullName || null });
        submit.disabled = false;
        if (error) return toast(`บันทึกไม่สำเร็จ: ${error.message}`, true);
        result = data;
        const saved = await saveDepartments(result);
        await load();
        if (!saved) return draw();
      } else {
        submit.disabled = false;
        const existing = users.find(user => user.email === email);
        if (existing) { Object.assign(existing, { role, ...(deptIds.length ? { department_ids: deptIds } : {}), is_active: true, ...(fullName ? { full_name: fullName } : {}) }); result = 'updated'; }
        else if (password) { users = [...users, { user_id: `demo-${Date.now()}`, email, full_name: fullName, role, department_ids: deptIds, is_active: true, last_sign_in_at: null }]; result = 'created'; }
        else invites = [{ email, full_name: fullName, role, department_ids: deptIds, created_at: new Date().toISOString() }, ...invites.filter(invite => invite.email !== email)];
      }
      draw();
      toast(result === 'created' ? `สร้างบัญชี ${email} แล้ว · เข้าสู่ระบบด้วยรหัสผ่านที่ตั้งไว้ได้ทันที` : result === 'updated' ? `กำหนดสิทธิ์ ${email} เป็น “${roleLabel(role)}” แล้ว${password ? ' และเปลี่ยนรหัสผ่านแล้ว' : ''}` : `บันทึกสิทธิ์ล่วงหน้าแล้ว · สร้างบัญชี ${email} ใน Supabase เพื่อเริ่มใช้งาน`);
    });
    bindRows();
  }

  content.innerHTML = `<div class="materials-loading">กำลังโหลดผู้ใช้งาน…</div>`;
  await load();
  draw();
}
