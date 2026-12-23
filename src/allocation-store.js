// คำขอจัดสรรครุภัณฑ์ (รุ่นตัวอย่าง): เก็บในเบราว์เซอร์นี้เท่านั้น ไม่เขียนฐานข้อมูลและไม่แก้ทะเบียน
const KEY = 'bcn-ckr-allocation-preview-3';
const READY = ['พร้อมใช้งาน', 'เครื่องสำรอง'];
const UNUSABLE = ['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม', 'รอแทงจำหน่าย', 'รอจำหน่าย', 'แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว', 'อยู่ระหว่างยืม-คืน'];
export const NO_TYPE = 'ไม่ระบุประเภท';
export const IN_USE = 'กำลังใช้งาน';

export let requests = [];
// สมุดประวัติ เพิ่มได้อย่างเดียว act = grant (จัดสรรแล้ว) offer (กำหนดให้จัดสรรได้) withdraw (ถอนออก)
export let ledger = [];
let offers = {}; // ครุภัณฑ์ที่หน่วยงานเจ้าของกำหนดให้จัดสรรได้: id -> { by, on }
let assets = [];
let loaded = false;

const iso = date => { const d = new Date(date.getTime() - date.getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 10); };
export const today = () => iso(new Date());
export const addDays = days => { const d = new Date(); d.setDate(d.getDate() + days); return iso(d); };
export const thDate = value => new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
export const thTime = value => new Date(value).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
export const save = () => localStorage.setItem(KEY, JSON.stringify({ requests, offers, ledger }));

export const typeOf = asset => String(asset.asset_type || '').trim() || NO_TYPE;
const sum = (list, get) => list.reduce((total, item) => total + get(item), 0);

// ครุภัณฑ์ตามทะเบียน ทับด้วยผลการส่งมอบที่ทำในหน้านี้
export function stock() {
  const moved = new Map(ledger.filter(e => e.act === 'grant').map(e => [e.id, e])); const held = new Map(); // รายการหลังทับรายการก่อน
  requests.forEach(r => r.closed || r.lines.forEach(l => l.picks.forEach(p => p.handed || held.set(p.id, r))));
  return assets.map(a => {
    const id = String(a.id); const to = moved.get(id);
    const row = { id, code: a.asset_code || '-', name: a.name || '-', type: typeOf(a), department: to?.to || a.department || '', location: to?.location || a.location || '', person: to ? to.person : a.assignee || '', status: to ? IN_USE : a.status, age: a.age, heldBy: held.get(id) || null };
    const usable = !UNUSABLE.includes(row.status); const offer = offers[id] || null;
    return { ...row, usable, offer, ready: Boolean(offer) && usable && !row.heldBy };
  });
}

const write = (act, a, by, more = {}) => ledger.push({ act, id: a.id, code: a.code, name: a.name, type: a.type, from: a.department, by, at: new Date().toISOString(), ...more });
function hand(list, by, details) { list.forEach(a => { write('grant', a, by, { fromPerson: a.person, fromStatus: a.status, ...details }); delete offers[a.id]; }); }

// หน่วยงานเจ้าของจัดสรรเองโดยไม่ต้องมีคำขอ person ว่าง = ใช้ร่วมกันในหน่วยงาน
export function grant(ids, by, { to, person, location, date, note }) {
  const list = stock().filter(a => ids.has(a.id)); if (list.length !== ids.size || list.some(a => !a.ready)) return null;
  const no = numbered('จต', ledger.map(e => e.no)); hand(list, by, { no, to, person, location, date, note }); save(); return no;
}
export const trail = id => ledger.filter(e => e.id === id).sort((a, b) => b.at.localeCompare(a.at));

// ids คือเครื่องทั้งหมดของหน่วยงานที่ติ๊กไว้ เครื่องที่จองให้คำขอแล้วเอาออกไม่ได้
export function offer(dept, ids, who) {
  let added = 0; let removed = 0;
  stock().filter(a => a.department === dept).forEach(a => {
    if (ids.has(a.id) && !a.offer) { offers[a.id] = { by: who, on: today() }; write('offer', a, who); added += 1; }
    if (!ids.has(a.id) && a.offer && !a.heldBy) { delete offers[a.id]; write('withdraw', a, who); removed += 1; }
  });
  save(); return { added, removed };
}
export function withdraw(id, who) { const a = stock().find(x => x.id === id); if (!a?.offer || a.heldBy) return; delete offers[id]; write('withdraw', a, who); save(); }

