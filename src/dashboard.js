// Dashboard overview: compact KPI strip + chart grid + latest assets table.
import './dashboard.css';

const CAT_COLORS = ['#1595a2', '#35b77d', '#7c6ee6', '#f0a23b', '#5d7f8c', '#e0564a'];
const TONE_COLORS = { mint: '#2fb37a', blue: '#2b8fd6', violet: '#7c6ee6', amber: '#e5a23a', orange: '#e8743b', slate: '#6c8590' };
const pct = (n, total) => (total ? Math.round(n / total * 100) : 0);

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

// ---- Category pie + usage stacked bar with tiles ----
// Rank colours: top bar green, then stepping down through teal and blue.
const RANK_COLORS = ['#22a86b', '#1a9a8a', '#1595a2', '#1f86b8', '#3b6fc4', '#5a62c8'];

function rankedBars(rows, esc, icon) {
  const sorted = [...rows].sort((a, b) => b.count - a.count).map((r, i) => ({ ...r, color: RANK_COLORS[i % RANK_COLORS.length] }));
  const max = Math.max(0, ...sorted.map(r => r.count));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const grid = ticks.map(v => `<i style="left:${v / top * 100}%"></i>`).join('');
  const axis = ticks.map(v => `<span style="left:${v / top * 100}%">${v.toLocaleString('th-TH')}</span>`).join('');
  return `<div class="hb"><div class="hb-plot"><div class="hb-grid">${grid}</div>${sorted.map(r => `<div class="hb-row ${r.count ? '' : 'is-zero'}" style="--c:${r.color}"><div class="hb-label">${icon(r.icon || 'circle', 14)}<span>${esc(r.name)}</span></div><div class="hb-lane"><div class="hb-bar" style="width:${r.count / top * 100}%"></div><strong>${r.count.toLocaleString('th-TH')} รายการ</strong></div></div>`).join('')}</div><div class="hb-axis">${axis}</div></div>`;
}

function pieChart(rows, total, esc) {
  const rest = total - rows.reduce((a, r) => a + r.count, 0);
  const all = [...rows, ...(rest > 0 ? [{ name: 'ไม่ระบุหมวด', count: rest, color: '#b8c9ce' }] : [])];
  const slices = all.filter(r => r.count);
  const size = 190, cx = size / 2, ro = 86, ri = 60, gap = slices.length > 1 ? 0.035 : 0;
  const pt = (a, r) => `${(cx + r * Math.sin(a)).toFixed(2)},${(cx - r * Math.cos(a)).toFixed(2)}`;
  const shade = c => `color-mix(in srgb,${c} 78%,#000)`;
  let a0 = 0;
  const defs = slices.map((r, i) => `<linearGradient id="dg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="color-mix(in srgb,${r.color} 70%,#fff)"/><stop offset="1" stop-color="${r.color}"/></linearGradient>`).join('');
  const arcs = !total ? `<circle cx="${cx}" cy="${cx}" r="${(ro + ri) / 2}" fill="none" stroke="#e4eef0" stroke-width="${ro - ri}"/>` : slices.length === 1
    ? `<circle cx="${cx}" cy="${cx}" r="${(ro + ri) / 2}" fill="none" stroke="url(#dg0)" stroke-width="${ro - ri}"><title>${esc(slices[0].name)} ${slices[0].count}</title></circle>`
    : slices.map((r, i) => {
      const sweep = r.count / total * 2 * Math.PI;
      const s0 = a0 + gap / 2, s1 = a0 + sweep - gap / 2;
      const mid = a0 + sweep / 2;
      a0 += sweep;
      const big = s1 - s0 > Math.PI ? 1 : 0;
      const p = Math.round(r.count / total * 1000) / 10;
      const [lx, ly] = pt(mid, (ro + ri) / 2).split(',');
      return `<path d="M${pt(s0, ro)} A${ro},${ro} 0 ${big} 1 ${pt(s1, ro)} L${pt(s1, ri)} A${ri},${ri} 0 ${big} 0 ${pt(s0, ri)} Z" fill="url(#dg${i})"><title>${esc(r.name)} ${r.count} (${p}%)</title></path>${p >= 7 ? `<text x="${lx}" y="${+ly + 4}" class="dn-label">${p}%</text>` : ''}`;
    }).join('');
  return `<div class="dn"><div class="dn-chart"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="สัดส่วนตามหมวดหมู่"><defs>${defs}</defs><circle cx="${cx}" cy="${cx}" r="${ro + 5}" fill="none" stroke="#d7ecee" stroke-width="1"/>${arcs}</svg><div class="dn-center"><strong>${total.toLocaleString('th-TH')}</strong><span>รายการ · ครุภัณฑ์รวม</span></div></div><div class="dn-legend">${all.map(r => `<div class="dn-row ${r.count ? '' : 'is-zero'}"><i style="background:${r.color}"></i><span>${esc(r.name)}</span><strong>${r.count}</strong><small>${pct(r.count, total)}%</small></div>`).join('')}</div></div>`;
}

