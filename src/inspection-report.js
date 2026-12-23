// รายงานตรวจสอบครุภัณฑ์ รายเดือน / ประจำปี (ปีงบประมาณ 1 ต.ค. – 30 ก.ย.)
// Data: it_asset_history rows with action = 'inspect' (written by record_asset_inspection).
import { columnFilter } from './column-filter.js';
import './inspection-report.css';

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

const state = { mode: 'month', month: null, fy: null, filter: 'all', dept: '', loc: '', cat: '', type: '', year: '', cache: new Map() };

function bkk(d) { // Date → {y, m, d, hh, mm} in Asia/Bangkok
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month - 1, d: +p.day, hh: p.hour, mm: p.minute };
}
const reportFilter = columnFilter(); // ตัวกรองที่หัวคอลัมน์
const reportColumns = () => [null, { label: 'เลขครุภัณฑ์', get: r => r.a.asset_code }, { label: 'รายการ', get: r => r.a.name }, { label: 'หน่วยงาน', get: r => r.a.department }, { label: 'สถานที่', get: r => r.a.location }, { label: 'ผลการตรวจสอบ', get: r => r.last?.changes?.result || (r.last ? '' : 'ยังไม่ตรวจ') }, { label: 'วันที่ตรวจ', date: r => r.last?.changed_at }, { label: 'ผู้ตรวจ', get: r => r.last?.changed_by_name }, ...(state.mode === 'year' ? [{ label: 'จำนวนครั้ง', get: r => r.list.length }] : []), { label: 'หมายเหตุ', get: r => r.last?.changes?.note }];
const fyOf = t => (t.m >= 9 ? t.y + 1 : t.y); // ค.ศ. fiscal year
const thDate = d => { const t = bkk(d); return `${t.d} ${SHORT[t.m]} ${t.y + 543}`; };
const thDateTime = d => { const t = bkk(d); return `${t.d} ${SHORT[t.m]} ${t.y + 543} · เวลา ${t.hh}:${t.mm} น.`; };

function periodRange() {
  if (state.mode === 'month') { const [y, m] = state.month; return [new Date(Date.UTC(y, m, 1) - 7 * 3600e3), new Date(Date.UTC(y, m + 1, 1) - 7 * 3600e3)]; }
  return [new Date(Date.UTC(state.fy - 1, 9, 1) - 7 * 3600e3), new Date(Date.UTC(state.fy, 9, 1) - 7 * 3600e3)];
}
const periodLabel = () => state.mode === 'month' ? `ประจำเดือน${MONTHS[state.month[1]]} ${state.month[0] + 543}` : `ประจำปีงบประมาณ ${state.fy + 543}`;

function demoInspections(assets, results) {
  const out = []; const now = new Date();
  assets.forEach((a, i) => {
    for (let back = 0; back < 14; back++) {
      if ((i * 7 + back * 3) % 5 === 0) continue; // some months skipped
      const t = bkk(now); const mDate = new Date(Date.UTC(t.y, t.m - back, 3 + ((i * 5 + back) % 20), 2 + (i % 6), (i * 13) % 60));
      if (mDate > now) continue;
      const r = (i + back) % 11 === 0 ? 'ชำรุด' : (i + back) % 13 === 0 ? 'ซ่อมบำรุง' : a.status && results.some(([n]) => n === a.status) ? a.status : 'กำลังใช้งาน';
      out.push({ asset_id: a.id, changed_at: mDate.toISOString(), changed_by_name: i % 2 ? 'นายอภิสิทธิ์ สุทธิศาล' : 'เจ้าหน้าที่ไอที ตัวอย่าง', changes: { result: r, note: r === 'ชำรุด' ? 'เปิดไม่ติด ส่งตรวจเช็ก' : (i + back) % 4 === 0 ? 'ทำความสะอาดแล้ว' : null, checks: {} } });
    }
  });
  return out;
}

