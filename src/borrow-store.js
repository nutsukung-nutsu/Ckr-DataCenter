// ข้อมูลระบบยืม-คืน: กติกาวันที่ จำนวนว่าง และสถานะใบยืม
// เก็บในฐานข้อมูล Supabase (migration 202612220003) ถ้าเป็นโหมดตัวอย่างหรือยังไม่ได้รัน SQL จะเก็บใน localStorage ของเบราว์เซอร์นี้
const DAY = 864e5;
export const toDay = s => Math.round(Date.parse(`${s}T00:00:00Z`) / DAY);
export const fromDay = n => new Date(n * DAY).toISOString().slice(0, 10);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
export const addDays = (s, n) => fromDay(toDay(s) + n);
export const span = (a, b) => toDay(b) - toDay(a) + 1; // นับทั้งวันยืมและวันคืน
export const CONDITIONS = ['ปกติ', 'ชำรุด', 'สูญหาย'];

const KEY = 'bcn-ckr-borrow-preview';
const blank = () => ({ items: [], hidden: [], loans: [], seq: 0 });
export const db = (() => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return blank(); } })();
// ใบที่กดส่งมอบไว้ก่อนถึงวันยืม ยังนับเป็นการจอง จนกว่าจะถึงวันยืม (ของจึงยังไม่ขึ้นว่าอยู่ระหว่างยืม-คืน)
export const early = loan => loan.state === 'out' && loan.start > today() && !loan.lines.some(x => x.returns.length);
const settle = loan => (early(loan) ? { ...loan, state: 'booked' } : loan);
db.loans = db.loans.map(settle);
export const remote = { client: null, loadedAt: 0, missing: false, changed: null };
export const save = () => { if (!remote.client) localStorage.setItem(KEY, JSON.stringify(db)); };
export const reset = () => { Object.assign(db, blank()); save(); };
// ชื่อ เลข และหน่วยงานของครุภัณฑ์ยึดตามทะเบียนเสมอ
export function syncAssets(assets) {
  const byId = new Map(assets.map(a => [String(a.id), a]));
  db.items.forEach(i => { const a = i.kind === 'asset' && byId.get(i.asset); if (a) Object.assign(i, { name: a.name, code: a.asset_code || '', department: a.department || '' }); });
}

export const left = line => line.qty - line.returns.reduce((n, r) => n + r.qty, 0);
export const isActive = loan => ['request', 'booked', 'out'].includes(loan.state);
export const itemOf = id => db.items.find(i => i.id === id) || db.hidden.find(i => i.id === id); // hidden = เลิกให้ยืมแล้ว แต่ยังอยู่ในประวัติ
export const loanOf = id => db.loans.find(l => l.id === id);
export const usable = item => Math.max(0, item.qty - item.broken);
// ของที่ยังไม่คืนถือว่ายังไม่ว่างจนถึงวันนี้ แม้เลยกำหนดแล้ว
// ระหว่างรอผู้ดูแลอนุมัติขยาย ให้ถือวันที่ผู้ยืมขอเป็นวันคืนไปก่อน
export const asking = loan => loan.state === 'out' && Boolean(loan.extend_due) && loan.extend_due > loan.due;
export const dueOf = loan => asking(loan) ? loan.extend_due : loan.due;
export const endOf = loan => loan.state === 'out' && dueOf(loan) < today() ? today() : dueOf(loan);

export function status(loan) {
  if (loan.state === 'cancelled') return { key: 'cancelled', label: loan.rejected ? 'ไม่อนุมัติ' : 'ยกเลิก' };
  if (loan.state === 'request') return { key: 'request', label: 'รออนุมัติ' };
  if (loan.state === 'returned') return { key: 'returned', label: 'คืนครบแล้ว' };
  if (loan.state === 'booked') return { key: 'booked', label: 'จองไว้' };
  const days = toDay(dueOf(loan)) - toDay(today());
  if (days < 0) return { key: 'overdue', label: `เกินกำหนด ${-days} วัน` };
  if (asking(loan)) return { key: 'asked', label: 'ขอขยายวันคืน' };
  if (days === 0) return { key: 'soon', label: 'ครบกำหนดวันนี้' };
  if (days <= 3) return { key: 'soon', label: `เหลือ ${days} วัน` };
  return { key: 'out', label: 'อยู่ระหว่างยืม-คืน' };
}

