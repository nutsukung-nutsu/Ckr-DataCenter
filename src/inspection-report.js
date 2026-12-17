// รายงานตรวจสอบครุภัณฑ์ รายเดือน / ประจำปี (ปีงบประมาณ 1 ต.ค. – 30 ก.ย.)
// Data: it_asset_history rows with action = 'inspect' (written by record_asset_inspection).
import './inspection-report.css';

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const FY_MONTHS = [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]; // ต.ค. → ก.ย.

const state = { mode: 'month', month: null, fy: null, filter: 'all', cache: new Map() };

function bkk(d) { // Date → {y, m, d, hh, mm} in Asia/Bangkok
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month - 1, d: +p.day, hh: p.hour, mm: p.minute };
}
const fyOf = t => (t.m >= 9 ? t.y + 1 : t.y); // ค.ศ. fiscal year
const thDate = d => { const t = bkk(d); return `${t.d} ${SHORT[t.m]} ${t.y + 543}`; };
const thDateTime = d => { const t = bkk(d); return `${t.d} ${SHORT[t.m]} ${t.y + 543} · ${t.hh}:${t.mm} น.`; };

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

function detailTable(rows, results, esc, compact) {
  return `<div class="ir-table-wrap"><table class="ir-table"><thead><tr><th>ลำดับ</th><th>เลขครุภัณฑ์</th><th>รายการ</th><th>สถานที่</th><th>ผลการตรวจสอบ</th><th>วันที่ตรวจ</th><th>ผู้ตรวจ</th>${state.mode === 'year' ? '<th>จำนวนครั้ง</th>' : ''}<th>หมายเหตุ</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td class="ir-code">${esc(r.a.asset_code || '—')}</td><td>${esc(r.a.name || '—')}</td><td>${esc(r.a.location || '—')}</td><td>${resultPill(results, esc, r.last?.changes?.result)}</td><td>${r.last ? (compact ? thDate(r.last.changed_at) : thDateTime(r.last.changed_at)) : '—'}</td><td>${esc(r.last?.changed_by_name || '—')}</td>${state.mode === 'year' ? `<td class="ir-num">${r.list.length}</td>` : ''}<td class="ir-note">${esc(r.last?.changes?.note || '')}</td></tr>`).join('') || `<tr><td colspan="9" class="ir-empty">ไม่มีรายการ</td></tr>`}</tbody></table></div>`;
}

// ---------- Layout A: dashboard-style report ----------
function layoutA(rows, s, results, icon, esc) {
  const card = (cls, ic, label, value, sub) => `<div class="ir-kpi ${cls}"><i>${icon(ic, 18)}</i><div><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const max = Math.max(1, ...s.list.map(([, n]) => n));
  const tabs = [['all', 'ทั้งหมด', s.total], ['done', 'ตรวจแล้ว', s.done], ['todo', 'ยังไม่ตรวจ', s.todo], ['problem', 'พบปัญหา', s.problems]];
  return `<div class="ir-kpis">${card('k-all', 'boxes', 'ครุภัณฑ์ทั้งหมด', s.total, 'รายการ')}${card('k-done', 'clipboard-check', 'ตรวจแล้ว', s.done, `${s.pct}% ของทั้งหมด`)}${card('k-todo', 'clock-alert', 'ยังไม่ได้ตรวจ', s.todo, 'รายการ')}${card('k-bad', 'triangle-alert', 'พบปัญหา', s.problems, 'ชำรุด / ซ่อม / รอจำหน่าย')}</div>
  <div class="ir-grid"><section class="panel ir-box"><h3>ความคืบหน้าการตรวจ</h3><div class="ir-progress"><i style="width:${s.pct}%"></i></div><p class="ir-progress-text"><b>${s.done}</b> จาก ${s.total} รายการ (${s.pct}%)</p></section>
  <section class="panel ir-box"><h3>สรุปผลการตรวจสอบ</h3>${s.list.length ? s.list.map(([r, n]) => `<div class="ir-bar"><span>${esc(r)}</span><div><i class="${tone(results, r)}" style="width:${n * 100 / max}%"></i></div><b>${n}</b></div>`).join('') : '<p class="ir-muted">ยังไม่มีการตรวจในช่วงนี้</p>'}</section></div>
  <section class="panel ir-box"><div class="ir-tabs">${tabs.map(([k, l, n]) => `<button type="button" data-ir-filter="${k}" class="${state.filter === k ? 'active' : ''}">${l} <small>${n}</small></button>`).join('')}</div>${detailTable(filterRows(rows, results), results, esc)}</section>`;
}

