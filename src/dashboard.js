// Dashboard overview: compact KPI strip + chart grid + latest assets table.
import './dashboard.css';

const CAT_COLORS = ['#1595a2', '#35b77d', '#7c6ee6', '#f0a23b', '#5d7f8c', '#e0564a'];
const TONE_COLORS = { mint: '#2fb37a', blue: '#2b8fd6', violet: '#7c6ee6', amber: '#e5a23a', orange: '#e8743b', slate: '#6c8590' };
const pct = (n, total) => (total ? Math.round(n / total * 100) : 0);

function donut(items, total, size = 150, stroke = 22) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total ? items.filter(i => i.count).map(item => {
    const len = item.count / total * c;
    const arc = `<circle r="${r}" cx="${size / 2}" cy="${size / 2}" fill="none" stroke="${item.color}" stroke-width="${stroke}" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}" />`;
    offset += len;
    return arc;
  }).join('') : '';
  return `<svg class="dv-donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><g transform="rotate(-90 ${size / 2} ${size / 2})"><circle r="${r}" cx="${size / 2}" cy="${size / 2}" fill="none" stroke="#e4eef0" stroke-width="${stroke}" />${arcs}</g></svg>`;
}

function yearColumns(years, emptyText = 'ยังไม่มีวันที่จัดซื้อสำหรับสรุป') {
  if (!years.length) return `<div class="dv-empty">${emptyText}</div>`;
  const max = Math.max(1, ...years.map(y => y.count));
  return `<div class="dv-years">${years.map(y => `<div class="dv-year ${y.active ? 'active' : ''}"><span class="dv-year-count">${y.count}</span><div class="dv-year-track"><i style="height:${Math.max(y.count ? 6 : 0, y.count / max * 100)}%${y.color ? `;background:${y.color}` : ''}"></i></div><span class="dv-year-label">${y.label ?? y.year}</span></div>`).join('')}</div>`;
}

function niceStep(max) {
  const raw = Math.max(1, max) / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow);
}

// Monotone cubic path (Fritsch–Carlson) so the curve never dips below zero between points.
function smoothPath(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0].x},${pts[0].y}` : '';
  const n = pts.length;
  const d = pts.slice(0, -1).map((p, i) => (pts[i + 1].y - p.y) / (pts[i + 1].x - p.x));
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i]; const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let path = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const dx = (pts[i + 1].x - pts[i].x) / 3;
    path += ` C${pts[i].x + dx},${pts[i].y + m[i] * dx} ${pts[i + 1].x - dx},${pts[i + 1].y - m[i + 1] * dx} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return path;
}

function yearLineChart(years, emptyText = 'ยังไม่มีวันที่จัดซื้อสำหรับสรุป') {
  if (!years.length) return `<div class="dv-empty">${emptyText}</div>`;
  const W = 640, H = 280, L = 44, R = 20, T = 16, B = 34;
  const step = niceStep(Math.max(...years.map(y => y.count)));
  const top = Math.max(step, Math.ceil(Math.max(...years.map(y => y.count)) / step) * step);
  const x = i => L + (years.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (years.length - 1));
  const y = v => T + (H - T - B) * (1 - v / top);
  const pts = years.map((item, i) => ({ x: +x(i).toFixed(1), y: +y(item.count).toFixed(1), item }));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const grid = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="lc-grid"/><text x="${L - 8}" y="${y(v) + 4}" class="lc-ytick">${v}</text>`).join('')
    + pts.map(p => `<line x1="${p.x}" x2="${p.x}" y1="${T}" y2="${H - B}" class="lc-grid"/><text x="${p.x}" y="${H - B + 20}" class="lc-xtick ${p.item.active ? 'active' : ''}">${p.item.year}</text>`).join('');
  const curve = smoothPath(pts);
  const area = `${curve} L${pts[pts.length - 1].x},${H - B} L${pts[0].x},${H - B} Z`;
  const dots = pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="${p.item.active ? 6 : 4.5}" class="lc-dot ${p.item.active ? 'active' : ''}"><title>ปีงบประมาณ ${p.item.year}: ${p.item.count} รายการ</title></circle>`).join('');
  return `<div class="lc-legend"><i></i>จำนวนครุภัณฑ์</div><svg class="lc" viewBox="0 0 ${W} ${H}" role="img" aria-label="จำนวนครุภัณฑ์แยกรายปีงบประมาณ">${grid}<path d="${area}" class="lc-area"/><path d="${curve}" class="lc-line"/>${dots}</svg>`;
}