// จำนวนว่างต่ำสุดในช่วงวันที่เลือก
export function available(item, from, to, exceptLoan = null) {
  const busy = db.loans.filter(l => isActive(l) && l.id !== exceptLoan && l.start <= to && endOf(l) >= from)
    .map(l => ({ from: l.start, to: endOf(l), n: l.lines.filter(x => x.item === item.id).reduce((n, x) => n + left(x), 0) })).filter(b => b.n);
  const points = [from, ...busy.map(b => b.from).filter(d => d > from)];
  const peak = Math.max(0, ...points.map(d => busy.reduce((n, b) => n + (b.from <= d && b.to >= d ? b.n : 0), 0)));
  return Math.max(0, usable(item) - peak);
}
export const outNow = item => db.loans.filter(l => l.state === 'out').reduce((n, l) => n + l.lines.filter(x => x.item === item.id).reduce((m, x) => m + left(x), 0), 0);

const log = (loan, by, type, text, at = new Date().toISOString()) => loan.events.push({ at, by, type, text });
const nextNo = start => { const [y, m] = start.split('-').map(Number); db.seq += 1; return `ยค-${y + 543 + (m >= 10 ? 1 : 0)}-${String(db.seq).padStart(4, '0')}`; };

// ส่งคำขอยืม: แยกเป็นหนึ่งใบต่อหนึ่งหน่วยงานเจ้าของ เพื่อให้แต่ละหน่วยงานอนุมัติและรับคืนของตัวเอง
export function requestLoans({ lines, ...data }, by) {
  for (const line of lines) { const item = itemOf(line.item); const free = available(item, data.start, data.due); if (line.qty > free) throw new Error(`${item.name} ว่างเพียง ${free} ${item.unit} ในช่วงวันที่เลือก`); }
  return [...new Set(lines.map(l => itemOf(l.item).department))].map(owner => {
    const no = nextNo(data.start);
    const loan = { ...data, owner, no, id: `loan-${no}`, state: 'request', events: [], lines: lines.map(l => [itemOf(l.item), l.qty]).filter(([i]) => i.department === owner).map(([i, qty]) => ({ item: i.id, name: i.name, code: i.code, unit: i.unit, qty, returns: [] })) };
    log(loan, by, 'book', 'ส่งคำขอยืม'); db.loans.unshift(loan); return loan;
  });
}
// ผู้ดูแลระบบสูงสุดบันทึกแทนผู้อื่น หรือบันทึกย้อนหลัง (state: request | out | returned)
export function recordLoans({ lines, state, returned, ...data }, by) {
  if (state !== 'returned') for (const line of lines) {
    const item = itemOf(line.item); const free = available(item, data.start, state === 'out' && data.due < today() ? today() : data.due);
    if (line.qty > free) throw new Error(`${item.name} ว่างเพียง ${free} ${item.unit} ในช่วงวันที่เลือก`);
  }
  const at = day => `${day}T12:00:00+07:00`;
  return [...new Set(lines.map(l => itemOf(l.item).department))].map(owner => {
    const no = nextNo(data.start);
    const loan = { ...data, owner, no, id: `loan-${no}`, state, events: [], lines: lines.map(l => [itemOf(l.item), l.qty]).filter(([i]) => i.department === owner).map(([i, qty]) => ({ item: i.id, name: i.name, code: i.code, unit: i.unit, qty, returns: state === 'returned' ? [{ date: returned, qty, cond: 'ปกติ' }] : [] })) };
    const past = (day, who, type, text) => loan.events.push({ at: at(day), dateOnly: true, by: who, type, text });
    past(data.start, data.borrower, 'book', state === 'request' ? 'ส่งคำขอยืม' : 'ยืมของ');
    if (state !== 'request') past(data.start, '', 'out', 'ส่งมอบของให้ผู้ยืม');
    if (state === 'returned') past(returned, '', 'return', 'รับคืนครบ');
    log(loan, by, 'record', state === 'request' ? 'บันทึกคำขอแทนผู้ยืม' : 'บันทึกข้อมูลย้อนหลัง');
    db.loans.unshift(loan); return loan;
  });
}
export function approve(loan, by) {
  if (loan.due < today()) throw new Error('เลยวันคืนที่ขอไว้แล้ว ให้ผู้ยืมส่งคำขอใหม่');
  const later = loan.start > today(); loan.state = later ? 'booked' : 'out';
  log(loan, by, 'approve', later ? 'อนุมัติ รอส่งมอบในวันยืม' : 'อนุมัติและส่งมอบของ');
}
export function reject(loan, reason, by) { loan.state = 'cancelled'; loan.rejected = true; log(loan, by, 'cancel', `ไม่อนุมัติ${reason ? ` · ${reason}` : ''}`); }
export function handOver(loan, by) {
  if (loan.start > today()) throw new Error(`ยังไม่ถึงวันยืม ส่งมอบได้ตั้งแต่วันที่ ${thDate(loan.start)}`);
  loan.state = 'out'; log(loan, by, 'out', 'ส่งมอบของให้ผู้ยืม'); }
