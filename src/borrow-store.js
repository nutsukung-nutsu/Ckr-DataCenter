// ข้อมูลระบบยืม-คืน: กติกาวันที่ จำนวนว่าง และสถานะใบยืม
// PREVIEW: ข้อมูลอยู่ใน localStorage ของเบราว์เซอร์นี้เท่านั้น ยังไม่บันทึกลง Supabase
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
export const save = () => localStorage.setItem(KEY, JSON.stringify(db));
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
export const endOf = loan => loan.state === 'out' && loan.due < today() ? today() : loan.due;

export function status(loan) {
  if (loan.state === 'cancelled') return { key: 'cancelled', label: loan.rejected ? 'ไม่อนุมัติ' : 'ยกเลิก' };
  if (loan.state === 'request') return { key: 'request', label: 'รออนุมัติ' };
  if (loan.state === 'returned') return { key: 'returned', label: 'คืนครบแล้ว' };
  if (loan.state === 'booked') return { key: 'booked', label: 'จองไว้' };
  const days = toDay(loan.due) - toDay(today());
  if (days < 0) return { key: 'overdue', label: `เกินกำหนด ${-days} วัน` };
  if (days === 0) return { key: 'soon', label: 'ครบกำหนดวันนี้' };
  if (days <= 3) return { key: 'soon', label: `เหลือ ${days} วัน` };
  return { key: 'out', label: 'กำลังยืม' };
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
export function approve(loan, by) {
  if (loan.due < today()) throw new Error('เลยวันคืนที่ขอไว้แล้ว ให้ผู้ยืมส่งคำขอใหม่');
  const later = loan.start > today(); loan.state = later ? 'booked' : 'out';
  log(loan, by, 'approve', later ? 'อนุมัติ รอส่งมอบในวันยืม' : 'อนุมัติและส่งมอบของ');
}
export function reject(loan, reason, by) { loan.state = 'cancelled'; loan.rejected = true; log(loan, by, 'cancel', `ไม่อนุมัติ${reason ? ` · ${reason}` : ''}`); }
export function handOver(loan, by) { loan.state = 'out'; log(loan, by, 'out', 'ส่งมอบของให้ผู้ยืม'); }
export function cancelLoan(loan, by) { loan.state = 'cancelled'; log(loan, by, 'cancel', 'ยกเลิกคำขอยืม'); }
export function extendLoan(loan, due, reason, by) {
  const from = addDays(loan.due, 1);
  for (const line of loan.lines) { const n = left(line); if (n && available(itemOf(line.item), from, due, loan.id) < n) throw new Error(`${line.name} มีผู้จองต่อในช่วงที่ขอขยาย`); }
  log(loan, by, 'extend', `ขยายกำหนดคืนจาก ${thDate(loan.due)} เป็น ${thDate(due)}${reason ? ` · ${reason}` : ''}`); loan.due = due;
}
export function returnItems(loan, rows, note, by) {
  rows.forEach(({ index, qty, cond }) => {
    const line = loan.lines[index]; const item = itemOf(line.item);
    line.returns.push({ date: today(), qty, cond });
    if (cond === 'ชำรุด') item.broken += qty;
    if (cond === 'สูญหาย') item.qty -= qty;
  });
  const done = loan.lines.every(l => left(l) === 0); if (done) loan.state = 'returned';
  log(loan, by, 'return', `${done ? 'รับคืนครบ' : 'รับคืนบางส่วน'}: ${rows.map(r => `${loan.lines[r.index].name} ${r.qty} ${loan.lines[r.index].unit}${r.cond === 'ปกติ' ? '' : ` (${r.cond})`}`).join(', ')}${note ? ` · ${note}` : ''}`);
}

const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const monthName = i => M[i];
export const thDate = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${M[m - 1]} ${y + 543}`; };
export const thStamp = iso => { const d = new Date(iso); return `${thDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d))} · เวลา ${d.toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' })} น.`; };