function stackedStatus(statuses, total) {
  if (!total) return '<div class="dv-stack"><i style="flex:1;background:#e4eef0"></i></div>';
  return `<div class="dv-stack">${statuses.filter(s => s.count).map(s => `<i title="${s.name} ${s.count}" style="flex:${s.count};background:${TONE_COLORS[s.tone]}"></i>`).join('')}</div>`;
}

// ---- Category / usage chart options (preview switcher; one will be kept) ----
const CHART_STYLES = { a: 'แท่งแนวนอน', b: 'แถบสะสม + การ์ด', c: 'วงแหวนซ้อน' };
function chartStyle() {
  const q = new URLSearchParams(location.search).get('charts');
  if (q && CHART_STYLES[q]) localStorage.setItem('bcn-ckr-chart-style', q);
  const v = localStorage.getItem('bcn-ckr-chart-style');
  return CHART_STYLES[v] ? v : 'a';
}

function barList(rows, total, esc) {
  return `<div class="cx-bars">${rows.map(r => `<div class="cx-bar-row ${r.count ? '' : 'is-zero'}"><div class="cx-bar-head"><span><i style="background:${r.color}"></i>${esc(r.name)}</span><strong>${r.count}<small>${pct(r.count, total)}%</small></strong></div><div class="cx-bar-track"><i style="width:${pct(r.count, total)}%;background:${r.color}"></i></div></div>`).join('')}</div>`;
}

function stackTiles(rows, total, esc, icon) {
  const segs = total ? rows.filter(r => r.count).map(r => `<i title="${esc(r.name)} ${r.count}" style="flex:${r.count};background:${r.color}">${pct(r.count, total) >= 12 ? `${pct(r.count, total)}%` : ''}</i>`).join('') : '<i style="flex:1;background:#e4eef0"></i>';
  const rest = total - rows.reduce((a, r) => a + r.count, 0);
  const restSeg = total && rest > 0 ? `<i title="อื่น ๆ ${rest}" style="flex:${rest};background:#e4eef0"></i>` : '';
  return `<div class="cx-b"><div class="cx-b-total"><strong>${total}</strong><span>รายการทั้งหมด</span></div><div class="cx-stack">${segs}${restSeg}</div><div class="cx-tiles">${rows.map(r => `<div class="cx-tile ${r.count ? '' : 'is-zero'}" style="--c:${r.color}"><div class="cx-tile-icon">${icon(r.icon || 'circle', 16)}</div><div class="cx-tile-text"><span>${esc(r.name)}</span><strong>${r.count}<small>${pct(r.count, total)}%</small></strong></div></div>`).join('')}</div></div>`;
}

function radialRings(rows, total, esc) {
  const size = 190, stroke = 11, gap = 5, cx = size / 2;
  const rings = rows.map((r, i) => {
    const rad = cx - stroke / 2 - 2 - i * (stroke + gap);
    const c = 2 * Math.PI * rad;
    const len = total ? r.count / total * c : 0;
    return `<circle r="${rad}" cx="${cx}" cy="${cx}" fill="none" stroke="#edf4f5" stroke-width="${stroke}"/>${len ? `<circle r="${rad}" cx="${cx}" cy="${cx}" fill="none" stroke="${r.color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${Math.max(len - 0.01, 0.01)} ${c}"><title>${esc(r.name)} ${r.count}</title></circle>` : ''}`;
  }).join('');
  return `<div class="cx-c"><svg class="cx-rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><g transform="rotate(-90 ${cx} ${cx})">${rings}</g></svg><div class="cx-c-legend">${rows.map(r => `<div class="cx-c-row ${r.count ? '' : 'is-zero'}"><i style="background:${r.color}"></i><span>${esc(r.name)}</span><strong>${r.count}</strong><small>${pct(r.count, total)}%</small></div>`).join('')}<div class="cx-c-total">รวม <strong>${total}</strong> รายการ</div></div></div>`;
}

