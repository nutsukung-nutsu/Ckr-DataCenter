// หน้ารายงานและเอกสาร: เมนูย่อย 6 รายการใช้โครงหน้าเดียวกัน (ตัวกรอง ตัวเลขสรุป กราฟ ตาราง ส่งออก พิมพ์)
// ตรวจนับประจำปีอยู่ใน inspection-report.js ที่เหลืออยู่ในไฟล์นี้
import { columnSort } from './column-sort.js';
import { prettySelects } from './pretty-select.js';
import { db, load as loadBorrow, status as loanStatus, left, itemOf, today, thDate, thStamp, monthName, dueOf } from './borrow-store.js';
import { dayOf, fyOf, fyStart, fyEnd, LOG_START, DISPOSED, LIFE_YEARS, lifeOf, depreciation, schedule, repairRows, disposalRows, sampleAssets, samples } from './reports-data.js';
import { guideHtml } from './depreciation-guide.js';
import './reports.css';

export const REPORTS = [
  { view: 'annual-inventory', label: 'ตรวจนับประจำปี', icon: 'clipboard-check' },
  { view: 'report-depreciation', label: 'ค่าเสื่อม', icon: 'trending-down' },
  { view: 'report-inspections', label: 'ประวัติการตรวจสอบครุภัณฑ์', icon: 'list-checks' },
  { view: 'report-borrow', label: 'ประวัติการยืม-คืนครุภัณฑ์', icon: 'arrow-left-right' },
  { view: 'report-repair', label: 'ประวัติการซ่อมบำรุง', icon: 'wrench' },
  { view: 'report-disposal', label: 'ประวัติการแทงจำหน่าย', icon: 'archive' },
];
export const isReport = view => REPORTS.some(r => r.view === view);
export const reportTabs = (current, icon, visible) => `<p class="rp-print-head">วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</p><nav class="rp-tabs" aria-label="รายงานและเอกสาร">${REPORTS.filter(r => visible(r.view)).map(r => `<button type="button" data-report-go="${r.view}" class="${r.view === current ? 'active' : ''}" ${r.view === current ? 'aria-current="page"' : ''}>${icon(r.icon, 16)}<span>${r.label}</span></button>`).join('')}</nav>`;
export const signatures = roles => `<div class="rp-sign">${roles.map(role => `<div><p>ลงชื่อ ........................................................</p><p>( ........................................................ )</p><p>${role}</p></div>`).join('')}</div>`;
export function printLandscape() {
  const style = document.createElement('style'); style.textContent = '@page{size:A4 landscape;margin:12mm}'; document.head.append(style);
  window.addEventListener('afterprint', () => style.remove(), { once: true }); window.print();
}

