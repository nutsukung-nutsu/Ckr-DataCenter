// ข้อมูลของหน้ารายงาน: ค่าเสื่อม งานซ่อม แทงจำหน่าย (คำนวณอย่างเดียว ไม่แก้ข้อมูล)
import { today, addDays, span } from './borrow-store.js';

export const LOG_START = '2026-12-17'; // วันที่ระบบเริ่มเก็บประวัติครุภัณฑ์
export const dayOf = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(value));
export const fyOf = day => { const [y, m] = day.split('-').map(Number); return y + 543 + (m >= 10 ? 1 : 0); }; // ปีงบประมาณ พ.ศ.
export const fyStart = fy => `${fy - 544}-10-01`;
export const fyEnd = fy => `${fy - 543}-09-30`;

// ---------- ค่าเสื่อมราคา ----------
// วิธีเส้นตรง คงมูลค่าไว้ 1 บาท ได้รับวันที่ 1–15 คิดเต็มเดือนนั้น ได้รับหลังวันที่ 15 เริ่มเดือนถัดไป
// อายุขั้นต่ำต่อหมวดตามตารางของกรมบัญชีกลาง (ว 238 ลงวันที่ 9 ก.ย. 2557)
export const LIFE_YEARS = { 'สำนักงาน': 3, 'คอมพิวเตอร์': 3, 'ยานพาหนะและขนส่ง': 5, 'การศึกษา': 2, 'การแพทย์และวิทยาศาสตร์': 5, 'ไฟฟ้าและวิทยุ': 5, 'งานบ้านงานครัว': 2, 'กีฬาและนันทนาการ': 2, 'โฆษณาและเผยแพร่': 5, 'การเกษตร': 2, 'โรงงาน': 2, 'อาคารและสิ่งปลูกสร้าง': 15 };
export const lifeOf = category => LIFE_YEARS[category] || 2;
const monthIndex = day => { const [y, m] = day.split('-').map(Number); return y * 12 + m - 1; };
const money = n => Math.round(n * 100) / 100;
// เกณฑ์ขั้นต่ำต่อหน่วยตามปีงบประมาณที่ได้มา (ว 43 ลงวันที่ 29 ม.ค. 2562) ก่อนปี 2540 ไม่คิดค่าเสื่อม
export const minCost = fy => (fy >= 2563 ? 10000 : fy >= 2546 ? 5000 : fy >= 2540 ? 30000 : Infinity);

// วันที่เริ่มนับ: ใช้วันที่ได้รับก่อน ถ้าไม่มีแต่รู้ปีงบประมาณ ประมาณจากวันแรกของปีงบประมาณนั้น (1 ต.ค.)
export const validFy = fy => { const n = Number(fy); return Number.isInteger(n) && n >= 2500 && n <= 2600 ? n : 0; };
export function depreciation(asset, category, asOf) {
  const cost = Number(asset.price) || 0; const exact = String(asset.received_date || asset.purchase_date || '').slice(0, 10); const fy = validFy(asset.fiscal_year);
  const got = exact || (fy ? fyStart(fy) : ''); const byYear = !exact && fy ? fy : 0;
  const life = Number(asset.useful_life_years) || lifeOf(category); const base = { a: asset, category, cost, got, byYear, life, year: 0, total: 0, net: cost };
  if (!cost || !got) return { ...base, state: 'missing', lack: [!cost && 'ราคาทุน', !got && 'วันที่ได้รับหรือปีงบประมาณ'].filter(Boolean).join(' และ ') };
  if (got > asOf) return { ...base, state: 'future' };
  if (cost < minCost(fyOf(got))) return { ...base, state: 'small' };
  const start = monthIndex(got) + (Number(got.slice(8)) > 15 ? 1 : 0); const months = life * 12;
  const until = day => { const n = Math.min(months, Math.max(0, monthIndex(day) - start + 1)); return n === months ? money(cost - 1) : money((cost - 1) / months * n); };
  const total = until(asOf); const year = money(total - until(fyEnd(fyOf(asOf) - 1)));
  return { ...base, start, months, total, year, net: money(cost - total), until, state: total >= money(cost - 1) ? 'full' : 'active' };
}
// ตารางค่าเสื่อมรายปีงบประมาณของครุภัณฑ์หนึ่งรายการ
export function schedule(row) {
  const rows = []; const first = fyOf(row.got);
  for (let fy = first; fy < first + row.life + 2; fy++) {
    const total = row.until(fyEnd(fy)); const year = money(total - row.until(fyEnd(fy - 1)));
    if (year) rows.push({ fy, year, total, net: money(row.cost - total) });
    if (total >= money(row.cost - 1)) break;
  }
  return rows;
}

// ---------- งานซ่อมและแทงจำหน่าย: อ่านจากการเปลี่ยนสถานะในประวัติครุภัณฑ์ ----------
const REPAIR = ['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม'];
const PENDING = ['รอแทงจำหน่าย', 'รอจำหน่าย'];
export const DISPOSED = ['แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว'];

