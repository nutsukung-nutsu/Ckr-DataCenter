// ข้อมูลจัดสรรครุภัณฑ์ เก็บในฐานข้อมูล Supabase (migration 202612230004) การบันทึกทุกอย่างผ่านฟังก์ชันในฐานข้อมูล
// โหมดตัวอย่าง (ไม่ได้ต่อ Supabase) เก็บข้อมูลสมมติใน localStorage ของเบราว์เซอร์นี้
const KEY = 'bcn-ckr-allocation-preview-4';
const UNUSABLE = ['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม', 'รอแทงจำหน่าย', 'รอจำหน่าย', 'แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว', 'อยู่ระหว่างยืม-คืน'];
export const NO_TYPE = 'ไม่ระบุประเภท';
export const IN_USE = 'จัดสรรแล้ว';

export let requests = [];
// สมุดประวัติ เพิ่มได้อย่างเดียว act = grant (จัดสรรแล้ว) return (รับคืนแล้ว) offer (กำหนดให้จัดสรรได้) withdraw (ถอนออก)
export let ledger = [];
let offers = {}; // ครุภัณฑ์ที่หน่วยงานเจ้าของกำหนดให้จัดสรรได้: id -> { by, on }
let assets = [];
let loaded = false;
export const remote = { client: null, loadedAt: 0, missing: false };

const iso = date => { const d = new Date(date.getTime() - date.getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 10); };
export const today = () => iso(new Date());
export const addDays = days => { const d = new Date(); d.setDate(d.getDate() + days); return iso(d); };
export const thDate = value => new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
export const thTime = value => new Date(value).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
export const save = () => localStorage.setItem(KEY, JSON.stringify({ requests, offers, ledger }));

export const typeOf = asset => String(asset.asset_type || '').trim() || NO_TYPE;
const sum = (list, get) => list.reduce((total, item) => total + get(item), 0);

// ครุภัณฑ์ตามทะเบียน ทับด้วยผลการจัดสรรที่ทำในหน้านี้
export function stock() {
  // ของจริงแก้ลงทะเบียนแล้ว โหมดตัวอย่างไม่แก้ทะเบียน จึงเอาผลจากประวัติมาทับ (รายการหลังทับรายการก่อน)
  const moved = new Map(remote.client ? [] : ledger.filter(e => ['grant', 'return'].includes(e.act)).map(e => [e.id, e]));
  return assets.map(a => {
    const id = String(a.id); const to = moved.get(id);
    const row = { id, code: a.asset_code || '-', name: a.name || '-', category: a.category || '', type: typeOf(a), department: to?.to || a.department || '', location: to?.location || a.location || '', building: to?.building || a.building || '', floor: to?.floor || a.floor || '', person: to ? to.person : a.assignee || '', status: to ? to.status || IN_USE : a.status, age: a.age };
    // พร้อมจัดสรร = หน่วยงานกำหนดให้จัดสรรได้ และสภาพยังใช้งานได้
    const usable = !UNUSABLE.includes(row.status); const offer = offers[id] || null;
    return { ...row, usable, offer, ready: usable && Boolean(offer) };
  });
}

const write = (act, a, by, more = {}) => ledger.push({ act, id: a.id, code: a.code, name: a.name, type: a.type, from: a.department, by, at: new Date().toISOString(), ...more });
function hand(list, by, details) { list.forEach(a => { write('grant', a, by, { fromPerson: a.person, fromLocation: a.location, fromBuilding: a.building, fromFloor: a.floor, fromStatus: a.status, ...details }); delete offers[a.id]; }); }

// งานไอทีหรืองานพัสดุจัดสรรโดยไม่ต้องมีคำขอ person ว่าง = ใช้ร่วมกันในหน่วยงาน
export function grant(ids, by, { to, person, location, building, floor, date, note }) {
  const list = stock().filter(a => ids.has(a.id)); if (list.length !== ids.size || list.some(a => !a.usable)) return null;
  const no = numbered('จต', ledger.map(e => e.no)); hand(list, by, { no, to, person, location, building, floor, date, note }); save(); return no;
}
// เหตุการณ์ถัดไปของเครื่องหลังการจัดสรรครั้งนั้น: รับคืน จัดสรรต่อ หรือยังไม่มี (เครื่องยังอยู่กับผู้รับ)
export const after = e => ledger.slice(ledger.indexOf(e) + 1).find(x => x.id === e.id && ['grant', 'return'].includes(x.act)) || null;
export function takeBack(e, by, { to, location, building, floor, status, date, note }) {
  const a = stock().find(x => x.id === e.id); if (!a || after(e)) return false;
  write('return', a, by, { no: e.no, to, person: '', fromPerson: a.person, location, building, floor, status, date, note }); if (status === 'พร้อมใช้งาน') offers[a.id] = { by, on: today() }; save(); return true;
}
export const trail = id => ledger.filter(e => e.id === id).sort((a, b) => b.at.localeCompare(a.at));