// ---------- Layout B: printable document ----------
function layoutB(rows, s, results, icon, esc) {
  return `<div class="ir-paper"><div class="ir-doc-head"><img src="/ckr-logo.jpg" alt="" /><div><h2>รายงานผลการตรวจสอบครุภัณฑ์${state.mode === 'month' ? 'ประจำเดือน' : 'ประจำปี'}</h2><p>งานเทคโนโลยีสารสนเทศ วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</p><p><b>${periodLabel()}</b></p></div></div>
  <table class="ir-sum"><thead><tr><th>ผลการตรวจสอบ</th><th>จำนวน (รายการ)</th><th>ร้อยละ</th></tr></thead><tbody>${s.list.map(([r, n]) => `<tr><td>${esc(r)}</td><td>${n}</td><td>${(n * 100 / Math.max(1, s.total)).toFixed(1)}</td></tr>`).join('')}<tr><td>ยังไม่ได้ตรวจ</td><td>${s.todo}</td><td>${(s.todo * 100 / Math.max(1, s.total)).toFixed(1)}</td></tr><tr class="ir-sum-total"><td>รวม</td><td>${s.total}</td><td>100.0</td></tr></tbody></table>
  <h3 class="ir-doc-h3">รายละเอียดการตรวจสอบ</h3>${detailTable(rows, results, esc, true)}
  <div class="ir-sign"><div><span>ลงชื่อ ........................................ ผู้ตรวจสอบ</span><span>( ........................................ )</span><span>วันที่ ........ / ........ / ........</span></div><div><span>ลงชื่อ ........................................ ผู้รับรอง</span><span>( ........................................ )</span><span>วันที่ ........ / ........ / ........</span></div></div></div>`;
}