// ---- Category stat cards (13 standard asset categories) ----
const CATEGORY_CARDS = [
  ['สำนักงาน', 'briefcase', '#1595a2'], ['คอมพิวเตอร์', 'monitor', '#2b8fd6'], ['ยานพาหนะและขนส่ง', 'truck', '#5a62c8'],
  ['การศึกษา', 'graduation-cap', '#7c6ee6'], ['การแพทย์และวิทยาศาสตร์', 'microscope', '#d0567f'], ['ไฟฟ้าและวิทยุ', 'radio', '#e5a23a'],
  ['งานบ้านงานครัว', 'cooking-pot', '#e8743b'], ['กีฬาและนันทนาการ', 'trophy', '#2fb37a'], ['โฆษณาและเผยแพร่', 'megaphone', '#c2417a'],
  ['การเกษตร', 'sprout', '#5f9e3a'], ['โรงงาน', 'factory', '#6c8590'], ['อาคารและสิ่งปลูกสร้าง', 'building-2', '#8a6d4b'], ['อื่น ๆ', 'package', '#94a7ad'],
];
const CARD_STYLES = { a: 'ไทล์กะทัดรัด', b: 'รายการหลายคอลัมน์', c: 'การ์ดสีพาสเทล' };
function cardStyle() {
  const q = new URLSearchParams(location.search).get('cards');
  if (q && CARD_STYLES[q]) localStorage.setItem('bcn-ckr-card-style', q);
  const v = localStorage.getItem('bcn-ckr-card-style');
  return CARD_STYLES[v] ? v : 'a';
}

function categoryCards(counts, total, esc, icon) {
  const known = new Set(CATEGORY_CARDS.slice(0, -1).map(c => c[0]));
  const other = Object.entries(counts).filter(([k]) => !known.has(k)).reduce((a, [, n]) => a + n, 0);
  const cards = CATEGORY_CARDS.map(([name, ic, color]) => ({ name, ic, color, count: name === 'อื่น ๆ' ? other : (counts[name] || 0) }));
  const style = cardStyle();
  const sw = `<div class="cx-switch" role="group" aria-label="เลือกแบบการ์ด (พรีวิว)"><span>แบบการ์ดหมวดหมู่</span>${Object.entries(CARD_STYLES).map(([k, l]) => `<a href="?cards=${k}" class="${k === style ? 'on' : ''}">${k.toUpperCase()} · ${l}</a>`).join('')}</div>`;
  const label = n => (n === 'อื่น ๆ' || n.startsWith('อาคาร') ? n : `ครุภัณฑ์${n}`);
  let body;
  if (style === 'b') {
    body = `<article class="dv-panel"><header><h3>ครุภัณฑ์แยกตามหมวดหมู่</h3><span class="dv-badge">${CATEGORY_CARDS.length} หมวด</span></header><div class="dv-panel-body"><div class="cc-list">${cards.map(c => `<div class="cc-li ${c.count ? '' : 'is-zero'}" style="--c:${c.color}"><span class="cc-ic">${icon(c.ic, 15)}</span><span class="cc-name">${esc(label(c.name))}</span><strong>${c.count}</strong></div>`).join('')}</div></div></article>`;
  } else if (style === 'c') {
    body = `<section class="cc-pastel">${cards.map(c => `<div class="cc-p ${c.count ? '' : 'is-zero'}" style="--c:${c.color}"><div class="cc-p-top"><span class="cc-ic">${icon(c.ic, 18)}</span><em>${pct(c.count, total)}%</em></div><strong>${c.count}</strong><span>${esc(label(c.name))}</span></div>`).join('')}</section>`;
  } else {
    body = `<section class="cc-tiles">${cards.map(c => `<div class="cc-t ${c.count ? '' : 'is-zero'}" style="--c:${c.color}"><span class="cc-ic">${icon(c.ic, 17)}</span><div><span>${esc(label(c.name))}</span><strong>${c.count}<small>รายการ</small></strong></div><i style="width:${pct(c.count, total)}%"></i></div>`).join('')}</section>`;
  }
  return sw + body;
}

function panel(title, body, extraClass = '', badge = '') {
  return `<article class="dv-panel ${extraClass}"><header><h3>${title}</h3>${badge ? `<span class="dv-badge">${badge}</span>` : ''}</header><div class="dv-panel-body">${body}</div></article>`;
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
  const grid = `<section class="dva-grid dva-grid-2">${panel('สัดส่วนตามหมวดหมู่', pieChart(categories, total, esc), '', 'แยกตามหมวดหมู่ครุภัณฑ์')}${panel('สถานะการใช้งาน', rankedBars(usage, esc, icon), '', 'เรียงตามจำนวนสูงสุด')}${panel('ครุภัณฑ์ทั้งหมดจำแนกตามสถานะ', yearColumns(statusColumns, 'ยังไม่มีข้อมูลสำหรับสรุป'), 'dva-status-cols')}${panel('จำนวนครุภัณฑ์แยกรายปีงบประมาณ (5 ปีย้อนหลัง)', yearLineChart(ctx.fiscalYears))}</section>`;
  return `<div class="dv dv-a">${strip}${categoryCards(ctx.categoryCounts || {}, total, esc, icon)}${grid}${ctx.assetPanel}</div>`;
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