async function loadInspections(supabase, assets, results) {
  const [from, to] = periodRange(); const key = from.toISOString();
  if (state.cache.has(key)) return state.cache.get(key);
  let rows;
  if (!supabase) rows = demoInspections(assets, results).filter(r => new Date(r.changed_at) >= from && new Date(r.changed_at) < to);
  else {
    rows = []; let page = 0;
    while (true) {
      const { data, error } = await supabase.from('it_asset_history').select('asset_id,changed_at,changed_by_name,changes').eq('action', 'inspect').gte('changed_at', from.toISOString()).lt('changed_at', to.toISOString()).order('changed_at', { ascending: false }).range(page * 1000, page * 1000 + 999);
      if (error) throw error;
      rows.push(...(data || [])); if (!data || data.length < 1000) break; page++;
    }
  }
  state.cache.set(key, rows); return rows;
}

function buildRows(assets, inspections) {
  const byAsset = new Map();
  inspections.forEach(r => { const k = String(r.asset_id); if (!byAsset.has(k)) byAsset.set(k, []); byAsset.get(k).push(r); });
  return assets.map(a => { const list = (byAsset.get(String(a.id)) || []).sort((x, y) => new Date(y.changed_at) - new Date(x.changed_at)); return { a, list, last: list[0] || null }; });
}

function summary(rows, results) {
  const done = rows.filter(r => r.last).length;
  const byResult = new Map();
  rows.forEach(r => { if (r.last) { const k = r.last.changes?.result || '—'; byResult.set(k, (byResult.get(k) || 0) + 1); } });
  const order = results.map(([n]) => n);
  const list = [...byResult.entries()].sort((x, y) => (order.indexOf(x[0]) + 1 || 99) - (order.indexOf(y[0]) + 1 || 99));
  const problems = rows.filter(r => r.last && ['is-bad', 'is-warn'].includes(tone(results, r.last.changes?.result))).length;
  return { total: rows.length, done, todo: rows.length - done, pct: rows.length ? Math.round(done * 100 / rows.length) : 0, list, problems };
}
const tone = (results, r) => (results.find(([n]) => n === r) || [, 'is-other'])[1];

function periodPicker(esc) {
  const now = bkk(new Date());
  if (state.mode === 'month') {
    const opts = []; for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(now.y, now.m - i, 1)); opts.push([d.getUTCFullYear(), d.getUTCMonth()]); }
    return `<select id="ir-period" class="ir-select" aria-label="เลือกเดือน">${opts.map(([y, m]) => `<option value="${y}-${m}" ${state.month[0] === y && state.month[1] === m ? 'selected' : ''}>${MONTHS[m]} ${y + 543}</option>`).join('')}</select>`;
  }
  const cur = fyOf(now); const years = [cur, cur - 1, cur - 2, cur - 3];
  return `<select id="ir-period" class="ir-select" aria-label="เลือกปีงบประมาณ">${years.map(y => `<option value="${y}" ${state.fy === y ? 'selected' : ''}>ปีงบประมาณ ${y + 543}</option>`).join('')}</select>`;
}

function filterRows(rows, results) {
  if (state.filter === 'done') return rows.filter(r => r.last);
  if (state.filter === 'todo') return rows.filter(r => !r.last);
  if (state.filter === 'problem') return rows.filter(r => r.last && ['is-bad', 'is-warn'].includes(tone(results, r.last.changes?.result)));
  return rows;
}

function resultPill(results, esc, r) { return r ? `<span class="ir-pill ${tone(results, r)}">${esc(r)}</span>` : '<span class="ir-pill is-none">ยังไม่ตรวจ</span>'; }