export function cancelLoan(loan, by) { loan.state = 'cancelled'; log(loan, by, 'cancel', 'ยกเลิกคำขอยืม'); }
export function extendLoan(loan, due, reason, by) {
  const from = addDays(loan.due, 1);
  for (const line of loan.lines) { const n = left(line); if (n && available(itemOf(line.item), from, due, loan.id) < n) throw new Error(`${line.name} มีผู้จองต่อในช่วงที่ขอขยาย`); }
  log(loan, by, 'extend', `ขยายกำหนดคืนจาก ${thDate(loan.due)} เป็น ${thDate(due)}${reason ? ` · ${reason}` : ''}`); loan.due = due; loan.extend_due = null;
}
export function returnItems(loan, rows, note, by) {
  rows.forEach(({ index, qty, cond }) => {
    const line = loan.lines[index]; const item = itemOf(line.item);
    line.returns.push({ date: today(), qty, cond });
    if (cond === 'ชำรุด') item.broken += qty;
    if (cond === 'สูญหาย') item.qty -= qty;
  });
  const done = loan.lines.every(l => left(l) === 0); if (done) { loan.state = 'returned'; loan.extend_due = null; }
  loan.return_notice = null;
  log(loan, by, 'return', `${done ? 'รับคืนครบ' : 'รับคืนบางส่วน'}: ${rows.map(r => `${loan.lines[r.index].name} ${r.qty} ${loan.lines[r.index].unit}${r.cond === 'ปกติ' ? '' : ` (${r.cond})`}`).join(', ')}${note ? ` · ${note}` : ''}`);
}

// ผู้ยืมแจ้งคืน / ขอขยายเวลา ผู้ดูแลเป็นคนรับคืนหรืออนุมัติ
export function notifyReturn(loan, note, by) { loan.return_notice = new Date().toISOString(); log(loan, by, 'notice', `ผู้ยืมแจ้งคืนของ${note ? ` · ${note}` : ''}`); }
export function askExtend(loan, due, reason, by) {
  if (due <= loan.due) throw new Error('วันที่คืนใหม่ต้องหลังกำหนดเดิม');
  for (const line of loan.lines) { const n = left(line); if (n && available(itemOf(line.item), addDays(loan.due, 1), due, loan.id) < n) throw new Error(`${line.name} มีผู้จองต่อในช่วงที่ขอขยาย`); }
  loan.extend_due = due; loan.extend_reason = reason; log(loan, by, 'ask', `ขอขยายกำหนดคืนเป็น ${thDate(due)}${reason ? ` · ${reason}` : ''}`);
}
export function declineExtend(loan, by) { loan.extend_due = null; log(loan, by, 'decline', 'ไม่อนุมัติการขยายเวลา'); }