function pieChart(rows, total, esc) {
  const rest = total - rows.reduce((a, r) => a + r.count, 0);
  const slices = [...rows.filter(r => r.count), ...(rest > 0 ? [{ name: 'ไม่ระบุหมวด', count: rest, color: '#c9d8dc' }] : [])];
  const size = 200, cx = size / 2, rad = 92;
  const pt = (a, r = rad) => [cx + r * Math.sin(a), cx - r * Math.cos(a)].map(v => v.toFixed(2)).join(',');
  let a0 = 0;
  const paths = !total ? `<circle cx="${cx}" cy="${cx}" r="${rad}" fill="#e4eef0"/>` : slices.length === 1
    ? `<circle cx="${cx}" cy="${cx}" r="${rad}" fill="${slices[0].color}"><title>${esc(slices[0].name)} ${slices[0].count}</title></circle><text x="${cx}" y="${cx + 6}" class="cx-pie-label">100%</text>`
    : slices.map(r => {
      const a1 = a0 + r.count / total * 2 * Math.PI;
      const mid = (a0 + a1) / 2;
      const p = pct(r.count, total);
      const d = `M${cx},${cx} L${pt(a0)} A${rad},${rad} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${pt(a1)} Z`;
      a0 = a1;
      const [lx, ly] = pt(mid, rad * 0.62).split(',');
      return `<path d="${d}" fill="${r.color}" stroke="#fff" stroke-width="2" stroke-linejoin="round"><title>${esc(r.name)} ${r.count}</title></path>${p >= 8 ? `<text x="${lx}" y="${+ly + 5}" class="cx-pie-label">${p}%</text>` : ''}`;
    }).join('');
  const legendRows = [...rows, ...(rest > 0 ? [{ name: 'ไม่ระบุหมวด', count: rest, color: '#c9d8dc' }] : [])];
  return `<div class="cx-c cx-pie"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="สัดส่วนตามหมวดหมู่">${paths}</svg><div class="cx-c-legend">${legendRows.map(r => `<div class="cx-c-row ${r.count ? '' : 'is-zero'}"><i style="background:${r.color}"></i><span>${esc(r.name)}</span><strong>${r.count}</strong><small>${pct(r.count, total)}%</small></div>`).join('')}<div class="cx-c-total">รวม <strong>${total}</strong> รายการ</div></div></div>`;
}

function chartSwitcher(current) {
  return `<div class="cx-switch" role="group" aria-label="เลือกแบบกราฟสถานะ (พรีวิว)"><span>แบบกราฟสถานะการใช้งาน</span>${Object.entries(CHART_STYLES).map(([k, label]) => `<a href="?charts=${k}" class="${k === current ? 'on' : ''}">${k.toUpperCase()} · ${label}</a>`).join('')}</div>`;
}

function panel(title, body, extraClass = '') {
  return `<article class="dv-panel ${extraClass}"><header><h3>${title}</h3></header><div class="dv-panel-body">${body}</div></article>`;
}