function detailTable(rows, results, esc, compact, hist) {
  return `<div class="ir-table-wrap"><table class="ir-table"><thead><tr><th>ลำดับ</th><th>เลขครุภัณฑ์</th><th>รายการ</th><th>หน่วยงาน</th><th>สถานที่</th><th>ผลการตรวจสอบ</th><th>วันที่ตรวจ</th><th>ผู้ตรวจ</th>${state.mode === 'year' ? '<th>จำนวนครั้ง</th>' : ''}<th>หมายเหตุ</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td class="ir-code">${esc(r.a.asset_code || '—')}</td><td>${esc(r.a.name || '—')}</td><td>${esc(r.a.department || '—')}</td><td>${esc(r.a.location || '—')}</td><td>${resultPill(results, esc, r.last?.changes?.result)}</td><td>${r.last ? (compact ? thDate(r.last.changed_at) : thDateTime(r.last.changed_at)) : '—'}</td><td>${esc(r.last?.changed_by_name || '—')}</td>${state.mode === 'year' ? `<td class="ir-num">${r.list.length}</td>` : ''}<td class="ir-note"><div class="ir-note-cell"><span>${esc(r.last?.changes?.note || '')}</span>${hist ? `<button type="button" class="ir-hist-btn" data-ir-history="${esc(String(r.a.id))}" title="ดูประวัติการบันทึกข้อมูล" aria-label="ดูประวัติการบันทึกข้อมูล ${esc(r.a.asset_code || '')}">${hist}</button>` : ''}</div></td></tr>`).join('') || `<tr><td colspan="10" class="ir-empty">ไม่มีรายการ</td></tr>`}</tbody></table></div>`;
}

// ---------- Layout A: dashboard-style report ----------
function layoutA(rows, s, results, icon, esc, hist) {
  const card = (cls, ic, label, value, sub) => `<div class="ir-kpi ${cls}"><i>${icon(ic, 18)}</i><div><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const max = Math.max(1, ...s.list.map(([, n]) => n));
  const tabs = [['all', 'ทั้งหมด', s.total], ['done', 'ตรวจแล้ว', s.done], ['todo', 'ยังไม่ตรวจ', s.todo], ['problem', 'พบปัญหา', s.problems]];
  return `<div class="ir-kpis">${card('k-all', 'boxes', 'ครุภัณฑ์ทั้งหมด', s.total, 'รายการ')}${card('k-done', 'clipboard-check', 'ตรวจแล้ว', s.done, `${s.pct}% ของทั้งหมด`)}${card('k-todo', 'clock-alert', 'ยังไม่ได้ตรวจ', s.todo, 'รายการ')}${card('k-bad', 'triangle-alert', 'พบปัญหา', s.problems, 'ชำรุด / ซ่อม / รอจำหน่าย')}</div>
  <div class="ir-grid"><section class="panel ir-box ir-prog-box"><h3>${icon('gauge', 16)} ความคืบหน้าการตรวจ</h3><div class="ir-prog"><div class="ir-ring" style="--p:${s.pct}"><div><b>${s.pct}%</b><small>ตรวจแล้ว</small></div></div><div class="ir-prog-side"><p class="ir-progress-text"><b>${s.done}</b> จาก ${s.total} รายการ</p><div class="ir-stack">${s.list.map(([r, n]) => `<i class="${tone(results, r)}" style="flex:${n}" title="${esc(r)} ${n}"></i>`).join('')}${s.todo ? `<i class="is-none" style="flex:${s.todo}" title="ยังไม่ตรวจ ${s.todo}"></i>` : ''}</div><div class="ir-stack-legend">${s.list.map(([r, n]) => `<span><i class="${tone(results, r)}"></i>${esc(r)} ${n}</span>`).join('')}<span><i class="is-none"></i>ยังไม่ตรวจ ${s.todo}</span></div></div></div></section>
  <section class="panel ir-box"><h3>${icon('chart-bar', 16)} สรุปผลการตรวจสอบ</h3>${s.list.length ? s.list.map(([r, n]) => `<div class="ir-bar"><span><i class="ir-swatch ${tone(results, r)}"></i>${esc(r)}</span><div><i class="${tone(results, r)}" style="width:${n * 100 / max}%"></i></div><b>${n}</b></div>`).join('') : `<div class="ir-empty-state">${icon('clipboard-list', 34)}<b>ยังไม่มีการตรวจในช่วงนี้</b><span>เปิดข้อมูลครุภัณฑ์ แล้วกด "บันทึกการตรวจสอบ" เพื่อเริ่มตรวจ</span></div>`}</section></div>
  <section class="panel ir-box"><div class="ir-tabs">${tabs.map(([k, l, n]) => `<button type="button" data-ir-filter="${k}" class="${state.filter === k ? 'active' : ''}">${l} <small>${n}</small></button>`).join('')}</div>${detailTable(reportFilter.rows(reportColumns(), filterRows(rows, results)), results, esc, false, hist)}</section>`;
}