const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const monthName = i => M[i];
export const thDate = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${M[m - 1]} ${y + 543}`; };
export const thStamp = iso => { const d = new Date(iso); return `${thDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d))} · เวลา ${d.toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' })} น.`; };

// ---------- ฐานข้อมูล ----------
const itemRow = r => ({ id: r.id, kind: r.kind, asset: r.asset_id ? String(r.asset_id) : '', name: r.name, code: r.code, department: r.department, qty: r.qty, broken: r.broken, unit: r.unit, photo: r.photo, moves: r.moves || [] });
const loanRow = r => ({ id: r.id, no: r.no, owner: r.owner, borrower_id: r.borrower_id, borrower: r.borrower, borrower_dept: r.borrower_dept, purpose: r.purpose, phone: r.phone, start: r.start_date, due: r.due_date, state: r.state, rejected: r.rejected, lines: r.lines, events: r.events, return_notice: r.return_notice || null, extend_due: r.extend_due || null, extend_reason: r.extend_reason || '' });
const all = async (client, table) => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select('*').order('created_at', { ascending: false }).range(from, from + 999);
    if (error) throw error;
    rows.push(...data); if (data.length < 1000) return rows;
  }
};
export async function load(client) {
  try {
    const [items, loans] = await Promise.all([all(client, 'borrow_items'), all(client, 'borrow_loans')]);
    // ประวัติรับเข้า-ตัดออก: ถ้ายังไม่ได้รัน SQL 202612230011 ก็ใช้งานส่วนอื่นได้ตามปกติ
    const moves = await all(client, 'borrow_moves').catch(error => { if (['42P01', 'PGRST205'].includes(error.code)) return []; throw error; });
    const rows = items.reverse();
    moves.reverse().forEach(m => { const item = rows.find(r => r.id === m.item_id); if (item) (item.moves ||= []).push({ at: m.created_at, delta: m.delta, after: m.after_qty, reason: m.reason, by: m.by_name }); });
    Object.assign(db, { items: rows.filter(r => r.active).map(itemRow), hidden: rows.filter(r => !r.active).map(itemRow), loans: loans.map(loanRow).map(settle), seq: 0 });
    remote.client = client; remote.missing = false; remote.loadedAt = Date.now();
  } catch (error) {
    // ยังไม่ได้รันไฟล์ SQL: ใช้ข้อมูลทดลองในเบราว์เซอร์ไปก่อน
    if (!['42P01', 'PGRST205'].includes(error.code)) throw new Error(`โหลดข้อมูลยืม-คืนไม่สำเร็จ: ${error.message}`);
    remote.client = null; remote.missing = true; remote.loadedAt = Date.now();
  }
}
const call = async (name, args) => {
  const { data, error } = await remote.client.rpc(name, args);
  await load(remote.client); // โหลดใหม่ทั้งตอนสำเร็จและตอนถูกปฏิเสธ เพราะสถานะอาจเปลี่ยนจากเครื่องอื่น
  if (error) throw new Error(error.message);
  await remote.changed?.(); // สถานะครุภัณฑ์ในทะเบียนอาจเปลี่ยนตาม
  return data;
};
const act = (loan, action, data = {}) => call('borrow_act', { p_loan: loan.id, p_action: action, p_data: data });
const notify = async (loan, action, data = {}) => {
  try { await call('borrow_notify', { p_loan: loan.id, p_action: action, p_data: data }); } catch (error) {
    throw /borrow_notify/.test(error.message) ? new Error('ยังใช้ไม่ได้ ต้องรันไฟล์ SQL 202612220005 ใน Supabase ก่อน') : error;
  }
};
const stock = async (name, args) => {
  try { await call(name, args); } catch (error) {
    throw /borrow_stock_/.test(error.message) ? new Error('ยังใช้ไม่ได้ ต้องรันไฟล์ SQL 202612230011 ใน Supabase ก่อน') : error;
  }
};
const store = undo => { try { save(); } catch { undo(); throw new Error('พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม บันทึกไม่ได้'); } };

