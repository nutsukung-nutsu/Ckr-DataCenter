// ข้อมูลระบบยืม-คืน: กติกาวันที่ จำนวนว่าง และสถานะใบยืม
// PREVIEW: ข้อมูลอยู่ในหน่วยความจำของแท็บเท่านั้น ยังไม่บันทึกลง Supabase
const DAY = 864e5;
export const toDay = s => Math.round(Date.parse(`${s}T00:00:00Z`) / DAY);
export const fromDay = n => new Date(n * DAY).toISOString().slice(0, 10);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
export const addDays = (s, n) => fromDay(toDay(s) + n);
export const span = (a, b) => toDay(b) - toDay(a) + 1; // นับทั้งวันยืมและวันคืน
export const CONDITIONS = ['ปกติ', 'ชำรุด', 'สูญหาย'];

export const db = { ready: false, items: [], hidden: [], loans: [], seq: 0 };

export const left = line => line.qty - line.returns.reduce((n, r) => n + r.qty, 0);
export const isActive = loan => loan.state === 'booked' || loan.state === 'out';
export const itemOf = id => db.items.find(i => i.id === id) || db.hidden.find(i => i.id === id); // hidden = เลิกให้ยืมแล้ว แต่ยังอยู่ในประวัติ
export const loanOf = id => db.loans.find(l => l.id === id);
export const usable = item => Math.max(0, item.qty - item.broken);
// ของที่ยังไม่คืนถือว่ายังไม่ว่างจนถึงวันนี้ แม้เลยกำหนดแล้ว
export const endOf = loan => loan.state === 'out' && loan.due < today() ? today() : loan.due;

export function status(loan) {
  if (loan.state === 'cancelled') return { key: 'cancelled', label: 'ยกเลิก' };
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

export function createLoan(data, by) {
  for (const line of data.lines) { const item = itemOf(line.item); const free = available(item, data.start, data.due); if (line.qty > free) throw new Error(`${item.name} ว่างเพียง ${free} ${item.unit} ในช่วงวันที่เลือก`); }
  const booked = data.start > today();
  const loan = { ...data, id: `loan-${Date.now()}`, no: nextNo(data.start), state: booked ? 'booked' : 'out', events: [], lines: data.lines.map(l => { const i = itemOf(l.item); return { item: i.id, name: i.name, code: i.code, unit: i.unit, qty: l.qty, returns: [] }; }) };
  log(loan, by, booked ? 'book' : 'out', booked ? 'จองล่วงหน้า' : 'บันทึกการยืมและส่งมอบของ');
  db.loans.unshift(loan); return loan;
}
export function handOver(loan, by) { loan.state = 'out'; log(loan, by, 'out', 'ส่งมอบของให้ผู้ยืม'); }
export function cancelLoan(loan, by) { loan.state = 'cancelled'; log(loan, by, 'cancel', 'ยกเลิกการจอง'); }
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

export function seed(assets, departments) {
  if (db.ready) return; db.ready = true;
  const names = departments.length ? departments : ['หน่วยงานตัวอย่าง']; const dept = i => names[i % names.length];
  const picks = assets.filter(a => a.name).slice(0, 5);
  db.items = picks.map((a, i) => ({ id: `as-${a.id}`, kind: 'asset', asset: String(a.id), name: a.name, code: a.asset_code || '', department: a.department || dept(0), qty: 1, broken: 0, unit: 'เครื่อง', n: i }));
  [['ปลั๊กไฟพ่วง 5 เมตร', 12, 'เส้น', 0], ['ม้วนโรล (ปลั๊กไฟม้วนเก็บสาย) 30 เมตร', 4, 'ม้วน', 0], ['ป้ายอะคริลิกตั้งโต๊ะ A5', 40, 'อัน', 1], ['ขาตั้งป้ายโรลอัป', 6, 'ชุด', 1], ['ไมโครโฟนไร้สาย', 4, 'ตัว', 2]]
    .forEach(([name, qty, unit, d], i) => db.items.push({ id: `sp-${i}`, kind: 'supply', name, code: '', department: dept(d), qty, broken: 0, unit }));
  const t = today(); const D = n => addDays(t, n); const at = (n, h) => new Date(`${D(n)}T0${h}:15:00+07:00`).toISOString();
  const add = (borrower, bd, purpose, s, e, state, lines, extra) => {
    const loan = { id: `seed-${db.seq}`, no: nextNo(D(s)), borrower, borrower_dept: dept(bd), phone: '', purpose, start: D(s), due: D(e), state, note: '', events: [], lines: lines.filter(([id]) => itemOf(id)).map(([id, qty, returns = []]) => { const i = itemOf(id); return { item: id, name: i.name, code: i.code, unit: i.unit, qty, returns: returns.map(([n, q, cond]) => ({ date: D(n), qty: q, cond })) }; }) };
    if (!loan.lines.length) return;
    log(loan, 'เจ้าหน้าที่ตัวอย่าง', state === 'booked' ? 'book' : 'out', state === 'booked' ? 'จองล่วงหน้า' : 'บันทึกการยืมและส่งมอบของ', at(Math.min(s, 0), 9));
    extra?.(loan); db.loans.unshift(loan);
  };
  const asset = i => picks[i] ? `as-${picks[i].id}` : '';
  const back = (n, text) => l => log(l, 'เจ้าหน้าที่ตัวอย่าง', 'return', text, at(n, 9));
  add('อ.สมหญิง ตัวอย่าง', 1, 'โครงการบริการวิชาการ', -24, -20, 'returned', [[asset(1), 1, [[-20, 1, 'ปกติ']]], ['sp-0', 4, [[-20, 4, 'ปกติ']]]], back(-20, 'รับคืนครบ'));
  add('นายวิชัย ตัวอย่าง', 2, 'อบรมเชิงปฏิบัติการ', -16, -12, 'returned', [['sp-4', 2, [[-10, 2, 'ปกติ']]], ['sp-3', 2, [[-10, 2, 'ปกติ']]]], back(-10, 'รับคืนครบ'));
  add('นางสาวมาลี ตัวอย่าง', 1, 'ประชุมคณะกรรมการ', -9, -3, 'out', [[asset(0), 1], ['sp-1', 1]]);
  add('อ.สมหญิง ตัวอย่าง', 1, 'พิธีมอบหมวกพยาบาล', -4, 2, 'out', [['sp-2', 20, [[-1, 8, 'ปกติ']]], ['sp-0', 5], ['sp-3', 3]], back(-1, 'รับคืนบางส่วน: ป้ายอะคริลิกตั้งโต๊ะ A5 8 อัน'));
  add('นายวิชัย ตัวอย่าง', 2, 'สอนนอกสถานที่', -2, 8, 'out', [[asset(3), 1], ['sp-4', 1]]);
  add('นายธนา ตัวอย่าง', 0, 'นิทรรศการวันเปิดบ้าน', 4, 9, 'booked', [[asset(1), 1], ['sp-0', 6], ['sp-2', 25], ['sp-3', 2]]);
  add('นางสาวมาลี ตัวอย่าง', 1, 'สัมมนาบุคลากร', 11, 15, 'booked', [[asset(0), 1], ['sp-1', 2]]);
}