export const asked = r => sum(r.lines, l => l.qty);
export const approved = r => sum(r.lines, l => l.approved ?? 0);
export const picked = r => sum(r.lines, l => l.picks.length);
export const handed = r => sum(r.lines, l => l.picks.filter(p => p.handed).length);
export const waiting = r => (r.closed || r.approvedOn === undefined ? 0 : approved(r) - picked(r));

export function status(r) {
  if (r.closed === 'rejected') return { key: 'rejected', label: 'ไม่อนุมัติ', step: r.stoppedAt ?? 1 };
  if (r.closed === 'cancelled') return { key: 'cancelled', label: 'ยกเลิกแล้ว', step: r.stoppedAt ?? 1 };
  if (!r.approvedOn) return { key: 'request', label: 'รอพิจารณา', step: 1 };
  if (handed(r) >= approved(r)) return { key: 'done', label: 'ส่งมอบครบแล้ว', step: 4 };
  if (picked(r) > handed(r)) return { key: 'ready', label: 'รอส่งมอบ', step: 3 };
  return { key: 'approved', label: handed(r) ? `ค้างจัดสรร ${waiting(r)} เครื่อง` : 'รอจัดสรร', step: 2 };
}

const log = (r, kind, who, text, at = new Date().toISOString()) => r.events.push({ kind, who, text, at });
export const fiscal = value => { const [y, m] = String(value).split('-').map(Number); return y + 543 + (m >= 10 ? 1 : 0); };
function numbered(prefix, used) { const head = `${prefix}-${fiscal(today())}-`; return head + String(Math.max(0, ...used.filter(no => no?.startsWith(head)).map(no => +no.slice(head.length))) + 1).padStart(4, '0'); }
const nextNo = () => numbered('จส', requests.map(r => r.no));

export function create({ dept, who, needBy, urgent, reason, lines }) {
  const r = { no: nextNo(), dept, who, needBy, urgent, reason, createdOn: today(), events: [], lines: lines.map(l => ({ ...l, approved: null, picks: [] })) };
  log(r, 'request', who, `ส่งคำขอ ${asked(r)} เครื่อง`); requests.push(r); save(); return r;
}
export function decide(r, who, amounts, note) {
  r.lines.forEach((l, i) => { l.approved = amounts[i]; }); r.note = note;
  if (!approved(r)) { r.closed = 'rejected'; log(r, 'reject', who, `ไม่อนุมัติ: ${note}`); } else {
    r.approvedOn = today(); log(r, 'approve', who, `อนุมัติ ${approved(r)} จาก ${asked(r)} เครื่อง${note ? `: ${note}` : ''}`);
  }
  save();
}
export function allocate(r, who, picks) {
  r.lines.forEach((l, i) => { l.picks = [...l.picks.filter(p => p.handed), ...picks[i]]; });
  const now = picked(r) - handed(r);
  log(r, 'pick', who, now ? `จัดสรร ${now} เครื่อง${waiting(r) ? ` ยังขาดอีก ${waiting(r)} เครื่อง` : ''}` : 'ยกเลิกเครื่องที่เลือกไว้'); save();
}
export function handOver(r, who, { receiver, location, date }) {
  const ids = new Set(r.lines.flatMap(l => l.picks.filter(p => !p.handed).map(p => p.id))); const count = ids.size;
  hand(stock().filter(a => ids.has(a.id)), who, { no: r.no, to: r.dept, person: receiver, location, date, note: r.reason });
  r.lines.forEach(l => l.picks.forEach(p => { p.handed = p.handed || date; })); r.handover = { receiver, location, date };
  log(r, 'hand', who, `ส่งมอบ ${count} เครื่องให้ ${receiver} ที่ ${location}`); save();
}
// ปิดคำขอก่อนส่งมอบครบ kind = rejected (เจ้าหน้าที่ไม่อนุมัติ) หรือ cancelled เครื่องที่จองไว้กลับไปพร้อมจัดสรร
export function stop(r, who, kind, reason) {
  const step = status(r).step; const freed = picked(r) - handed(r); const back = freed ? ` คืนเครื่องที่จองไว้ ${freed} เครื่อง` : '';
  r.lines.forEach(l => { l.picks = l.picks.filter(p => p.handed); });
  if (handed(r)) { // ส่งมอบไปแล้วบางส่วน ปิดเฉพาะส่วนที่เหลือ
    const rest = approved(r) - handed(r); r.lines.forEach(l => { l.approved = l.picks.length; }); r.note = reason;
    log(r, 'cancel', who, `${kind === 'rejected' ? 'ไม่อนุมัติ' : 'ยกเลิก'}ส่วนที่ค้าง ${rest} เครื่อง: ${reason}${back}`);
  } else { r.closed = kind; r.stoppedAt = step; r.note = reason; log(r, kind === 'rejected' ? 'reject' : 'cancel', who, `${kind === 'rejected' ? 'ไม่อนุมัติการจัดสรร' : 'ยกเลิกคำขอ'}: ${reason}${back}`); }
  save(); return freed;
}