export const actions = {
  async addAssets(assets) {
    if (remote.client) return call('borrow_add_assets', { p_assets: assets.map(a => a.id) });
    const before = db.items.length;
    assets.forEach(a => db.items.push({ id: `as-${a.id}`, kind: 'asset', asset: String(a.id), name: a.name, code: a.asset_code || '', department: a.department || '', qty: 1, broken: 0, unit: 'เครื่อง' }));
    store(() => db.items.splice(before));
  },
  async addSupply({ name, qty, unit, department, photo }, by) {
    if (remote.client) return call('borrow_add_supply', { p_name: name, p_qty: qty, p_unit: unit, p_department: department, p_photo: photo });
    if (db.items.some(i => i.kind === 'supply' && i.department === department && i.name.toLocaleLowerCase() === name.toLocaleLowerCase())) throw new Error('หน่วยงานนี้มีรายการชื่อนี้แล้ว');
    db.items.push({ id: `sp-${Date.now()}`, kind: 'supply', name, code: '', department, qty, broken: 0, unit, photo, moves: [{ at: new Date().toISOString(), delta: qty, after: qty, reason: 'เพิ่มเข้าคลัง', by: by || '' }] });
    store(() => db.items.pop());
  },
  // รับเข้า / ตัดออก และแก้ชื่อวัสดุในคลังของหน่วยงาน
  async adjust(item, delta, reason, by) {
    if (remote.client) return stock('borrow_stock_adjust', { p_item: item.id, p_delta: delta, p_reason: reason });
    const spare = item.qty - item.broken - outNow(item);
    if (delta < 0 && -delta > spare) throw new Error(`ตัดออกได้ไม่เกิน ${spare} ${item.unit} (ไม่รวมของที่ถูกยืมหรือชำรุด)`);
    const before = item.qty; const moves = item.moves || [];
    item.qty += delta; item.moves = [...moves, { at: new Date().toISOString(), delta, after: item.qty, reason, by }];
    store(() => { item.qty = before; item.moves = moves; });
  },
  async editSupply(item, { name, unit }) {
    if (remote.client) return stock('borrow_stock_edit', { p_item: item.id, p_name: name, p_unit: unit });
    const before = { name: item.name, unit: item.unit }; Object.assign(item, { name, unit });
    store(() => Object.assign(item, before));
  },
  async photo(item, photo) {
    if (remote.client) return call('borrow_update_item', { p_item: item.id, p_patch: { photo } });
    const before = item.photo; item.photo = photo; store(() => { item.photo = before; });
  },
  async fix(item) {
    if (remote.client) return call('borrow_update_item', { p_item: item.id, p_patch: { fixed: true } });
    item.broken = 0; save();
  },
  async unlist(item) {
    if (remote.client) return call('borrow_update_item', { p_item: item.id, p_patch: { active: false } });
    db.hidden.push(item); db.items = db.items.filter(x => x !== item); save();
  },
  // คืนค่าเลขใบยืมที่สร้าง
  async request(data, by) {
    if (remote.client) return call('borrow_request', { p_lines: data.lines, p_start: data.start, p_due: data.due, p_borrower_dept: data.borrower_dept, p_purpose: data.purpose, p_phone: data.phone });
    const made = requestLoans(data, by).map(l => l.no); save(); return made;
  },
  async record(data, by) {
    if (remote.client) {
      try {
        return await call('borrow_record', { p_lines: data.lines, p_start: data.start, p_due: data.due, p_borrower_id: data.borrower_id || null, p_borrower: data.borrower, p_borrower_dept: data.borrower_dept, p_state: data.state, p_returned: data.returned || null });
      } catch (error) {
        throw /borrow_record/.test(error.message) ? new Error('ยังใช้ไม่ได้ ต้องรันไฟล์ SQL 202612230003 ใน Supabase ก่อน') : error;
      }
    }
    const made = recordLoans(data, by).map(l => l.no); save(); return made;
  },
  async approve(loan, by) { if (remote.client) return act(loan, 'approve'); approve(loan, by); save(); return loan.state; },
  async reject(loan, reason, by) { if (remote.client) return act(loan, 'reject', { reason }); reject(loan, reason, by); save(); },
  async handOver(loan, by) { if (remote.client) return act(loan, 'hand'); handOver(loan, by); save(); },
  async cancel(loan, by) { if (remote.client) return act(loan, 'cancel'); cancelLoan(loan, by); save(); },
  async extend(loan, due, reason, by) { if (remote.client) return act(loan, 'extend', { due, reason }); extendLoan(loan, due, reason, by); save(); },
  async notifyReturn(loan, note, by) { if (remote.client) return notify(loan, 'return', { reason: note }); notifyReturn(loan, note, by); save(); },
  async askExtend(loan, due, reason, by) { if (remote.client) return notify(loan, 'extend', { due, reason }); askExtend(loan, due, reason, by); save(); },
  async declineExtend(loan, by) { if (remote.client) return notify(loan, 'decline'); declineExtend(loan, by); save(); },
  async returnItems(loan, rows, note, by) { if (remote.client) return act(loan, 'return', { rows, note }); returnItems(loan, rows, note, by); save(); return loan.state; },
};

// ครุภัณฑ์ที่ส่งมอบแล้วและยังไม่คืน (ใช้แสดงสถานะ โดยไม่แก้สถานะที่บันทึกในทะเบียน)
export const lentInfo = () => new Map(db.loans.filter(l => l.state === 'out').flatMap(l => l.lines.filter(x => left(x)).map(x => [itemOf(x.item)?.asset, { no: l.no, borrower: l.borrower, dept: l.borrower_dept, purpose: l.purpose, start: l.start, due: dueOf(l) }])).filter(([asset]) => asset));
export const lentAssets = () => new Set(lentInfo().keys());