// ---------- Layout C: by location (month) / 12-month matrix (year) ----------
function layoutC(rows, s, results, icon, esc) {
  if (state.mode === 'year') {
    const head = FY_MONTHS.map(m => `<th>${SHORT[m]}</th>`).join('');
    const body = rows.map(r => { const cells = FY_MONTHS.map(m => { const hit = r.list.find(x => bkk(x.changed_at).m === m); return `<td>${hit ? `<span class="ir-dot ${tone(results, hit.changes?.result)}" title="${esc(hit.changes?.result || '')} · ${thDate(hit.changed_at)}"></span>` : '<span class="ir-dot is-none"></span>'}</td>`; }).join(''); return `<tr><td class="ir-code">${esc(r.a.asset_code || '—')}</td><td class="ir-name">${esc(r.a.name || '—')}</td>${cells}<td class="ir-num">${r.list.length}/12</td></tr>`; }).join('');
    const legend = results.map(([n, t]) => `<span><i class="ir-dot ${t}"></i>${esc(n)}</span>`).join('') + '<span><i class="ir-dot is-none"></i>ยังไม่ตรวจ</span>';
    return `<section class="panel ir-box"><h3>ตารางการตรวจรายเดือน ${periodLabel()}</h3><div class="ir-legend">${legend}</div><div class="ir-table-wrap"><table class="ir-table ir-matrix"><thead><tr><th>เลขครุภัณฑ์</th><th>รายการ</th>${head}<th>ตรวจแล้ว</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
  }
  const groups = new Map();
  rows.forEach(r => { const k = [r.a.building, r.a.location].filter(Boolean).join(' · ') || 'ไม่ระบุสถานที่'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  return `<div class="ir-loc-grid">${[...groups.entries()].sort((x, y) => x[0].localeCompare(y[0], 'th')).map(([k, list]) => { const done = list.filter(r => r.last).length; const pct = Math.round(done * 100 / list.length); return `<section class="panel ir-loc"><header><div><b>${icon('map-pin', 15)} ${esc(k)}</b><small>ตรวจแล้ว ${done}/${list.length}</small></div><span class="ir-loc-pct ${pct === 100 ? 'full' : ''}">${pct}%</span></header><div class="ir-progress thin"><i style="width:${pct}%"></i></div><ul>${list.map(r => `<li><span><b>${esc(r.a.asset_code || '—')}</b> ${esc(r.a.name || '')}</span>${resultPill(results, esc, r.last?.changes?.result)}</li>`).join('')}</ul></section>`; }).join('')}</div>`;
}

function toCsv(rows) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['ลำดับ', 'เลขครุภัณฑ์', 'รายการ', 'สถานที่', 'ผลการตรวจสอบ', 'วันที่ตรวจ', 'ผู้ตรวจ', 'จำนวนครั้ง', 'หมายเหตุ'];
  return '\ufeff' + [head, ...rows.map((r, i) => [i + 1, r.a.asset_code, r.a.name, r.a.location, r.last?.changes?.result || 'ยังไม่ตรวจ', r.last ? thDateTime(r.last.changed_at) : '', r.last?.changed_by_name || '', r.list.length, r.last?.changes?.note || ''])].map(l => l.map(q).join(',')).join('\r\n');
}

export async function renderInspectionReport({ content, supabase, assets, results, icon, renderIcons, escapeHtml: esc, toast, mode, layout = 'a' }) {
  const now = bkk(new Date());
  if (!state.month) state.month = [now.y, now.m];
  if (!state.fy) state.fy = fyOf(now);
  if (mode) state.mode = mode;
  content.innerHTML = `<div class="page-heading ir-heading"><div><h1>รายงานตรวจสอบครุภัณฑ์</h1><p>สรุปผลการตรวจสอบจากที่บันทึกในหน้าข้อมูลครุภัณฑ์</p></div><div class="heading-actions"><button class="button secondary" id="ir-csv">${icon('file-down', 16)} ส่งออก CSV</button><button class="button primary" id="ir-print">${icon('printer', 16)} พิมพ์ / PDF</button></div></div>
  <div class="ir-bar-top"><div class="ir-mode">${[['month', 'รายเดือน'], ['year', 'ประจำปี']].map(([k, l]) => `<button type="button" data-ir-mode="${k}" class="${state.mode === k ? 'active' : ''}">${l}</button>`).join('')}</div>${periodPicker(esc)}<span class="ir-period-label">${periodLabel()}</span></div><div id="ir-body" class="ir-body ir-layout-${layout}"><div class="ir-loading">กำลังโหลดข้อมูล…</div></div>`;
  renderIcons();
  const rerender = () => renderInspectionReport({ content, supabase, assets, results, icon, renderIcons, escapeHtml: esc, toast, layout });
  content.querySelectorAll('[data-ir-mode]').forEach(b => b.onclick = () => { state.mode = b.dataset.irMode; state.filter = 'all'; rerender(); });
  content.querySelector('#ir-period').onchange = e => { if (state.mode === 'month') state.month = e.target.value.split('-').map(Number); else state.fy = Number(e.target.value); rerender(); };
  let rows;
  try { rows = buildRows(assets, await loadInspections(supabase, assets, results)); }
  catch (err) { content.querySelector('#ir-body').innerHTML = `<div class="empty-module">${icon('circle-alert', 26)}<strong>โหลดข้อมูลการตรวจสอบไม่ได้</strong><span>${esc(err.message || '')}</span></div>`; renderIcons(); return; }
  const s = summary(rows, results);
  const body = content.querySelector('#ir-body');
  const paint = () => { body.innerHTML = (layout === 'b' ? layoutB : layout === 'c' ? layoutC : layoutA)(rows, s, results, icon, esc); renderIcons();
    body.querySelectorAll('[data-ir-filter]').forEach(b => b.onclick = () => { state.filter = b.dataset.irFilter; paint(); }); };
  paint();
  content.querySelector('#ir-print').onclick = () => window.print();
  content.querySelector('#ir-csv').onclick = () => { const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' })); const link = Object.assign(document.createElement('a'), { href: url, download: `รายงานตรวจสอบครุภัณฑ์-${periodLabel().replace(/\s+/g, '-')}.csv` }); link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
}