const pickOf = a => ({ id: a.id, code: a.code, name: a.name, from: a.department });
export const toPick = pickOf;

// คำขอสมมติ สร้างจากหน่วยงานและประเภทที่มีจริงในทะเบียน
function seed(departments, types) {
  requests = []; offers = {}; ledger = [];
  assets.filter(a => READY.includes(a.status) && a.department).forEach(a => { offers[String(a.id)] = { by: 'ผู้ดูแลหน่วยงาน (ตัวอย่าง)', on: addDays(-10) }; });
  const pool = stock(); const count = t => pool.filter(a => a.type === t && a.ready).length;
  const known = [...new Set([...types, ...pool.map(a => a.type)])].filter(t => t !== NO_TYPE).sort((a, b) => count(b) - count(a));
  if (!departments.length || !known.length) return;
  const dept = i => departments[i % departments.length]; const type = i => known[i % known.length]; const staff = 'เจ้าหน้าที่พัสดุ (ตัวอย่าง)';
  const make = (i, daysAgo, needIn, urgent, reason, lines) => {
    const r = create({ dept: dept(i), who: 'ผู้ยื่นคำขอ (ตัวอย่าง)', needBy: addDays(needIn), urgent, reason, lines }); r.createdOn = addDays(-daysAgo); return r;
  };
  const free = (t, n, to) => stock().filter(a => a.type === t && a.ready && a.department !== to).slice(0, n).map(pickOf);
  const done = make(3, 20, -8, false, 'ทดแทนเครื่องเดิมที่ชำรุด', [{ type: type(0), qty: 1, spec: '' }]);
  decide(done, staff, [1], ''); const first = free(type(0), 1, dept(3));
  if (first.length) { allocate(done, staff, [first]); handOver(done, staff, { receiver: 'ผู้รับมอบ (ตัวอย่าง)', location: 'ห้องสำนักงาน', date: addDays(-9) }); }
  const no = make(4, 15, 0, false, 'ขอเพิ่มสำรองไว้ในสำนักงาน', [{ type: type(1), qty: 2, spec: '' }]); decide(no, staff, [0], 'มีเครื่องเดิมใช้งานได้เพียงพอ');
  const ready = make(2, 8, 3, false, 'เจ้าหน้าที่บรรจุใหม่ 1 คน', [{ type: type(0), qty: 1, spec: 'ใช้งานเอกสารทั่วไป' }]);
  decide(ready, staff, [1], ''); const second = free(type(0), 1, dept(2)); if (second.length) allocate(ready, staff, [second]);
  const short = make(1, 5, 10, false, 'เปิดห้องปฏิบัติการใหม่', [{ type: type(1), qty: count(type(1)) + 2, spec: '' }]); decide(short, staff, [count(type(1)) + 2], '');
  make(0, 1, 5, true, 'เครื่องเดิมเปิดไม่ติด กระทบงานประจำวัน', [{ type: type(0), qty: 2, spec: '' }, { type: type(2), qty: 1, spec: 'พิมพ์สองหน้าได้' }]);
  make(1, 0, 14, false, 'เพิ่มจุดบริการนักศึกษา', [{ type: type(2), qty: 1, spec: '' }]);
  const own = stock().find(a => a.ready && a.department !== dept(4));
  if (own) grant(new Set([own.id]), 'ผู้ดูแลหน่วยงาน (ตัวอย่าง)', { to: dept(4), person: '', location: 'ห้องสำนักงาน', date: addDays(-4), note: 'ให้ใช้ร่วมกันในหน่วยงาน' });
  ledger.forEach(e => { e.at = new Date(`${e.date}T10:30:00`).toISOString(); });
  requests.forEach(r => { r.events.forEach((e, i) => { const d = new Date(`${r.createdOn}T09:${10 + i * 7}:00`); d.setDate(d.getDate() + Math.min(i, 3)); e.at = (d > new Date() ? new Date() : d).toISOString(); }); if (r.approvedOn) r.approvedOn = iso(new Date(r.events[1].at)); });
  save();
}
export function open(list, departments, types) {
  assets = list; if (loaded || !list.length) return;
  loaded = true;
  try { ({ requests, offers, ledger } = JSON.parse(localStorage.getItem(KEY)) || { requests: [], offers: {}, ledger: [] }); } catch { requests = []; offers = {}; ledger = []; }
  if (!requests.length) seed(departments, types);
}
export function reset(departments, types) { localStorage.removeItem(KEY); seed(departments, types); }