// ids คือเครื่องทั้งหมดของหน่วยงานที่ติ๊กไว้
export function offer(dept, ids, who) {
  let added = 0; let removed = 0;
  stock().filter(a => a.department === dept).forEach(a => {
    if (ids.has(a.id) && !a.offer) { offers[a.id] = { by: who, on: today() }; write('offer', a, who); added += 1; }
    if (!ids.has(a.id) && a.offer) { delete offers[a.id]; write('withdraw', a, who); removed += 1; }
  });
  save(); return { added, removed };
}
export function withdraw(id, who) { const a = stock().find(x => x.id === id); if (!a?.offer) return; delete offers[id]; write('withdraw', a, who); save(); }

export const asked = r => sum(r.lines, l => l.qty);
export const approved = r => sum(r.lines, l => l.approved ?? 0);
export const picked = r => sum(r.lines, l => l.picks.length);
export const waiting = r => (r.closed || r.approvedOn === undefined ? 0 : approved(r) - picked(r));

export function status(r) {
  if (r.closed === 'rejected') return { key: 'rejected', label: 'ไม่อนุมัติ', step: r.stoppedAt ?? 1 };
  if (r.closed === 'cancelled') return { key: 'cancelled', label: 'ยกเลิกแล้ว', step: r.stoppedAt ?? 1 };
  if (!r.approvedOn) return { key: 'request', label: 'รอพิจารณา', step: 1 };
  if (picked(r) >= approved(r)) return { key: 'done', label: 'จัดสรรครบแล้ว', step: 3 };
  return { key: 'approved', label: picked(r) ? `ค้างจัดสรร ${waiting(r)} เครื่อง` : 'รอจัดสรร', step: 2 };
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
// จัดสรรตามคำขอ picks = เครื่องที่เลือกของแต่ละรายการ มีผลทันที ไม่มีการจองค้างไว้
export function fulfil(r, who, picks, { receiver, location, building, floor, date }) {
  const ids = new Set(picks.flat()); const list = stock().filter(a => ids.has(a.id)); if (list.length !== ids.size || list.some(a => !a.usable)) return false;
  hand(list, who, { no: r.no, to: r.dept, person: receiver, location, building, floor, date, note: r.reason });
  r.lines.forEach((l, i) => l.picks.push(...list.filter(a => picks[i].includes(a.id)).map(pickOf))); r.givenOn = date;
  log(r, 'hand', who, `จัดสรร ${ids.size} เครื่องให้ ${receiver} ที่ ${location}${waiting(r) ? ` ยังขาดอีก ${waiting(r)} เครื่อง` : ''}`); save(); return true;
}
// ปิดคำขอก่อนจัดสรรครบ kind = rejected (เจ้าหน้าที่ไม่อนุมัติ) หรือ cancelled
export function stop(r, who, kind, reason) {
  const step = status(r).step; r.note = reason;
  if (picked(r)) { // จัดสรรไปแล้วบางส่วน ปิดเฉพาะส่วนที่เหลือ
    const rest = waiting(r); r.lines.forEach(l => { l.approved = l.picks.length; });
    log(r, 'cancel', who, `${kind === 'rejected' ? 'ไม่อนุมัติ' : 'ยกเลิก'}ส่วนที่ค้าง ${rest} เครื่อง: ${reason}`);
  } else { r.closed = kind; r.stoppedAt = step; log(r, kind === 'rejected' ? 'reject' : 'cancel', who, `${kind === 'rejected' ? 'ไม่อนุมัติการจัดสรร' : 'ยกเลิกคำขอ'}: ${reason}`); }
  save();
}

const pickOf = a => ({ id: a.id, code: a.code, name: a.name, from: a.department });

// คำขอสมมติ สร้างจากหน่วยงานและประเภทที่มีจริงในทะเบียน
function seed(departments, types) {
  requests = []; offers = {}; ledger = [];
  // ข้อมูลสมมติ: ให้เครื่องที่ว่างอยู่ถูกกำหนดไว้สำหรับจัดสรร
  stock().filter(a => ['พร้อมใช้งาน', 'เครื่องสำรอง'].includes(a.status) && a.department).forEach(a => { offers[a.id] = { by: 'ผู้ดูแลหน่วยงาน (ตัวอย่าง)', on: addDays(-10) }; });
  const pool = stock(); const count = t => pool.filter(a => a.type === t && a.ready).length;
  const known = [...new Set([...types, ...pool.map(a => a.type)])].filter(t => t !== NO_TYPE).sort((a, b) => count(b) - count(a));
  if (!departments.length || !known.length) return;
  const dept = i => departments[i % departments.length]; const type = i => known[i % known.length]; const staff = 'เจ้าหน้าที่พัสดุ (ตัวอย่าง)';
  const make = (i, daysAgo, needIn, urgent, reason, lines) => {
    const r = create({ dept: dept(i), who: 'ผู้ยื่นคำขอ (ตัวอย่าง)', needBy: addDays(needIn), urgent, reason, lines }); r.createdOn = addDays(-daysAgo); return r;
  };
  const free = (t, n, to) => stock().filter(a => a.type === t && a.ready && a.department !== to).slice(0, n).map(a => a.id);
  const done = make(3, 20, -8, false, 'ทดแทนเครื่องเดิมที่ชำรุด', [{ type: type(0), qty: 1, spec: '' }]);
  decide(done, staff, [1], ''); const first = free(type(0), 1, dept(3));
  if (first.length) { fulfil(done, staff, [first], { receiver: 'ผู้รับมอบ (ตัวอย่าง)', location: 'ห้องสำนักงาน', date: addDays(-9) }); }
  const no = make(4, 15, 0, false, 'ขอเพิ่มสำรองไว้ในสำนักงาน', [{ type: type(1), qty: 2, spec: '' }]); decide(no, staff, [0], 'มีเครื่องเดิมใช้งานได้เพียงพอ');
  const ready = make(2, 8, 3, false, 'เจ้าหน้าที่บรรจุใหม่ 1 คน', [{ type: type(0), qty: 1, spec: 'ใช้งานเอกสารทั่วไป' }]);
  decide(ready, staff, [1], '');
  const short = make(1, 5, 10, false, 'เปิดห้องปฏิบัติการใหม่', [{ type: type(1), qty: count(type(1)) + 2, spec: '' }]); decide(short, staff, [count(type(1)) + 2], '');
  make(0, 1, 5, true, 'เครื่องเดิมเปิดไม่ติด กระทบงานประจำวัน', [{ type: type(0), qty: 2, spec: '' }, { type: type(2), qty: 1, spec: 'พิมพ์สองหน้าได้' }]);
  make(1, 0, 14, false, 'เพิ่มจุดบริการนักศึกษา', [{ type: type(2), qty: 1, spec: '' }]);
  const own = stock().find(a => a.ready && a.department !== dept(4));
  if (own) grant(new Set([own.id]), staff, { to: dept(4), person: '', location: 'ห้องสำนักงาน', date: addDays(-4), note: 'ให้ใช้ร่วมกันในหน่วยงาน' });
  ledger.forEach(e => { e.at = new Date(`${e.date}T10:30:00`).toISOString(); });
  requests.forEach(r => { r.events.forEach((e, i) => { const d = new Date(`${r.createdOn}T09:${10 + i * 7}:00`); d.setDate(d.getDate() + Math.min(i, 3)); e.at = (d > new Date() ? new Date() : d).toISOString(); }); if (r.approvedOn) r.approvedOn = iso(new Date(r.events[1].at)); });
  save();
}
export function open(list, departments, types) {
  assets = list; if (remote.client || remote.missing || loaded || !list.length) return;
  loaded = true;
  try { ({ requests, offers, ledger } = JSON.parse(localStorage.getItem(KEY)) || { requests: [], offers: {}, ledger: [] }); } catch { requests = []; offers = {}; ledger = []; }
  if (!requests.length) seed(departments, types);
}
export function reset(departments, types) { localStorage.removeItem(KEY); seed(departments, types); }

// ---------- ฐานข้อมูล ----------
const requestRow = r => ({ id: r.id, no: r.no, dept: r.dept, who: r.who, needBy: r.need_by, urgent: r.urgent, reason: r.reason, note: r.note, lines: r.lines, events: r.events, createdOn: r.created_on, approvedOn: r.approved_on || undefined, givenOn: r.given_on || undefined, closed: r.closed || undefined, stoppedAt: r.stopped_at ?? undefined });
const ledgerRow = e => ({ rid: e.id, act: e.act, no: e.no || '', id: String(e.asset_id), code: e.code, name: e.name, type: e.type || NO_TYPE, from: e.from_dept, fromPerson: e.from_person, fromLocation: e.from_location, fromStatus: e.from_status, fromBuilding: e.from_building || '', fromFloor: e.from_floor || '', building: e.building || '', floor: e.floor || '', to: e.to_dept, editedBy: e.edited_by || '', editedAt: e.edited_at || '', person: e.person, location: e.location, status: e.status, date: e.moved_on || iso(new Date(e.at)), note: e.note, by: e.by_name || '-', at: e.at });
const all = async (client, table, order) => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select('*').order(order).range(from, from + 999);
    if (error) throw error;
    rows.push(...data); if (data.length < 1000) return rows;
  }
};
export async function load(client) {
  try {
    const [r, l, o] = await Promise.all([all(client, 'allocation_requests', 'no'), all(client, 'allocation_ledger', 'id'), all(client, 'allocation_offers', 'asset_id')]);
    requests = r.map(requestRow); ledger = l.map(ledgerRow); offers = Object.fromEntries(o.map(x => [String(x.asset_id), { by: x.by_name, on: x.offered_on }]));
    Object.assign(remote, { client, missing: false, loadedAt: Date.now() });
  } catch (error) {
    if (!['42P01', 'PGRST205'].includes(error.code)) throw new Error(`โหลดข้อมูลจัดสรรไม่สำเร็จ: ${error.message}`);
    requests = []; ledger = []; offers = {};
    Object.assign(remote, { client: null, missing: true, loadedAt: Date.now() });
  }
}
const call = async (name, args) => {
  const { data, error } = await remote.client.rpc(name, args);
  await load(remote.client); // โหลดใหม่ทั้งตอนสำเร็จและตอนถูกปฏิเสธ เพราะสถานะอาจเปลี่ยนจากเครื่องอื่น
  if (error) throw new Error(error.message);
  return data;
};
// ฐานข้อมูลที่ยังไม่ได้รัน 202612230005 ไม่รู้จักช่องอาคารและชั้น
const placed = async (name, args) => {
  try { return await call(name, args); } catch (error) {
    throw /Could not find the function|schema cache/i.test(error.message) ? new Error('ยังบันทึกไม่ได้ ต้องรันไฟล์ SQL 202612230005_allocation_place.sql ใน Supabase ก่อน') : error;
  }
};
const place = d => ({ p_building: d.building, p_floor: d.floor });
const CHANGED = 'ข้อมูลเครื่องเปลี่ยนไป ปิดหน้าต่างแล้วลองใหม่';
export const actions = {
  async create(data) { return remote.client ? call('allocation_create', { p_dept: data.dept, p_need_by: data.needBy, p_urgent: data.urgent, p_reason: data.reason, p_lines: data.lines }) : create(data).no; },
  async decide(r, who, amounts, note) { if (remote.client) await call('allocation_decide', { p_id: r.id, p_qty: amounts, p_note: note }); else decide(r, who, amounts, note); },
  async fulfil(r, who, picks, details) {
    if (remote.client) await placed('allocation_fulfil', { ...place(details), p_id: r.id, p_picks: picks, p_receiver: details.receiver, p_location: details.location, p_on: details.date });
    else if (!fulfil(r, who, picks, details)) throw new Error(CHANGED);
  },
  async grant(ids, who, d) {
    if (remote.client) return placed('allocation_grant', { ...place(d), p_ids: [...ids], p_to: d.to, p_person: d.person, p_location: d.location, p_on: d.date, p_note: d.note });
    const no = grant(ids, who, d); if (!no) throw new Error(CHANGED); return no;
  },
  async takeBack(e, who, d) {
    if (remote.client) await placed('allocation_return', { ...place(d), p_grant: e.rid, p_to: d.to, p_location: d.location, p_status: d.status, p_on: d.date, p_note: d.note });
    else if (!takeBack(e, who, d)) throw new Error('เครื่องนี้รับคืนหรือจัดสรรต่อไปแล้ว ปิดหน้าต่างแล้วลองใหม่');
  },
  async editGrant(e, who, d) {
    if (!remote.client) { Object.assign(e, d, { editedBy: who, editedAt: new Date().toISOString() }); save(); return; }
    try { await call('allocation_edit', { p_id: e.rid, p_from: d.from, p_to: d.to, p_person: d.person, p_location: d.location, p_building: d.building, p_floor: d.floor, ...(d.note !== (e.note || '') && { p_note: d.note }) }); }
    catch (error) { throw /Could not find the function|schema cache/i.test(error.message) ? new Error('ยังบันทึกไม่ได้ ต้องรันไฟล์ SQL 202612230010_allocation_edit_note.sql ใน Supabase ก่อน') : error; }
  },
  async stop(r, who, kind, reason) { if (remote.client) await call('allocation_stop', { p_id: r.id, p_kind: kind, p_reason: reason }); else stop(r, who, kind, reason); },
  async offer(dept, ids, who) { return remote.client ? call('allocation_offer', { p_dept: dept, p_ids: [...ids] }) : offer(dept, ids, who); },
  async withdraw(id, who) { if (remote.client) await call('allocation_withdraw', { p_asset: id }); else withdraw(id, who); },
};