export function renderDashboard(ctx) {
  const { total, icon, esc } = ctx;
  const categories = ctx.categories.map((c, i) => ({ ...c, color: CAT_COLORS[i % CAT_COLORS.length] }));
  const statuses = ctx.statuses.map(s => ({ ...s, color: TONE_COLORS[s.tone] }));
  const statusOf = name => statuses.find(s => s.name === name)?.count || 0;
  const repair = statusOf('ซ่อมบำรุง');
  const inUse = statusOf('กำลังใช้งาน');
  const ready = statusOf('พร้อมใช้งาน');
  const pendingDisposal = statusOf('รอแทงจำหน่าย');
  const yearNote = ctx.year === 'ทั้งหมด' ? 'ทุกปีงบประมาณ' : `ปีงบประมาณ ${ctx.year}`;
  const donutBlock = (items, rows) => `<div class="dv-donut-wrap"><div class="dv-donut-box">${donut(items, total)}<div class="dv-donut-center"><strong>${total}</strong><span>รายการ</span></div></div><div class="dv-legend">${rows.map(r => `<div class="dv-legend-row"><i style="background:${r.color}"></i><span>${esc(r.name)}</span><strong>${r.count}</strong><small>${pct(r.count, total)}%</small></div>`).join('')}</div></div>`;

  const kpi = (label, value, sub, ic, color) => `<div class="dva-kpi" style="--c:${color}"><div class="dva-kpi-icon">${icon(ic, 18)}</div><div><span>${label}</span><strong>${value}</strong><small>${sub}</small></div></div>`;
  const strip = `<section class="dva-strip">${kpi('ครุภัณฑ์ทั้งหมด', total, yearNote, 'boxes', '#11808f')}${kpi('กำลังใช้งาน', inUse, `${pct(inUse, total)}% ของทั้งหมด`, 'monitor-check', TONE_COLORS.blue)}${kpi('พร้อมใช้งาน', ready, 'ไม่รวมแทงจำหน่าย', 'badge-check', TONE_COLORS.mint)}${kpi('ซ่อมบำรุง', repair, 'ต้องติดตาม', 'wrench', TONE_COLORS.amber)}${kpi('รอแทงจำหน่าย', pendingDisposal, 'รอดำเนินการจำหน่าย', 'clock-3', TONE_COLORS.orange)}</section>`;
  const usage = [
    { name: 'กำลังใช้งาน', count: inUse, color: TONE_COLORS.blue, icon: 'monitor-check' },
    { name: 'พร้อมใช้งาน / สำรอง', count: ready + statusOf('เครื่องสำรอง'), color: TONE_COLORS.mint, icon: 'badge-check' },
    { name: 'ซ่อมบำรุง', count: repair, color: TONE_COLORS.amber, icon: 'wrench' },
    { name: 'ใกล้ครบอายุ', count: statusOf('ใกล้ครบอายุ'), color: TONE_COLORS.violet, icon: 'hourglass' },
    { name: 'รอแทงจำหน่าย', count: pendingDisposal, color: TONE_COLORS.orange, icon: 'clock-3' },
    { name: 'แทงจำหน่ายแล้ว', count: statusOf('แทงจำหน่าย'), color: TONE_COLORS.slate, icon: 'archive' },
  ];
  const statusColumns = statuses.map(s => ({ label: esc(s.name), count: s.count, color: s.color }));
  const style = chartStyle();
  const shareChart = rows => (style === 'b' ? stackTiles(rows, total, esc, icon) : style === 'c' ? radialRings(rows, total, esc) : barList(rows, total, esc));
  const grid = `${chartSwitcher(style)}<section class="dva-grid dva-grid-2 cx-${style}-grid">${panel('สัดส่วนตามหมวดหมู่', pieChart(categories, total, esc))}${panel('สถานะการใช้งาน', shareChart(usage))}${panel('ครุภัณฑ์ทั้งหมดจำแนกตามสถานะ', yearColumns(statusColumns, 'ยังไม่มีข้อมูลสำหรับสรุป'), 'dva-status-cols')}${panel('จำนวนครุภัณฑ์แยกรายปีงบประมาณ (5 ปีย้อนหลัง)', yearLineChart(ctx.fiscalYears))}</section>`;
  return `<div class="dv dv-a">${strip}${grid}${ctx.assetPanel}</div>`;
}

export function yearPicker(years, current, esc) {
  return `<div class="year-picker" id="year-picker"><span class="year-picker-label">ปีงบประมาณ</span><button type="button" class="year-picker-button" aria-haspopup="listbox" aria-expanded="false"><span>${esc(current)}</span><i aria-hidden="true"></i></button><div class="year-picker-pop" hidden><input type="text" inputmode="numeric" placeholder="ค้นหาปี" aria-label="ค้นหาปีงบประมาณ" /><ul role="listbox">${['ทั้งหมด', ...years].map(y => `<li role="option" data-year="${esc(y)}" aria-selected="${String(y) === String(current)}">${esc(y)}</li>`).join('')}</ul></div></div>`;
}

export function bindYearPicker(onChange) {
  const root = document.querySelector('#year-picker');
  if (!root) return;
  const button = root.querySelector('.year-picker-button');
  const pop = root.querySelector('.year-picker-pop');
  const input = pop.querySelector('input');
  const close = () => { pop.hidden = true; button.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', outside, true); };
  const outside = event => { if (!root.contains(event.target)) close(); };
  button.addEventListener('click', () => {
    if (!pop.hidden) return close();
    pop.hidden = false; button.setAttribute('aria-expanded', 'true'); input.value = '';
    pop.querySelectorAll('li').forEach(li => { li.hidden = false; });
    input.focus(); document.addEventListener('click', outside, true);
  });
  input.addEventListener('input', () => { const q = input.value.trim(); pop.querySelectorAll('li').forEach(li => { li.hidden = Boolean(q) && !li.dataset.year.includes(q); }); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
    if (event.key === 'Enter') { const first = [...pop.querySelectorAll('li')].find(li => !li.hidden); if (first) { close(); onChange(first.dataset.year); } }
  });
  pop.querySelector('ul').addEventListener('click', event => { const li = event.target.closest('li'); if (li) { close(); onChange(li.dataset.year); } });
}
