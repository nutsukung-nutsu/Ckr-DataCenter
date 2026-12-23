// Which menus general users see. Set per role by staff in ตั้งค่าระบบ › เมนูของผู้ใช้งาน.
// This hides menus and pages only; what data a role can read or change is decided by RLS.
// Keep the keys in sync with supabase/migrations/202612220006_menu_visibility.sql
import { columnSort, sortTable } from './column-sort.js';
import { roleInfo } from './roles.js';
import './menu-visibility.css';

const MIGRATION_FILE = 'supabase/migrations/202612220006_menu_visibility.sql';
const LIMITED_ROLES = ['dept_staff', 'viewer'];
const MENUS = [
  { key: 'qr-labels', group: 'ทะเบียนครุภัณฑ์', label: 'QR Code / พิมพ์สติ๊กเกอร์', icon: 'qr-code', hint: 'ปิดแล้วยังสแกน QR ดูข้อมูลครุภัณฑ์ได้ตามปกติ' },
  { key: 'materials', group: 'งานบริการและตรวจนับ', label: 'คลังวัสดุและเบิกจ่าย', icon: 'warehouse', hint: 'ดูยอดคงเหลือของวัสดุ' },
  { key: 'allocation', group: 'งานบริการและตรวจนับ', label: 'การจัดสรรครุภัณฑ์', icon: 'arrow-right-left', hint: 'ขอจัดสรรและดูประวัติการจัดสรร' },
  { key: 'borrow-return', group: 'งานบริการและตรวจนับ', label: 'การยืม-คืนครุภัณฑ์', icon: 'arrow-left-right', hint: 'ขอยืมและติดตามรายการยืม' },
  { key: 'annual-inventory', group: 'งานบริการและตรวจนับ', label: 'ตรวจนับประจำปี', icon: 'clipboard-check', hint: 'สรุปผลการตรวจสอบประจำปี' },
  { key: 'reports', group: 'รายงานและเอกสาร', label: 'รายงานและเอกสาร', icon: 'file-text', hint: 'ค่าเสื่อม ประวัติการตรวจสอบ ยืม-คืน ซ่อมบำรุง และแทงจำหน่าย' },
  { key: 'settings', group: 'ตั้งค่าระบบ', label: 'ตั้งค่าระบบ', icon: 'settings', hint: 'สองกลุ่มนี้ดูรายการได้อย่างเดียวอยู่แล้ว' },
];
const DEMO_KEY = 'bcn-ckr-demo-hidden-menus';
const DEFAULT_HIDDEN = ['viewer:qr-labels', 'viewer:settings', 'dept_staff:settings'];

let hidden = new Set(); // "role:menu"
let loadError = '';

export async function loadMenuVisibility(supabase) {
  loadError = '';
  if (!supabase) {
    try { hidden = new Set(JSON.parse(localStorage.getItem(DEMO_KEY)) || DEFAULT_HIDDEN); } catch { hidden = new Set(DEFAULT_HIDDEN); }
    return;
  }
  const { data, error } = await supabase.from('menu_visibility').select('role,menu_key,visible');
  // Before the migration is run every menu stays visible, as it was.
  loadError = error?.message || '';
  hidden = new Set((data || []).filter(row => !row.visible).map(row => `${row.role}:${row.menu_key}`));
}

export const isMenuVisible = (key, role) => !LIMITED_ROLES.includes(role) || !hidden.has(`${role}:${key}`);

async function saveMenu(supabase, role, key, visible) {
  if (supabase) {
    const { error } = await supabase.from('menu_visibility').upsert({ role, menu_key: key, visible, updated_at: new Date().toISOString() }, { onConflict: 'role,menu_key' });
    if (error) return error.message;
  }
  hidden[visible ? 'delete' : 'add'](`${role}:${key}`);
  if (!supabase) localStorage.setItem(DEMO_KEY, JSON.stringify([...hidden]));
  return '';
}

