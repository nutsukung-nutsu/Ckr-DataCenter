// นำเข้าผู้ใช้จากไฟล์ CSV: อีเมล, ชื่อ, นามสกุล, รหัสผ่าน, สิทธิ์, หน่วยงาน
// ช่องว่างในบัญชีเดิม = คงข้อมูลเดิมไว้
import { csvPreview } from './csv-preview.js';
import { parseCsv } from './materials.js';
import { ROLES, roleInfo, roleLabel } from './roles.js';

const HEADERS = ['อีเมล', 'ชื่อ', 'นามสกุล', 'รหัสผ่าน', 'สิทธิ์', 'หน่วยงาน'];
const ALIASES = [['อีเมล', 'email'], ['ชื่อ', 'firstname'], ['นามสกุล', 'lastname'], ['รหัสผ่าน', 'password'], ['สิทธิ์', 'บทบาท', 'role'], ['หน่วยงาน', 'หน่วยงานที่สังกัด', 'department']];
const norm = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function downloadUserTemplate() {
  const url = URL.createObjectURL(new Blob([`\ufeff${HEADERS.join(',')}\r\n`], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: 'CKR-users-template.csv' }).click();
  URL.revokeObjectURL(url);
}

// Excel ภาษาไทยมักบันทึก CSV เป็น Windows-874 จึงลอง UTF-8 ก่อนแล้วค่อยถอยไปใช้ 874
async function readText(file) {
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-874').decode(bytes); }
}

// Returns null when cancelled or the file is unusable, else the rows to save.
export async function reviewUserCsv(file, { users, invites, departments, departmentsReady, selfEmail, toast }) {
  if (file.size > 2 * 1024 * 1024) { toast('ไฟล์ CSV ต้องมีขนาดไม่เกิน 2 MB', true); return null; }
  const [header = [], ...rows] = parseCsv((await readText(file)).replace(/^\uFEFF/, ''));
  const columns = ALIASES.map(names => header.findIndex(cell => names.includes(norm(cell))));
  if (columns[0] < 0) { toast('ไม่พบคอลัมน์ “อีเมล” กรุณาใช้แบบฟอร์ม CSV ของหน้านี้', true); return null; }
  const seen = new Set(); const entries = [];
  const checks = rows.map(cells => {
    const [email, first, last, password, roleText, deptText] = columns.map(i => (i < 0 ? '' : String(cells[i] || '').trim()));
    const shown = cells.map((cell, i) => (i === columns[3] && cell ? '••••••' : cell)); // ไม่แสดงรหัสผ่านในหน้าตรวจ
    const skip = reason => ({ cells: shown, status: 'skip', reason });
    const mail = email.toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return skip(email ? 'อีเมลไม่ถูกต้อง' : 'ไม่ระบุอีเมล');
    if (seen.has(mail)) return skip('อีเมลซ้ำกับแถวก่อนหน้าในไฟล์');
    seen.add(mail);
    const user = users.find(u => norm(u.email) === mail); const invite = user ? null : invites.find(i => norm(i.email) === mail);
    const current = user || invite;
    let role = roleText ? ROLES.find(r => [r.key, r.label, r.short].some(x => norm(x) === norm(roleText)))?.key : null;
    if (roleText && !role) return skip(`ไม่รู้จักสิทธิ์ “${roleText}”`);
    const names = deptText.split(/[;|\n]/).map(norm).filter(Boolean);
    if (names.length && !departmentsReady) return skip('ฐานข้อมูลยังไม่รองรับการกำหนดหน่วยงาน');
    const found = names.map(name => departments.find(d => norm(d.value) === name));
    const unknown = names.filter((_, i) => !found[i]);
    if (unknown.length) return skip(`ไม่พบหน่วยงาน “${unknown.join(', ')}” ในตั้งค่าระบบ`);
    const deptIds = [...new Set(found.map(d => String(d.id)))];
    if (password && password.length < 6) return skip('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    const fullName = [first, last].filter(Boolean).join(' ');
    if (fullName.length > 120) return skip('ชื่อยาวเกิน 120 ตัวอักษร');
    const self = mail === norm(selfEmail); const notes = [];
    if (self && (role || password)) { notes.push('บัญชีของคุณ: ไม่เปลี่ยนสิทธิ์และรหัสผ่าน'); role = null; }
    const finalRole = role || roleInfo(current?.role)?.key || 'viewer';
    if (finalRole === 'dept_staff' && !deptIds.length && !current?.department_ids?.length) return skip('ผู้ลงข้อมูลหน่วยงานต้องระบุหน่วยงาน');
    const newPassword = self ? '' : password;
    if (user && !fullName && !role && !deptIds.length && !newPassword) return skip('บัญชีนี้มีอยู่แล้ว และไม่มีข้อมูลที่จะเปลี่ยน');
    if (user) notes.push('มีบัญชีอยู่แล้ว · ช่องที่เว้นว่างคงเดิม');
    else if (!newPassword) notes.push('ไม่มีรหัสผ่าน · จะอยู่ในรายการรอสร้างบัญชี');
    if (role) notes.push(`สิทธิ์: ${roleLabel(role)}`);
    entries.push({ email: mail, fullName, password: newPassword, role, finalRole, deptIds, user, invite });
    return { cells: shown, status: current ? 'update' : 'new', note: notes.join(' · ') };
  });
  const usedColumns = new Set(columns.filter(i => i >= 0));
  if (!await csvPreview({ title: 'นำเข้าผู้ใช้งานจากไฟล์ CSV', fileName: file.name, headers: header, rows: checks, usedColumns })) return null;
  return entries;
}