function toCsv(rows) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['ลำดับ', 'เลขครุภัณฑ์', 'รายการ', 'หน่วยงาน', 'สถานที่', 'ผลการตรวจสอบ', 'วันที่ตรวจ', 'ผู้ตรวจ', 'จำนวนครั้ง', 'หมายเหตุ'];
  return '\ufeff' + [head, ...rows.map((r, i) => [i + 1, r.a.asset_code, r.a.name, r.a.department, r.a.location, r.last?.changes?.result || 'ยังไม่ตรวจ', r.last ? thDateTime(r.last.changed_at) : '', r.last?.changed_by_name || '', r.list.length, r.last?.changes?.note || ''])].map(l => l.map(q).join(',')).join('\r\n');
}

export async function renderInspectionReport({ content, supabase, assets: allAssets, results, icon, renderIcons, escapeHtml: esc, openHistory, mode }) {
  const now = bkk(new Date());
  if (!state.month) state.month = [now.y, now.m];
  if (!state.fy) state.fy = fyOf(now);
  if (mode) state.mode = mode;
  const catKey = v => String(v || '').trim().replace(/^ครุภัณฑ์/, '').replace(/\.+$/, '');
  const FILTERS = [['year', 'fiscal_year', 'ปีงบประมาณ', 'ทุกปีงบประมาณ'], ['cat', 'category', 'หมวดหมู่', 'ทุกหมวดหมู่'], ['type', 'asset_type', 'ประเภท', 'ทุกประเภท'], ['dept', 'department', 'หน่วยงาน', 'ทุกหน่วยงาน'], ['loc', 'location', 'สถานที่ใช้งาน/จัดเก็บ', 'ทุกสถานที่']];
  const val = (a, key) => key === 'category' ? catKey(a.category) : String(a[key] || '').trim();
  const matches = (a, skip) => FILTERS.every(([k, key]) => k === skip || !state[k] || val(a, key) === state[k]);
  const sortVals = (k, list) => list.sort((x, y) => k === 'year' ? Number(y) - Number(x) || y.localeCompare(x, 'th') : x.localeCompare(y, 'th'));
  const scopeLabel = () => FILTERS.map(([k]) => state[k] && (k === 'cat' ? 'ครุภัณฑ์' + state[k] : k === 'year' ? 'ครุภัณฑ์ปีงบประมาณ ' + state[k] : state[k])).filter(Boolean).join(' · ');
  const sel = (k, label, all, list, cur) => `<label class="ir-filter"><span>${label}</span><select id="ir-f-${k}" data-ir-f="${k}" class="ir-select"><option value="">${all}</option>${list.map(v => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(k === 'cat' ? 'ครุภัณฑ์' + v : v)}</option>`).join('')}</select></label>`;

  // Shell is drawn once; later changes repaint only the parts that changed.
  content.innerHTML = `<div class="ir-page"><div class="page-heading ir-heading"><div><h1>รายงานตรวจสอบครุภัณฑ์</h1><p>สรุปผลการตรวจสอบจากที่บันทึกในหน้าข้อมูลครุภัณฑ์</p></div><div class="heading-actions"><button class="button secondary" id="ir-csv">${icon('file-down', 16)} ส่งออก CSV</button><button class="button primary" id="ir-print">${icon('printer', 16)} พิมพ์ / PDF</button></div></div>
  <div class="ir-bar-top" id="ir-top"></div><div class="ir-filters" id="ir-filters"></div><p class="ir-scope" id="ir-scope"></p><div id="ir-body" class="ir-body ir-layout-a irc-2"><div class="ir-loading">กำลังโหลดข้อมูล…</div></div></div>`;
  const page = content.querySelector('.ir-page');
  const top = page.querySelector('#ir-top'), filters = page.querySelector('#ir-filters'), scope = page.querySelector('#ir-scope'), body = page.querySelector('#ir-body');
  let rows = [], s = null, token = 0, hasBody = false;

  const paintTop = () => { top.innerHTML = `<div class="ir-mode">${[['month', 'รายเดือน'], ['year', 'ประจำปี']].map(([k, l]) => `<button type="button" data-ir-mode="${k}" class="${state.mode === k ? 'active' : ''}">${l}</button>`).join('')}</div>${periodPicker(esc)}`; };
  const paintFilters = () => {
    const focused = document.activeElement?.dataset?.irF;
    const anyFilter = FILTERS.some(([k]) => state[k]);
    filters.innerHTML = FILTERS.map(([k, key, label, all]) => {
      const list = sortVals(k, [...new Set(allAssets.filter(a => matches(a, k)).map(a => val(a, key)).filter(Boolean))]);
      if (state[k] && !list.includes(state[k])) list.push(state[k]);
      return sel(k, label, all, list, state[k]);
    }).join('') + (anyFilter ? `<button type="button" class="ir-clear" id="ir-clear">${icon('x', 14)} ล้างตัวกรอง</button>` : '');
    scope.innerHTML = `<b>${esc(periodLabel())}</b> · ${esc(scopeLabel() || 'ครุภัณฑ์ทั้งหมด')}`;
    if (focused) filters.querySelector(`[data-ir-f="${focused}"]`)?.focus({ preventScroll: true });
  };
  const paintBody = () => { body.innerHTML = layoutA(rows, s, results, icon, esc, openHistory ? icon('file-clock', 17) : ''); reportFilter.mount({ table: body.querySelector('.ir-table'), onChange: () => { paintBody(); renderIcons(); } }); hasBody = true; };
  const refresh = async () => {
    const my = ++token;
    paintFilters();
    if (!state.cache.has(periodRange()[0].toISOString()) && hasBody) body.classList.add('is-busy');
    let inspections;
    try { inspections = await loadInspections(supabase, allAssets, results); }
    catch (err) { if (my !== token) return; body.classList.remove('is-busy'); hasBody = false; body.innerHTML = `<div class="empty-module">${icon('circle-alert', 26)}<strong>โหลดข้อมูลการตรวจสอบไม่ได้</strong><span>${esc(err.message || '')}</span></div>`; renderIcons(); return; }
    if (my !== token) return;
    rows = buildRows(allAssets.filter(a => matches(a)), inspections);
    s = summary(rows, results);
    const y = window.scrollY;
    paintBody();
    body.classList.remove('is-busy');
    renderIcons();
    window.scrollTo(0, y);
  };

  page.addEventListener('change', e => {
    const k = e.target.dataset?.irF;
    if (k) { state[k] = e.target.value; state.filter = 'all'; refresh(); return; }
    if (e.target.id === 'ir-period') { if (state.mode === 'month') state.month = e.target.value.split('-').map(Number); else state.fy = Number(e.target.value); refresh(); }
  });
  page.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.irHistory) { const a = allAssets.find(x => String(x.id) === t.dataset.irHistory); if (a) openHistory?.(a); }
    else if (t.id === 'ir-clear') { FILTERS.forEach(([k]) => { state[k] = ''; }); state.filter = 'all'; refresh(); }
    else if (t.dataset.irMode && t.dataset.irMode !== state.mode) { state.mode = t.dataset.irMode; state.filter = 'all'; paintTop(); refresh(); }
    else if (t.dataset.irFilter) { state.filter = t.dataset.irFilter; paintBody(); renderIcons(); }
    else if (t.id === 'ir-print') window.print();
    else if (t.id === 'ir-csv') { const url = URL.createObjectURL(new Blob([toCsv(reportFilter.rows(reportColumns(), rows))], { type: 'text/csv;charset=utf-8' })); const link = Object.assign(document.createElement('a'), { href: url, download: `รายงานตรวจสอบครุภัณฑ์-${[periodLabel(), scopeLabel()].filter(Boolean).join('-').replace(/[\s·/]+/g, '-')}.csv` }); link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  });
  paintTop();
  renderIcons();
  await refresh();
}