// The menu bar as that role sees it.
function previewHtml(role, icon) {
  const show = key => isMenuVisible(key, role);
  const groups = [
    ['ทะเบียนครุภัณฑ์', ['ครุภัณฑ์ทั้งหมด', ...MENUS.filter(menu => menu.group === 'ทะเบียนครุภัณฑ์' && show(menu.key)).map(menu => menu.label)]],
    ['งานบริการและตรวจนับ', MENUS.filter(menu => menu.group === 'งานบริการและตรวจนับ' && show(menu.key)).map(menu => menu.label)],
    ['รายงานและเอกสาร', show('reports') ? [''] : []],
    ['ตั้งค่าระบบ', show('settings') ? [''] : []],
  ].filter(([, items]) => items.length);
  const info = roleInfo(role);
  return `<div class="mnv-preview"><div class="mnv-preview-title">${icon('eye', 14)} ${info.label} จะเห็นเมนู</div><div class="mnv-bar"><span class="mnv-home">${icon('house', 15)}</span>${groups.map(([title, items]) => `<div class="mnv-bar-item"><strong>${title}</strong>${items.filter(Boolean).map(item => `<small>${item}</small>`).join('')}</div>`).join('')}</div></div>`;
}

export function renderMenuVisibility({ root, supabase, icon, renderIcons, toast }) {
  const roles = LIMITED_ROLES.map(roleInfo);
  const toggle = (menu, role) => { const on = isMenuVisible(menu.key, role.key); return `<label class="mnv-switch"><input type="checkbox" role="switch" data-menu="${menu.key}" data-role="${role.key}" ${on ? 'checked' : ''} ${loadError ? 'disabled' : ''} aria-label="${menu.label} สำหรับ${role.label}" /><i></i><span>${on ? 'เห็น' : 'ซ่อน'}</span></label>`; };
  const drawPreview = () => { root.querySelector('.mnv-previews').innerHTML = roles.map(role => previewHtml(role.key, icon)).join(''); renderIcons(); };
  root.innerHTML = `${loadError ? `<div class="settings-readonly user-migration-warning">${icon('triangle-alert', 16)} ยังกำหนดเมนูไม่ได้ ให้รันไฟล์ <code>${MIGRATION_FILE}</code> ใน Supabase SQL Editor ก่อน</div>` : ''}
    <section class="panel mnv"><div class="table-scroll"><table class="mnv-table"><thead><tr><th>เมนู</th>${roles.map(role => `<th><span class="mnv-role">${icon(role.icon, 16)} ${role.label}</span></th>`).join('')}</tr></thead><tbody>
      <tr class="mnv-fixed"><td><div class="mnv-menu"><span class="mnv-icon">${icon('house', 17)}</span><div><strong>แดชบอร์ดและทะเบียนครุภัณฑ์</strong><small>เมนูหลัก เปิดให้ทุกคนเสมอ</small></div></div></td>${roles.map(() => `<td><span class="mnv-always">${icon('lock', 13)} เห็นเสมอ</span></td>`).join('')}</tr>
      ${MENUS.map(menu => `<tr><td><div class="mnv-menu"><span class="mnv-icon">${icon(menu.icon, 17)}</span><div><strong>${menu.label}</strong><small>${menu.hint}</small></div></div></td>${roles.map(role => `<td>${toggle(menu, role)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div></section>
    <div class="mnv-previews"></div>
    <p class="settings-footnote">บันทึกทันทีเมื่อกดเปิดหรือปิด · ผู้ใช้จะเห็นผลเมื่อเข้าสู่ระบบหรือรีเฟรชหน้าเว็บ · ผู้ดูแลระบบสูงสุด เจ้าหน้าที่ไอที และเจ้าหน้าที่พัสดุ เห็นทุกเมนูเสมอ</p>`;
  drawPreview();
  sortTable(columnSort(), root.querySelector('.mnv-table'), { text: cell => cell.querySelector('.mnv-menu strong, .mnv-switch span')?.textContent || cell.textContent });
  root.querySelector('.mnv-table').addEventListener('change', async event => {
    const box = event.target, visible = box.checked;
    const menu = MENUS.find(item => item.key === box.dataset.menu);
    box.disabled = true;
    const error = await saveMenu(supabase, box.dataset.role, menu.key, visible);
    box.disabled = false;
    if (error) { box.checked = !visible; return toast(`บันทึกไม่สำเร็จ: ${error}`, true); }
    box.closest('.mnv-switch').querySelector('span').textContent = visible ? 'เห็น' : 'ซ่อน';
    drawPreview();
    toast(`${visible ? 'เปิด' : 'ซ่อน'}เมนู “${menu.label}” ${visible ? 'ให้' : 'จาก'}${roleInfo(box.dataset.role).label}แล้ว`);
  });
}