// คืน Map ของ asset_id -> [{ at, by, from, to, note }] เรียงเก่าไปใหม่
function statusChanges(events) {
  const map = new Map();
  events.forEach(e => {
    const s = e.status ?? e.moved; const pair = s && typeof s === 'object' ? { from: s.old, to: s.new } : { from: null, to: s };
    if (e.action === 'delete') { pair.from = pair.to; pair.to = null; }
    const note = typeof e.notes === 'object' ? e.notes?.new : e.notes; const key = String(e.asset_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({ at: e.changed_at, by: e.changed_by_name || '', from: pair.from, to: pair.to, gone: e.action === 'delete', note: e.note || note || '', code: e.asset_code, name: e.asset_name });
  });
  map.forEach(list => list.sort((x, y) => new Date(x.at) - new Date(y.at)));
  return map;
}
const assetFor = (byId, id, last) => byId.get(id) || { id: null, asset_code: last.code, name: last.name, department: '', category: '' };

export function repairRows(events, assets) {
  const byId = new Map(assets.map(a => [String(a.id), a])); const changes = statusChanges(events); const rows = [];
  new Set([...changes.keys(), ...assets.filter(a => REPAIR.includes(a.status)).map(a => String(a.id))]).forEach(id => {
    const list = changes.get(id) || []; const a = assetFor(byId, id, list.at(-1)); let open = null;
    const begin = (at, by, note) => { open = { a, from: at, by, note, to: null, result: '' }; rows.push(open); };
    list.forEach(c => {
      if (REPAIR.includes(c.to)) { if (!open) begin(REPAIR.includes(c.from) ? null : c.at, c.by, c.note); else open.note ||= c.note; return; }
      if (!open && REPAIR.includes(c.from)) begin(null, '', '');
      if (open) { Object.assign(open, { to: c.at, closedBy: c.by, result: c.gone ? 'ลบออกจากทะเบียน' : c.to }); open = null; }
    });
    if (!open && REPAIR.includes(a.status)) begin(null, '', '');
  });
  return rows.map(r => ({ ...r, days: r.from ? span(dayOf(r.from), r.to ? dayOf(r.to) : today()) : null, start: r.from ? dayOf(r.from) : LOG_START, end: r.to ? dayOf(r.to) : today() }));
}

export function disposalRows(events, assets) {
  const byId = new Map(assets.map(a => [String(a.id), a])); const changes = statusChanges(events); const rows = [];
  new Set([...changes.keys(), ...assets.filter(a => [...PENDING, ...DISPOSED].includes(a.status)).map(a => String(a.id))]).forEach(id => {
    const list = changes.get(id) || []; const a = assetFor(byId, id, list.at(-1));
    const status = byId.has(id) ? a.status : list.findLast(c => c.from)?.from;
    const state = DISPOSED.includes(status) ? 'done' : PENDING.includes(status) ? 'wait' : ''; if (!state) return;
    const asked = list.findLast(c => PENDING.includes(c.to) && !PENDING.includes(c.from)); const done = state === 'done' && list.findLast(c => DISPOSED.includes(c.to) && !DISPOSED.includes(c.from));
    const at = done?.at || (state === 'wait' && asked?.at) || null;
    rows.push({ a, state, asked: asked?.at || null, done: done?.at || null, by: (done || asked)?.by || '', note: done?.note || asked?.note || '', start: at ? dayOf(at) : LOG_START });
  });
  return rows;
}

// ---------- ข้อมูลตัวอย่าง (ชื่อและเลขบอกชัดว่าเป็นตัวอย่าง) ----------
const SAMPLE = [
  ['เครื่องคอมพิวเตอร์สำนักงาน', 'คอมพิวเตอร์', 'เครื่องคอมพิวเตอร์', 24000, 26], ['โน้ตบุ๊กสำหรับงานประมวลผล', 'คอมพิวเตอร์', 'โน้ตบุ๊ก', 32000, 14],
  ['เครื่องพิมพ์เลเซอร์ขาวดำ', 'คอมพิวเตอร์', 'เครื่องพิมพ์', 12500, 41], ['เครื่องพิมพ์มัลติฟังก์ชัน', 'คอมพิวเตอร์', 'เครื่องพิมพ์', 18000, 20],
  ['เครื่องสำรองไฟ 1000VA', 'คอมพิวเตอร์', 'เครื่องสำรองไฟ (UPS)', 5800, 18], ['จอภาพ LED 24 นิ้ว', 'คอมพิวเตอร์', 'จอภาพ', 4300, 9],
  ['เครื่องฉายภาพโปรเจคเตอร์', 'โฆษณาและเผยแพร่', 'โปรเจคเตอร์', 35000, 44], ['กล้องถ่ายภาพดิจิทัล', 'โฆษณาและเผยแพร่', 'กล้อง', 42000, 30],
  ['เครื่องขยายเสียงห้องประชุม', 'ไฟฟ้าและวิทยุ', 'เครื่องเสียง', 28500, 66], ['ไมโครโฟนไร้สาย', 'ไฟฟ้าและวิทยุ', 'เครื่องเสียง', 11500, 11],
  ['เครื่องปรับอากาศ 24000 BTU', 'สำนักงาน', 'เครื่องปรับอากาศ', 38900, 50], ['ตู้เหล็กเก็บเอกสาร', 'สำนักงาน', 'ตู้', 10500, 23],
];
const DEPTS = ['งานเทคโนโลยีสารสนเทศ', 'งานการศึกษา', 'งานการเงินและบัญชี', 'งานสารบรรณ', 'งานห้องสมุด'];
const PEOPLE = ['ผู้ใช้ตัวอย่าง 1', 'ผู้ใช้ตัวอย่าง 2', 'ผู้ใช้ตัวอย่าง 3', 'ผู้ใช้ตัวอย่าง 4'];
const FAULTS = ['เปิดไม่ติด', 'กระดาษติดบ่อย', 'ภาพไม่ขึ้นจอ', 'แบตเตอรี่เสื่อม', 'เสียงขาด ๆ หาย ๆ'];
export const sampleAssets = () => SAMPLE.map(([name, category, asset_type, price, months], i) => ({ id: `sample-${i + 1}`, sample: true, asset_code: `ตัวอย่าง-${String(i + 1).padStart(3, '0')}`, name, category, asset_type, price, department: DEPTS[i % DEPTS.length], location: `ห้องตัวอย่าง ${i % 4 + 1}`, status: 'กำลังใช้งาน', received_date: addDays(today(), -months * 30.4 | 0) }));
const stamp = (daysAgo, hour) => `${addDays(today(), -daysAgo)}T${String(9 + hour % 7).padStart(2, '0')}:${String(hour * 13 % 60).padStart(2, '0')}:00+07:00`;

export const samples = {
  inspections: () => sampleAssets().flatMap((a, i) => [4, 33, 61, 95, 130, 190, 260].filter((_, k) => (i + k) % 3).map((ago, k) => {
    const bad = (i * 3 + k) % 9 === 0; const warn = (i + k * 2) % 7 === 0;
    return { a, at: stamp(ago + i % 5, i + k), by: PEOPLE[(i + k) % 2], result: bad ? 'ชำรุด' : warn ? 'ซ่อมบำรุง' : 'กำลังใช้งาน', note: bad ? FAULTS[i % 5] : '', checks: { exterior: !bad, working: !bad, location: true, label: !warn } };
  })),
  borrow: () => sampleAssets().flatMap((a, i) => [2, 24, 58, 97, 150].filter((_, k) => (i + k) % 2).map((ago, k) => {
    const start = addDays(today(), -ago - i % 6); const due = addDays(start, 5 + i % 4 * 3); const late = i % 5 === 0; const out = k === 0 && ago < 30 && i % 4 !== 1;
    const returned = out ? null : [addDays(due, late ? 2 : -1), today()].sort()[0]; const st = out ? (due < today() ? 'late' : 'out') : 'back';
    return { a, no: `ตัวอย่าง-${String(i * 5 + k + 1).padStart(3, '0')}`, borrower: PEOPLE[(i + k) % 4], dept: DEPTS[(i + k + 1) % 5], purpose: ['ประชุมคณะกรรมการ', 'จัดการเรียนการสอน', 'ออกหน่วยบริการ'][(i + k) % 3], start, due, returned, cond: returned ? (i === 7 && k === 1 ? 'ชำรุด' : 'ปกติ') : '', st };
  })),
  repair: () => sampleAssets().flatMap((a, i) => [6, 52, 118, 205].filter((_, k) => (i * 2 + k) % 5 < 2).map((ago, k) => {
    const open = ago < 30; const from = stamp(ago + i, i + k); const to = open ? null : stamp(ago + i - 4 - (i * 3 + k) % 16, i + k + 2);
    return { a, from, to, by: PEOPLE[i % 2], closedBy: open ? '' : PEOPLE[(i + 1) % 2], note: FAULTS[(i + k) % 5], result: open ? '' : (i + k) % 6 === 5 ? 'รอแทงจำหน่าย' : 'พร้อมใช้งาน', days: span(dayOf(from), to ? dayOf(to) : today()), start: dayOf(from), end: to ? dayOf(to) : today() };
  })),
  disposal: () => sampleAssets().filter((_, i) => i % 5 !== 1).map((a, i) => {
    const wait = i % 3 === 0; const ago = 12 + i * 34; const asked = stamp(ago, i); const done = wait ? null : stamp(Math.max(1, ago - 9), i + 1);
    return { a: { ...a, received_date: addDays(today(), -2100 - i * 160) }, state: wait ? 'wait' : 'done', asked, done, by: PEOPLE[i % 2], note: ['ซ่อมไม่คุ้มค่า', 'อะไหล่เลิกผลิต', 'เสื่อมสภาพตามอายุ'][i % 3], start: dayOf(done || asked) };
  }),
};