const num = n => Number(n || 0).toLocaleString('th-TH');
const baht = n => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pill = (tone, text) => `<span class="ir-pill ${tone}">${text}</span>`;
const count = (rows, get) => { const m = new Map(); rows.forEach(r => { const k = get(r); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((x, y) => y[1] - x[1]); };
const avg = list => (list.length ? Math.round(list.reduce((n, x) => n + x, 0) / list.length) : 0);
const assetCols = [{ label: 'เลขครุภัณฑ์', get: r => r.a.asset_code, cls: 'ir-code' }, { label: 'รายการ', get: r => r.a.name }, { label: 'หน่วยงาน', get: r => r.a.department }];

async function pages(query) {
  const rows = [];
  for (let from = 0; ; from += 1000) { const { data, error } = await query().range(from, from + 999); if (error) throw error; rows.push(...data); if (data.length < 1000) return rows; }
}
// เหตุการณ์ที่สถานะเปลี่ยน: การแก้ไขเก็บที่ changes.status ส่วนจัดสรร ยืม และคืนเก็บที่ changes.fields.status
async function statusEvents(supabase) {
  if (!supabase) return [];
  const query = path => () => supabase.from('it_asset_history').select('id,asset_id,asset_code,asset_name,action,changed_at,changed_by_name,status:changes->status,moved:changes->fields->status,note:changes->>note,notes:changes->notes').neq('action', 'inspect').not(path, 'is', null).order('id');
  const [direct, nested] = await Promise.all([pages(query('changes->status')), pages(query('changes->fields->status'))]);
  return [...direct, ...nested];
}

const DEFS = {
  'report-depreciation': {
    title: 'รายงานค่าเสื่อมราคาครุภัณฑ์', sub: 'คำนวณแบบเส้นตรงจากราคาทุน วันที่ได้รับหรือปีงบประมาณ และอายุการใช้งานของแต่ละหมวด', noMonth: true, real: rows => rows.some(r => r.cost > 0),
    empty: 'ยังไม่มีครุภัณฑ์ที่บันทึกราคาทุน',
    load: (ctx, s) => { const end = fyEnd(s.fy); const asOf = end < today() ? end : today(); s.asOf = asOf; return ctx.assets.filter(a => !DISPOSED.includes(a.status)).map(a => depreciation(a, ctx.categoryOf(a.category), asOf)).filter(r => r.state !== 'future'); },
    sample: (ctx, s) => DEFS['report-depreciation'].load({ ...ctx, assets: sampleAssets() }, s),
    period: s => `ปีงบประมาณ ${s.fy} · คิดถึงสิ้นเดือน ${thDate(s.asOf).replace(/^\d+ /, '')}`,
    kpis: rows => { const sum = k => rows.filter(r => r.until).reduce((n, r) => n + r[k], 0); return [['k-all', 'wallet', 'ราคาทุนรวม', num(Math.round(sum('cost'))), 'บาท'], ['k-todo', 'calendar-range', 'ค่าเสื่อมปีนี้', num(Math.round(sum('year'))), 'บาท'], ['k-bad', 'trending-down', 'ค่าเสื่อมสะสม', num(Math.round(sum('total'))), 'บาท'], ['k-done', 'badge-check', 'มูลค่าสุทธิ', num(Math.round(sum('net'))), 'บาท']]; },
    charts: (rows, s, h) => {
      const live = rows.filter(r => r.until);
      const years = Array.from({ length: 5 }, (_, i) => s.fy - 4 + i).map(fy => { const end = fyEnd(fy) < s.asOf ? fyEnd(fy) : s.asOf; return [String(fy), Math.round(live.reduce((n, r) => n + r.until(end) - r.until(fyEnd(fy - 1)), 0))]; });
      const cats = [...new Set(live.map(r => r.category))].map(c => { const list = live.filter(r => r.category === c); return [c, list.reduce((n, r) => n + r.net, 0), list.reduce((n, r) => n + r.total, 0)]; }).sort((x, y) => y[1] + y[2] - x[1] - x[2]);
      return h.columns('ค่าเสื่อมราคาแต่ละปีงบประมาณ', years, 'บาท') + h.split('มูลค่าสุทธิและค่าเสื่อมสะสมตามหมวด', cats);
    },
    tabs: [['all', 'ทั้งหมด', () => true], ['active', 'กำลังคิดค่าเสื่อม', r => r.state === 'active'], ['full', 'คิดครบแล้ว', r => r.state === 'full'], ['small', 'ต่ำกว่าเกณฑ์', r => r.state === 'small'], ['missing', 'ข้อมูลไม่ครบ', r => r.state === 'missing']],
    columns: [...assetCols, { label: 'วันที่ได้รับ', get: r => r.got, text: r => (r.byYear ? `ปีงบ ${r.byYear}` : r.got ? thDate(r.got) : '') }, { label: 'ราคาทุน (บาท)', get: r => r.cost || null, text: r => (r.cost ? baht(r.cost) : ''), cls: 'rp-r' }, { label: 'อายุ (ปี)', get: r => r.life, cls: 'ir-num' }, ...[['ค่าเสื่อมปีนี้', 'year'], ['ค่าเสื่อมสะสม', 'total'], ['มูลค่าสุทธิ', 'net']].map(([label, k]) => ({ label, get: r => (r.until ? r[k] : null), text: r => (r.until ? baht(r[k]) : ''), cls: 'rp-r' })),
      { label: 'สถานะ', get: r => ({ active: 'กำลังคิดค่าเสื่อม', full: 'คิดครบแล้ว', small: 'ต่ำกว่าเกณฑ์', missing: `ยังไม่มี${r.lack}` })[r.state], tone: r => ({ active: 'is-other', full: 'is-ok', small: 'is-none', missing: 'is-warn' })[r.state] }],
    guide: true, detail: 'ดูค่าเสื่อมรายปี', hasDetail: r => Boolean(r.until),
    note: () => `วิธีเส้นตรง คงมูลค่าไว้ 1 บาท · ได้รับวันที่ 1–15 คิดเต็มเดือนนั้น หลังจากนั้นเริ่มเดือนถัดไป · ไม่มีวันที่ได้รับ คิดจาก 1 ต.ค. ของปีงบประมาณที่บันทึก · ปีงบประมาณ 2563 เป็นต้นไป ต่ำกว่า 10,000 บาทไม่คิดค่าเสื่อม · ไม่รวมรายการที่แทงจำหน่ายแล้ว · อายุที่ใช้: ${Object.entries(LIFE_YEARS).map(([c, y]) => `${c} ${y} ปี`).join(', ')}, หมวดอื่น ${lifeOf('')} ปี`,
  },
  'report-inspections': {
    title: 'ประวัติการตรวจสอบครุภัณฑ์', sub: 'ทุกครั้งที่บันทึกการตรวจสอบ พร้อมผลตรวจและผู้ตรวจ', empty: 'ยังไม่มีการบันทึกการตรวจสอบ',
    load: async ctx => {
      if (!ctx.supabase) return [];
      const byId = new Map(ctx.assets.map(a => [String(a.id), a]));
      const rows = await pages(() => ctx.supabase.from('it_asset_history').select('id,asset_id,asset_code,asset_name,changed_at,changed_by_name,changes').eq('action', 'inspect').order('id', { ascending: false }));
      return rows.map(r => ({ a: byId.get(String(r.asset_id)) || { asset_code: r.asset_code, name: r.asset_name }, at: r.changed_at, by: r.changed_by_name, result: r.changes?.result || '', note: r.changes?.note || '', checks: r.changes?.checks || {} }));
    },
    sample: () => samples.inspections(), pool: (ctx, s) => (s.sample ? sampleAssets() : ctx.assets), day: r => dayOf(r.at),
    prepare: (rows, ctx, s, inScope) => { const seen = new Set(rows.map(r => r.a.id)); return [...rows, ...DEFS['report-inspections'].pool(ctx, s).filter(a => !seen.has(a.id)).map(a => ({ a, todo: true })).filter(inScope)]; },
    kpis: (all, ctx) => { const rows = all.filter(r => !r.todo); const bad = rows.filter(r => ['is-bad', 'is-warn'].includes(ctx.tone(r.result))); return [['k-all', 'list-checks', 'ตรวจสอบทั้งหมด', num(rows.length), 'ครั้ง'], ['k-done', 'boxes', 'ครุภัณฑ์ที่ตรวจแล้ว', num(new Set(rows.map(r => r.a.id)).size), 'รายการ'], ['k-todo', 'clock-alert', 'ยังไม่ได้ตรวจ', num(all.length - rows.length), 'รายการ'], ['k-bad', 'triangle-alert', 'พบปัญหา', num(bad.length), 'ครั้ง']]; },
    charts: (all, s, h) => { const rows = all.filter(r => !r.todo); return h.months('จำนวนครั้งที่ตรวจสอบ', rows, r => dayOf(r.at), 'ครั้ง') + h.bars('ผลการตรวจสอบ', count(rows, r => r.result), 'ครั้ง', h.tone); },
    tabs: [['all', 'ที่ตรวจแล้ว', r => !r.todo], ['bad', 'พบปัญหา', (r, ctx) => !r.todo && ['is-bad', 'is-warn'].includes(ctx.tone(r.result))], ['todo', 'ยังไม่ได้ตรวจ', r => r.todo]],
    columns: [{ label: 'วันที่ตรวจ', get: r => r.at, text: r => (r.at ? thStamp(r.at) : ''), cls: 'rp-when' }, ...assetCols, { label: 'ผลการตรวจสอบ', get: r => r.result || 'ยังไม่ตรวจ', tone: (r, ctx) => (r.todo ? 'is-none' : ctx.tone(r.result)) }, { label: 'รายการที่ผ่าน', get: r => { const v = Object.values(r.checks || {}); return v.length ? `${v.filter(Boolean).length}/${v.length}` : ''; }, cls: 'ir-num' }, { label: 'ผู้ตรวจ', get: r => r.by }, { label: 'หมายเหตุ', get: r => r.note }],
  },
  'report-borrow': {
    title: 'ประวัติการยืม-คืนครุภัณฑ์', sub: 'รายการยืมครุภัณฑ์ทั้งหมดจากระบบยืม-คืน', empty: 'ยังไม่มีรายการยืมครุภัณฑ์',
    load: async ctx => {
      if (ctx.supabase) await loadBorrow(ctx.supabase);
      const byId = new Map(ctx.assets.map(a => [String(a.id), a]));
      return db.loans.flatMap(l => l.lines.filter(x => itemOf(x.item)?.kind === 'asset').map(x => {
        const item = itemOf(x.item); const last = x.returns.at(-1); const st = loanStatus(l).key; const back = left(x) === 0;
        return { a: byId.get(item.asset) || { asset_code: x.code, name: x.name, department: l.owner }, no: l.no, borrower: l.borrower, dept: l.borrower_dept, purpose: l.purpose, start: l.start, due: dueOf(l), returned: back ? last?.date || null : null, cond: last?.cond || '', st: l.state === 'cancelled' ? 'cancel' : back ? 'back' : ['request', 'booked'].includes(l.state) ? 'wait' : st === 'overdue' ? 'late' : 'out' };
      }));
    },
    sample: () => samples.borrow(), day: r => r.start,
    kpis: rows => { const n = st => rows.filter(r => r.st === st).length; const lent = rows.filter(r => ['out', 'late', 'back'].includes(r.st)); return [['k-all', 'arrow-left-right', 'ยืมทั้งหมด', num(lent.length), 'ครั้ง'], ['k-done', 'undo-2', 'คืนแล้ว', num(n('back')), 'ครั้ง'], ['k-todo', 'hourglass', 'อยู่ระหว่างยืม-คืน', num(n('out') + n('late')), 'รายการ'], ['k-bad', 'clock-alert', 'เกินกำหนด', num(n('late')), 'รายการ']]; },
    charts: (rows, s, h) => { const lent = rows.filter(r => ['out', 'late', 'back'].includes(r.st)); return h.months('จำนวนครั้งที่ยืม', lent, r => r.start, 'ครั้ง') + h.bars('หน่วยงานที่ยืมบ่อย', count(lent, r => r.dept || 'ไม่ระบุหน่วยงาน').slice(0, 6), 'ครั้ง'); },
    tabs: [['all', 'ทั้งหมด', () => true], ['out', 'อยู่ระหว่างยืม-คืน', r => ['out', 'late'].includes(r.st)], ['late', 'เกินกำหนด', r => r.st === 'late'], ['back', 'คืนแล้ว', r => r.st === 'back'], ['cancel', 'ยกเลิก / ไม่อนุมัติ', r => r.st === 'cancel']],
    columns: [{ label: 'เลขที่', get: r => r.no, cls: 'ir-code' }, ...assetCols.slice(0, 2), { label: 'ผู้ยืม', get: r => r.borrower }, { label: 'หน่วยงานผู้ยืม', get: r => r.dept }, { label: 'วันที่ยืม', get: r => r.start, text: r => thDate(r.start) }, { label: 'กำหนดคืน', get: r => r.due, text: r => thDate(r.due) }, { label: 'วันที่คืน', get: r => r.returned, text: r => (r.returned ? thDate(r.returned) : '') }, { label: 'สภาพ', get: r => r.cond }, { label: 'สถานะ', get: r => ({ back: 'คืนแล้ว', out: 'อยู่ระหว่างยืม-คืน', late: 'เกินกำหนด', wait: 'รอดำเนินการ', cancel: 'ยกเลิก' })[r.st], tone: r => ({ back: 'is-ok', out: 'is-other', late: 'is-bad', wait: 'is-warn', cancel: 'is-none' })[r.st] }],
  },
  'report-repair': {
    title: 'ประวัติการซ่อมบำรุง', sub: 'นับหนึ่งครั้งตั้งแต่เปลี่ยนสถานะเป็นซ่อมบำรุงจนเปลี่ยนเป็นสถานะอื่น', empty: 'ยังไม่มีครุภัณฑ์ที่เปลี่ยนสถานะเป็นซ่อมบำรุง', logged: true,
    load: async ctx => repairRows(await statusEvents(ctx.supabase), ctx.assets), sample: () => samples.repair(), day: r => r.start, until: r => r.end,
    kpis: rows => { const open = rows.filter(r => !r.to); const known = rows.filter(r => r.to && r.days !== null); return [['k-all', 'wrench', 'ซ่อมทั้งหมด', num(rows.length), 'ครั้ง'], ['k-todo', 'hourglass', 'กำลังซ่อม', num(open.length), 'รายการ'], ['k-done', 'badge-check', 'ซ่อมเสร็จแล้ว', num(rows.length - open.length), 'ครั้ง'], ['k-bad', 'timer', 'ใช้เวลาเฉลี่ย', known.length ? num(avg(known.map(r => r.days))) : '—', 'วันต่อครั้ง']]; },
    charts: (rows, s, h) => h.months('จำนวนครั้งที่ส่งซ่อม', rows.filter(r => r.from), r => r.start, 'ครั้ง') + h.bars('ประเภทที่ซ่อมบ่อย', count(rows, r => r.a.asset_type || r.a.name).slice(0, 6), 'ครั้ง'),
    tabs: [['all', 'ทั้งหมด', () => true], ['open', 'กำลังซ่อม', r => !r.to], ['done', 'ซ่อมเสร็จแล้ว', r => r.to]],
    columns: [...assetCols, { label: 'วันที่เริ่มซ่อม', get: r => r.from, text: r => (r.from ? thDate(dayOf(r.from)) : `ก่อน ${thDate(LOG_START)}`) }, { label: 'วันที่เสร็จ', get: r => r.to, text: r => (r.to ? thDate(dayOf(r.to)) : '') }, { label: 'จำนวนวัน', get: r => r.days, cls: 'ir-num' }, { label: 'อาการ / หมายเหตุ', get: r => r.note }, { label: 'ผู้บันทึก', get: r => r.by || r.closedBy }, { label: 'สถานะหลังซ่อม', get: r => (r.to ? r.result : 'กำลังซ่อม'), tone: (r, ctx) => (r.to ? ctx.tone(r.result) : 'is-warn') }],
  },
  'report-disposal': {
    title: 'ประวัติการแทงจำหน่าย', sub: 'ครุภัณฑ์ที่รอแทงจำหน่ายและที่แทงจำหน่ายแล้ว', empty: 'ยังไม่มีครุภัณฑ์ที่รอแทงจำหน่ายหรือแทงจำหน่ายแล้ว', logged: true,
    load: async ctx => disposalRows(await statusEvents(ctx.supabase), ctx.assets), sample: () => samples.disposal(), day: r => r.start,
    kpis: rows => { const ages = rows.map(r => r.a.received_date || r.a.purchase_date).filter(Boolean).map(d => (Date.now() - Date.parse(d)) / 31557600000); const wait = rows.filter(r => r.state === 'wait').length; return [['k-all', 'archive', 'ทั้งหมด', num(rows.length), 'รายการ'], ['k-todo', 'clock-3', 'รอแทงจำหน่าย', num(wait), 'รายการ'], ['k-done', 'badge-check', 'แทงจำหน่ายแล้ว', num(rows.length - wait), 'รายการ'], ['k-bad', 'hourglass', 'อายุเฉลี่ย', ages.length ? num(Math.round(ages.reduce((n, x) => n + x, 0) / ages.length * 10) / 10) : '—', 'ปี นับจากวันที่ได้รับ']]; },
    charts: (rows, s, h) => h.months('จำนวนที่แทงจำหน่ายแล้ว', rows.filter(r => r.done), r => r.start, 'รายการ') + h.bars('แยกตามหมวด', count(rows, r => h.category(r.a)).slice(0, 6), 'รายการ'),
    tabs: [['all', 'ทั้งหมด', () => true], ['wait', 'รอแทงจำหน่าย', r => r.state === 'wait'], ['done', 'แทงจำหน่ายแล้ว', r => r.state === 'done']],
    columns: [...assetCols, { label: 'วันที่ได้รับ', get: r => r.a.received_date || r.a.purchase_date, text: r => { const d = r.a.received_date || r.a.purchase_date; return d ? thDate(String(d).slice(0, 10)) : ''; } }, { label: 'วันที่เสนอ', get: r => r.asked, text: r => (r.asked ? thDate(dayOf(r.asked)) : r.state === 'wait' ? `ก่อน ${thDate(LOG_START)}` : '') }, { label: 'วันที่แทงจำหน่าย', get: r => r.done, text: r => (r.done ? thDate(dayOf(r.done)) : r.state === 'done' ? `ก่อน ${thDate(LOG_START)}` : '') }, { label: 'เหตุผล / หมายเหตุ', get: r => r.note }, { label: 'ผู้บันทึก', get: r => r.by }, { label: 'สถานะ', get: r => (r.state === 'done' ? 'แทงจำหน่ายแล้ว' : 'รอแทงจำหน่าย'), tone: r => (r.state === 'done' ? 'is-ok' : 'is-warn') }],
  },
};

const states = {};
const FISCAL_MONTHS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const SIZES = [10, 15, 50, 100];
let token = 0;

export async function renderReport({ content, view, supabase, assets, categoryOf, results, canExport, visible, go, openHistory, icon, renderIcons, escapeHtml: esc }) {
  const def = DEFS[view]; const my = ++token;
  const s = states[view] ||= { fy: fyOf(today()), month: '', cat: '', dept: '', q: '', tab: 'all', page: 1, size: 10, sample: false, sorter: columnSort() };
  const tone = r => (results.find(([n]) => n === r) || [, 'is-other'])[1];
  const ctx = { supabase, assets, categoryOf, tone };
  let real = [], shown = [], printing = false;

  // ---------- กราฟ ----------
  const box = (title, body) => `<section class="panel ir-box"><h3>${title}</h3>${body}</section>`;
  const blank = '<p class="ir-muted">ไม่มีข้อมูลในช่วงที่เลือก</p>';
  const h = {
    tone, category: a => categoryOf(a.category) || 'ไม่ระบุหมวด',
    columns: (title, list, unit) => {
      const max = Math.max(0, ...list.map(([, n]) => n)); if (!max) return box(title, blank);
      return box(title, `<div class="rp-cols">${list.map(([label, n]) => `<div tabindex="0" data-tip="${esc(`${label}: ${num(n)} ${unit}`)}"><b>${n ? num(n) : ''}</b><i style="height:calc((100% - 52px) * ${(n / max).toFixed(4)})"></i><span>${esc(label)}</span></div>`).join('')}</div>`);
    },
    months: (title, rows, day, unit) => {
      if (s.fy) return h.columns(title, FISCAL_MONTHS.map(m => [monthName(m - 1), rows.filter(r => Number(day(r).slice(5, 7)) === m).length]), unit);
      const years = [...new Set(rows.map(r => fyOf(day(r))))].sort(); return h.columns(title, years.map(y => [String(y), rows.filter(r => fyOf(day(r)) === y).length]), unit);
    },
    bars: (title, list, unit, toneOf) => { const max = Math.max(1, ...list.map(([, n]) => n)); return box(title, list.length ? list.map(([k, n]) => `<div class="ir-bar rp-bar" data-tip="${esc(`${k}: ${num(n)} ${unit}`)}"><span>${esc(k)}</span><div><i class="${toneOf ? toneOf(k) : 'rp-one'}" style="width:${n * 100 / max}%"></i></div><b>${num(n)}</b></div>`).join('') : blank); },
    split: (title, list) => { const max = Math.max(1, ...list.map(([, x, y]) => x + y)); return box(title, list.length ? `<div class="rp-legend"><span><i class="rp-one"></i>มูลค่าสุทธิ</span><span><i class="rp-two"></i>ค่าเสื่อมสะสม</span></div>${list.map(([k, net, dep]) => `<div class="ir-bar rp-bar rp-split" data-tip="${esc(`${k}: มูลค่าสุทธิ ${num(Math.round(net))} บาท, ค่าเสื่อมสะสม ${num(Math.round(dep))} บาท`)}"><span>${esc(k)}</span><div><i class="rp-one" style="width:${net * 100 / max}%"></i><i class="rp-two" style="width:${dep * 100 / max}%"></i></div><b>${num(Math.round(net))}</b></div>`).join('')}` : blank); },
  };

  // ---------- โครงหน้า ----------
  const guideButton = `<button type="button" class="button secondary rp-guide-btn" data-rp="guide">${icon('book-open', 16)} คู่มือค่าเสื่อมราคา</button>`;
  content.innerHTML = `<div class="ir-page rp-page">${reportTabs(view, icon, visible)}<div class="page-heading ir-heading"><div><h1>${def.title}</h1><p>${def.sub}</p></div><div class="heading-actions">${def.guide ? guideButton : ''}${canExport ? `<button type="button" class="button secondary" data-rp="csv">${icon('file-down', 16)} ส่งออก CSV</button>` : ''}<button type="button" class="button primary" data-rp="print">${icon('printer', 16)} พิมพ์ / PDF</button></div></div>
    <div class="rp-banner" hidden></div><div class="rp-filters"></div><p class="ir-scope"></p><div class="ir-body ir-layout-a irc-2"><div class="ir-loading">กำลังโหลดข้อมูล…</div></div>${signatures(['ผู้จัดทำรายงาน', 'หัวหน้างานพัสดุ', 'ผู้อำนวยการ'])}</div>`;
  const page = content.querySelector('.rp-page'); const el = q => page.querySelector(q);
  const filters = el('.rp-filters'), body = el('.ir-body'), banner = el('.rp-banner');

  const newest = rows => (def.day ? [...rows].sort((x, y) => def.day(y).localeCompare(def.day(x))) : rows); // ล่าสุดอยู่บนสุด
  const source = () => newest(s.sample ? def.sample(ctx, s) : real);
  const inScope = r => (!s.cat || h.category(r.a) === s.cat) && (!s.dept || (r.a.department || '') === s.dept) && (!s.q || [r.a.asset_code, r.a.name, r.borrower, r.no, r.note, r.by].some(v => String(v || '').toLocaleLowerCase().includes(s.q.toLocaleLowerCase())));
  const inPeriod = r => { // ช่วงเวลาของรายการต้องคาบเกี่ยวกับช่วงที่เลือก
    if (!def.day || !s.fy) return true; let from = fyStart(s.fy), to = fyEnd(s.fy);
    if (s.month) { const y = s.month >= 10 ? s.fy - 544 : s.fy - 543; from = `${y}-${String(s.month).padStart(2, '0')}-01`; to = `${from.slice(0, 8)}31`; }
    return def.day(r) <= to && (def.until?.(r) || def.day(r)) >= from;
  };
  const option = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(label)}</option>`;
  const field = (k, label, options) => `<label class="ir-filter"><span>${label}</span><select data-rp-f="${k}">${options}</select></label>`;
  const paintFilters = () => {
    const rows = source(); const pool = def.pool ? def.pool(ctx, s) : rows.map(r => r.a); const now = fyOf(today()); const uniq = get => [...new Set(pool.map(get).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'th'));
    const oldest = def.day ? Math.min(now, ...rows.map(r => fyOf(def.day(r)))) : now - 4; const years = Array.from({ length: now - oldest + 1 }, (_, i) => now - i);
    const cats = uniq(h.category), depts = uniq(a => a.department);
    if (!cats.includes(s.cat)) s.cat = ''; if (!depts.includes(s.dept)) s.dept = '';
    filters.innerHTML = field('fy', 'ปีงบประมาณ', (def.noMonth ? '' : option('', 'ทุกปีงบประมาณ', s.fy)) + years.map(y => option(y, y, s.fy)).join(''))
      + (def.noMonth ? '' : field('month', 'เดือน', option('', 'ทุกเดือน', s.month) + (s.fy ? FISCAL_MONTHS.map(m => option(m, `${monthName(m - 1)} ${m >= 10 ? s.fy - 1 : s.fy}`, s.month)).join('') : '')))
      + field('cat', 'หมวดหมู่', option('', 'ทุกหมวดหมู่', s.cat) + cats.map(c => option(c, c, s.cat)).join('')) + field('dept', 'หน่วยงาน', option('', 'ทุกหน่วยงาน', s.dept) + depts.map(d => option(d, d, s.dept)).join(''))
      + `<label class="ir-filter"><span>ค้นหา</span><input type="search" data-rp-q placeholder="เลขครุภัณฑ์ ชื่อ หรือผู้บันทึก" value="${esc(s.q)}"></label>`;
    const month = filters.querySelector('[data-rp-f="month"]'); if (month) month.disabled = !s.fy;
    prettySelects(filters);
  };
  const paintBanner = () => {
    const none = !(def.real ? def.real(real) : real.length); banner.hidden = !none && !s.sample && !def.logged; banner.classList.toggle('is-sample', s.sample);
    banner.innerHTML = s.sample ? `${icon('flask-conical', 18)}<span><b>กำลังแสดงข้อมูลตัวอย่าง</b> ไม่ใช่ข้อมูลของวิทยาลัย${none ? ` เพราะ${def.empty}` : ''}</span><button type="button" class="button secondary" data-rp="sample">ดูข้อมูลจริง</button>` : `${icon('database', 18)}<span>${none ? def.empty : ''}${none && def.logged ? ' · ' : ''}${def.logged ? `ระบบเริ่มเก็บประวัติเมื่อ ${thDate(LOG_START)}` : ''}</span>${none ? '<button type="button" class="button secondary" data-rp="sample">ดูข้อมูลตัวอย่าง</button>' : ''}`;
  };
  const text = (c, r) => String((c.text ? c.text(r) : c.get(r)) ?? '') || '—';
  const paintBody = () => {
    let rows = source().filter(inPeriod).filter(inScope); if (def.prepare) rows = def.prepare(rows, ctx, s, inScope);
    const tab = def.tabs.find(t => t[0] === s.tab) || def.tabs[0]; const columns = [null, ...def.columns]; shown = s.sorter.rows(columns, rows.filter(r => tab[2](r, ctx)));
    const total = Math.max(1, Math.ceil(shown.length / s.size)); s.page = Math.min(s.page, total); const from = printing ? 0 : (s.page - 1) * s.size; const list = printing ? shown : shown.slice(from, from + s.size);
    const period = def.period ? def.period(s) : s.fy ? (s.month ? `เดือน${monthName(s.month - 1)} ${s.month >= 10 ? s.fy - 1 : s.fy}` : `ปีงบประมาณ ${s.fy}`) : 'ทุกปีงบประมาณ';
    el('.ir-scope').innerHTML = `<b>${esc(period)}</b> · ${esc([s.cat, s.dept].filter(Boolean).join(' · ') || 'ครุภัณฑ์ทั้งหมด')}`;
    const act = r => (def.hasDetail?.(r) ? `<button type="button" class="ir-hist-btn" data-rp-detail="${shown.indexOf(r)}" title="${def.detail}" aria-label="${def.detail} ${esc(r.a.asset_code || '')}">${icon('chart-column-decreasing', 17)}</button>` : !def.hasDetail && r.a.id && !r.a.sample ? `<button type="button" class="ir-hist-btn" data-rp-history="${esc(r.a.id)}" title="ดูประวัติครุภัณฑ์" aria-label="ดูประวัติครุภัณฑ์ ${esc(r.a.asset_code || '')}">${icon('file-clock', 17)}</button>` : '');
    body.innerHTML = `<div class="ir-kpis">${def.kpis(rows, ctx).map(([cls, ic, label, value, unit]) => `<div class="ir-kpi ${cls}"><i>${icon(ic, 18)}</i><div><span>${label}</span><b>${value}</b><small>${unit}</small></div></div>`).join('')}</div>
      <div class="ir-grid rp-grid">${def.charts(rows, s, h)}</div>
      <section class="panel ir-box"><div class="ir-tabs">${def.tabs.map(([k, label, test]) => `<button type="button" data-rp-tab="${k}" class="${k === tab[0] ? 'active' : ''}">${label} <small>${num(rows.filter(r => test(r, ctx)).length)}</small></button>`).join('')}${def.guide ? guideButton : ''}</div>
      <div class="ir-table-wrap"><table class="ir-table"><thead><tr><th>ลำดับ</th>${def.columns.map(c => `<th>${c.label}</th>`).join('')}<th class="rp-act"></th></tr></thead><tbody>${list.map((r, i) => `<tr><td class="ir-num">${from + i + 1}</td>${def.columns.map(c => `<td class="${c.cls || ''}">${c.tone ? pill(c.tone(r, ctx), esc(text(c, r))) : esc(text(c, r))}</td>`).join('')}<td class="rp-act">${act(r)}</td></tr>`).join('') || `<tr><td colspan="${def.columns.length + 2}" class="ir-empty">ไม่มีรายการในช่วงที่เลือก</td></tr>`}</tbody></table></div>
      <div class="rp-foot"><span>แสดง ${num(shown.length ? from + 1 : 0)}–${num(from + list.length)} จาก ${num(shown.length)} รายการ</span><div><label>แถวต่อหน้า <select data-rp-f="size">${SIZES.map(n => option(n, n, s.size)).join('')}</select></label><button type="button" data-rp-page="-1" ${s.page <= 1 ? 'disabled' : ''} aria-label="หน้าก่อนหน้า">${icon('chevron-left', 16)}</button><b>${s.page} / ${total}</b><button type="button" data-rp-page="1" ${s.page >= total ? 'disabled' : ''} aria-label="หน้าถัดไป">${icon('chevron-right', 16)}</button></div></div>
      ${def.note ? `<p class="rp-note">${esc(def.note())}</p>` : ''}</section>`;
    s.sorter.mount({ table: body.querySelector('.ir-table'), onChange: () => { s.page = 1; paintBody(); } });
    renderIcons();
  };
  const paint = () => { paintFilters(); paintBanner(); paintBody(); };
  // Pop-up แบบเดียวกันทั้งหน้า ปิดด้วยปุ่ม คลิกพื้นหลัง หรือ Esc (ปิดทีละชั้น)
  const popup = ({ ic, title, sub, html, foot = '' }) => {
    const back = document.activeElement; const pop = document.createElement('div'); pop.className = 'modal-backdrop axh-backdrop';
    pop.innerHTML = `<section class="asset-modal af axh-pop" role="dialog" aria-modal="true" aria-label="${title}"><header class="af-head axd-head"><div class="af-head-icon">${icon(ic, 22)}</div><div class="axd-head-text"><h2>${title}</h2><p>${sub}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">${icon('x', 18)}</button></header><div class="af-body irc-2">${html}</div><div class="modal-actions af-foot">${foot}<button type="button" class="button secondary" data-close>ปิด</button></div></section>`;
    const close = () => { pop.remove(); document.removeEventListener('keydown', onKey, true); back?.focus?.({ preventScroll: true }); };
    const onKey = e => { if (e.key === 'Escape' && pop === [...document.querySelectorAll('.axh-backdrop')].at(-1)) { e.stopImmediatePropagation(); close(); } };
    pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('[data-close]')) close(); else if (e.target.closest('[data-rp="guide"]')) openGuide(); }); document.addEventListener('keydown', onKey, true);
    document.body.append(pop); renderIcons(); pop.querySelector('.af-close').focus();
  };
  const openGuide = () => popup({ ic: 'book-open', title: 'คู่มือค่าเสื่อมราคา', sub: 'หลักเกณฑ์ที่ระบบใช้คำนวณ และเอกสารอ้างอิง', html: guideHtml(icon) });
  const openSchedule = r => popup({ ic: 'trending-down', title: 'ค่าเสื่อมรายปี', sub: `${esc(r.a.name || '—')} · ${esc(r.a.asset_code || '—')}`, foot: guideButton,
    html: `<dl class="rp-facts"><div><dt>ราคาทุน</dt><dd>${baht(r.cost)} บาท</dd></div><div><dt>${r.byYear ? 'เริ่มนับจากปีงบประมาณ' : 'วันที่ได้รับ'}</dt><dd>${thDate(r.got)}</dd></div><div><dt>อายุการใช้งาน</dt><dd>${r.life} ปี</dd></div><div><dt>ค่าเสื่อมต่อเดือน</dt><dd>${baht((r.cost - 1) / r.months)} บาท</dd></div></dl><div class="ir-table-wrap"><table class="ir-table"><thead><tr><th>ปีงบประมาณ</th><th>ค่าเสื่อมประจำปี</th><th>ค่าเสื่อมสะสม</th><th>มูลค่าสุทธิ</th></tr></thead><tbody>${schedule(r).map(y => `<tr class="${y.fy === s.fy ? 'rp-now' : ''}"><td class="ir-num">${y.fy}</td><td class="rp-r">${baht(y.year)}</td><td class="rp-r">${baht(y.total)}</td><td class="rp-r">${baht(y.net)}</td></tr>`).join('')}</tbody></table></div>` });
  const csv = () => {
    const safe = v => `"${String(v).replace(/^([=+@]|-(?!$))/, "'$1").replace(/"/g, '""')}"`;
    const lines = [['ลำดับ', ...def.columns.map(c => c.label)], ...shown.map((r, i) => [i + 1, ...def.columns.map(c => { const v = text(c, r); return v === '—' ? '' : v; })])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `${s.sample ? 'ตัวอย่าง-' : ''}${def.title}-${s.fy || 'ทุกปี'}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  page.addEventListener('change', async e => {
    const k = e.target.dataset?.rpF; if (!k) return; const v = e.target.value; s.page = 1;
    if (k === 'size') { s.size = Number(v); paintBody(); return; }
    s[k] = ['fy', 'month'].includes(k) && v ? Number(v) : v; if (k === 'fy' && !s.fy) s.month = '';
    if (def.noMonth) real = await def.load(ctx, s);
    if (k === 'fy') paint(); else paintBody();
  });
  page.addEventListener('input', e => { if (e.target.dataset?.rpQ === undefined) return; s.q = e.target.value.trim(); s.page = 1; paintBody(); });
  page.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.reportGo) go(d.reportGo);
    else if (d.rpTab) { s.tab = d.rpTab; s.page = 1; paintBody(); }
    else if (d.rpPage) { s.page += Number(d.rpPage); paintBody(); }
    else if (d.rpDetail) openSchedule(shown[d.rpDetail]);
    else if (d.rpHistory) openHistory(assets.find(a => String(a.id) === d.rpHistory));
    else if (d.rp === 'sample') { s.sample = !s.sample; s.page = 1; paint(); }
    else if (d.rp === 'guide') openGuide();
    else if (d.rp === 'csv') csv();
    else if (d.rp === 'print') { printing = true; paintBody(); window.addEventListener('afterprint', () => { printing = false; if (page.isConnected) paintBody(); }, { once: true }); printLandscape(); }
  });
  // คำอธิบายเมื่อชี้หรือโฟกัสที่กราฟ
  const tip = document.createElement('div'); tip.className = 'rp-tip'; tip.hidden = true; page.append(tip);
  const showTip = e => { const t = e.target.closest?.('[data-tip]'); tip.hidden = !t; if (!t) return; tip.textContent = t.dataset.tip; const zoom = Number(getComputedStyle(document.documentElement).zoom) || 1; const r = t.getBoundingClientRect(); const x = e.clientX || r.left + r.width / 2; tip.style.left = `${Math.min(x, innerWidth - 170) / zoom}px`; tip.style.top = `${(e.clientY ? e.clientY : r.top) / zoom - 12}px`; };
  page.addEventListener('pointermove', showTip); page.addEventListener('focusin', showTip); page.addEventListener('pointerleave', () => { tip.hidden = true; }); page.addEventListener('focusout', () => { tip.hidden = true; });

  renderIcons();
  try { real = await def.load(ctx, s); } catch (error) { if (my === token) { body.innerHTML = `<div class="empty-module">${icon('circle-alert', 26)}<strong>โหลดรายงานไม่ได้</strong><span>${esc(error.message || '')}</span></div>`; renderIcons(); } return; }
  if (my !== token || !page.isConnected) return;
  paint();
}
