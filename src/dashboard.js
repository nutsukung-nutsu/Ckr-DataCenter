// Dashboard overview: category stat cards + chart grid + latest assets table.
import './dashboard.css';

const CAT_COLORS = ['#1595a2', '#35b77d', '#7c6ee6', '#f0a23b', '#5d7f8c', '#e0564a'];
const TONE_COLORS = { mint: '#2fb37a', blue: '#2b8fd6', violet: '#7c6ee6', amber: '#e5a23a', orange: '#e8743b', slate: '#6c8590' };
const pct = (n, total) => (total ? Math.round(n / total * 100) : 0);

function yearColumns(years, emptyText = 'ยังไม่มีวันที่จัดซื้อสำหรับสรุป') {
  if (!years.length) return `<div class="dv-empty">${emptyText}</div>`;
  const max = Math.max(1, ...years.map(y => y.count));
  return `<div class="dv-years">${years.map(y => `<div class="dv-year ${y.active ? 'active' : ''}"${y.pick ? ` data-pick="${y.pick}" data-key="${y.key}"` : ''}><span class="dv-year-count"><bdi data-num="${y.count}">${y.count.toLocaleString('th-TH')}</bdi></span><div class="dv-year-track"><i style="height:${Math.max(y.count ? 6 : 0, y.count / max * 100)}%${y.color ? `;background:${y.color}` : ''}"></i></div><span class="dv-year-label">${y.label ?? y.year}</span></div>`).join('')}</div>`;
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
  return `<div class="hb"><div class="hb-plot"><div class="hb-grid">${grid}</div>${sorted.map(r => `<div class="hb-row ${r.count ? '' : 'is-zero'}" style="--c:${r.color}" data-pick="status" data-key="${esc(r.name)}"><div class="hb-label">${icon(r.icon || 'circle', 14)}<span>${esc(r.name)}</span></div><div class="hb-lane"><div class="hb-bar" style="width:${r.count / top * 100}%"></div><strong><bdi data-num="${r.count}">${r.count.toLocaleString('th-TH')}</bdi> รายการ</strong></div></div>`).join('')}</div><div class="hb-axis">${axis}</div></div>`;
}

function pieChart(rows, total, esc) {
  const rest = total - rows.reduce((a, r) => a + r.count, 0);
  const all = [...rows, ...(rest > 0 ? [{ name: 'ไม่ระบุหมวด', count: rest, color: '#b8c9ce', items: [] }] : [])].map((r, i) => ({ ...r, i }));
  const slices = all.filter(r => r.count);
  const size = 270, cx = size / 2, ro = 124, ri = 0, gap = 0, lr = ro * 0.62;
  const pt = (a, r) => `${(cx + r * Math.sin(a)).toFixed(2)},${(cx - r * Math.cos(a)).toFixed(2)}`;
  let a0 = 0;
  const defs = slices.map(r => `<linearGradient id="dg${r.i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="color-mix(in srgb,${r.color} 62%,#fff)"/><stop offset="1" stop-color="${r.color}"/></linearGradient>`).join('');
  const arcs = !total ? `<circle cx="${cx}" cy="${cx}" r="${ro}" fill="#e4eef0"/>` : slices.length === 1
    ? `<g class="dn-slice" data-slice="${slices[0].i}" data-pick="cat" data-key="${esc(slices[0].name)}"><circle cx="${cx}" cy="${cx}" r="${ro}" fill="url(#dg${slices[0].i})"/><text x="${cx}" y="${cx + 5}" class="dn-label dn-label-big">100%</text></g>`
    : slices.map(r => {
      const sweep = r.count / total * 2 * Math.PI;
      const s0 = a0 + gap / 2, s1 = a0 + sweep - gap / 2;
      const mid = a0 + sweep / 2;
      a0 += sweep;
      const big = s1 - s0 > Math.PI ? 1 : 0;
      const p = Math.round(r.count / total * 1000) / 10;
      const [lx, ly] = pt(mid, lr).split(',');
      const [dx, dy] = [Math.sin(mid) * 6, -Math.cos(mid) * 6].map(v => v.toFixed(2));
      return `<g class="dn-slice" data-slice="${r.i}" data-pick="cat" data-key="${esc(r.name)}" style="--dx:${dx}px;--dy:${dy}px"><path d="M${cx},${cx} L${pt(s0, ro)} A${ro},${ro} 0 ${big} 1 ${pt(s1, ro)} Z" fill="url(#dg${r.i})" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>${p >= 6 ? `<text x="${lx}" y="${+ly + 4}" class="dn-label">${p}%</text>` : ''}</g>`;
    }).join('');
  const label = n => (n === 'อื่น ๆ' || n === 'ไม่ระบุหมวด' ? n : `ครุภัณฑ์${n}`);
  const tips = slices.map(r => `<div class="dn-tip" data-slice="${r.i}" role="tooltip"><div class="dn-tip-head">รายการ: <i style="background:${r.color}"></i> ${esc(label(r.name))}</div>${(r.items || []).slice(0, 8).map(it => `<div class="dn-tip-row"><span>${esc(it.type)}</span><b>${it.count.toLocaleString('th-TH')} รายการ</b></div>`).join('') || `<div class="dn-tip-row"><span>${r.count.toLocaleString('th-TH')} รายการ</span></div>`}${r.name === 'ไม่ระบุหมวด' ? '' : `<button type="button" class="dn-tip-more" data-tip-more="${esc(r.name)}">รายละเอียดเพิ่มเติม</button>`}</div>`).join('');
  return `<div class="dn"><div class="dn-chart"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="สัดส่วนตามหมวดหมู่"><defs>${defs}</defs><circle cx="${cx}" cy="${cx}" r="${ro + 7}" fill="none" stroke="#d7ecee" stroke-width="1.2"/>${arcs}</svg></div><div class="dn-total" data-key="total">ครุภัณฑ์ทั้งหมด จำนวน <strong><bdi data-num="${total}">${total.toLocaleString('th-TH')}</bdi></strong> รายการ</div>${tips}</div>`;
}

// ---- Category stat cards (13 standard asset categories) ----
export const CATEGORY_CARDS = [
  ['สำนักงาน', 'briefcase', '#1595a2'], ['คอมพิวเตอร์', 'monitor', '#2b8fd6'], ['ยานพาหนะและขนส่ง', 'truck', '#5a62c8'],
  ['การศึกษา', 'graduation-cap', '#7c6ee6'], ['การแพทย์และวิทยาศาสตร์', 'microscope', '#d0567f'], ['ไฟฟ้าและวิทยุ', 'radio', '#e5a23a'],
  ['งานบ้านงานครัว', 'cooking-pot', '#e8743b'], ['กีฬาและนันทนาการ', 'trophy', '#2fb37a'], ['โฆษณาและเผยแพร่', 'megaphone', '#c2417a'],
  ['การเกษตร', 'sprout', '#5f9e3a'], ['โรงงาน', 'factory', '#6c8590'], ['อาคารและสิ่งปลูกสร้าง', 'building-2', '#8a6d4b'], ['อื่น ๆ', 'package', '#94a7ad'],
];
export function categoryCards(counts, total, esc, icon) {
  const known = new Set(CATEGORY_CARDS.slice(0, -1).map(c => c[0]));
  const other = Object.entries(counts).filter(([k]) => !known.has(k)).reduce((a, [, n]) => a + n, 0);
  const cards = CATEGORY_CARDS.map(([name, ic, color]) => ({ name, ic, color, count: name === 'อื่น ๆ' ? other : (counts[name] || 0) }));
  cards.unshift({ name: 'ครุภัณฑ์ทั้งหมด', ic: 'boxes', color: '#11808f', count: total, all: true });
  const label = n => (n === 'อื่น ๆ' || n.startsWith('อาคาร') || n.startsWith('ครุภัณฑ์') ? n : `ครุภัณฑ์${n}`);
  return `<section class="cc-pastel">${cards.map(c => `<div class="cc-p ${c.all ? 'cc-all' : ''}" style="--c:${c.color}" data-pick="${c.all ? 'all' : 'cat'}" data-key="${esc(c.name)}"><div class="cc-p-top"><span class="cc-ic">${icon(c.ic, 15)}</span></div><div class="cc-p-num"><strong><bdi data-num="${c.count}">${c.count.toLocaleString('th-TH')}</bdi></strong><small>รายการ</small></div><span>${esc(label(c.name))}</span></div>`).join('')}</section>`;
}

// ---- Spider (radar) chart: compare fiscal years ----
const RD_COLORS = ['#ef6f8a', '#2f8fe0', '#26b39a', '#f2a541', '#8b6ff0'];
// opts: { pct: values are 0-100 %, unit }
function radarSvg(axes, series, esc, opts = {}) {
  const W = 620, H = 500, cx = W / 2, cy = H / 2 + 4, R = 200, n = axes.length;
  const max = opts.pct ? 100 : Math.max(1, ...series.flatMap(s => s.values));
  const step = opts.pct ? 25 : niceStep(max); const top = opts.pct ? 100 : Math.max(step, Math.ceil(max / step) * step);
  const nRings = Math.round(top / step);
  const ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  const pt = (i, v) => [+(cx + Math.cos(ang(i)) * R * v).toFixed(1), +(cy + Math.sin(ang(i)) * R * v).toFixed(1)];
  const fmt = v => (opts.pct ? `${Math.round(v)}%` : v.toLocaleString('th-TH'));
  const defs = '';
  const bands = Array.from({ length: nRings }, (_, k) => nRings - k).map(k => `<circle class="rd-band ${k % 2 ? 'odd' : ''}" cx="${cx}" cy="${cy}" r="${(R * k / nRings).toFixed(1)}"/>`).join('');
  const spokes = axes.map((_, i) => `<line class="rd-spoke" x1="${cx}" y1="${cy}" x2="${pt(i, 1)[0]}" y2="${pt(i, 1)[1]}"/>`).join('');
  const tA = -Math.PI / 2 + Math.PI / n; // between the first two spokes
  const ticks = Array.from({ length: nRings }, (_, k) => `<text class="rd-tick" x="${(cx + Math.cos(tA) * R * (k + 1) / nRings).toFixed(1)}" y="${(cy + Math.sin(tA) * R * (k + 1) / nRings + 4).toFixed(1)}" text-anchor="middle">${fmt(step * (k + 1))}</text>`).join('');
  const last = series.length === 1 ? series[0] : null;
  const labels = axes.map((a, i) => {
    const [x, y] = pt(i, 1.07); const c = Math.cos(ang(i)); const anchor = Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end';
    const dy = Math.sin(ang(i)) < -0.5 ? -10 : Math.sin(ang(i)) > 0.5 ? 14 : 0;
    return `<text class="rd-label" x="${x}" y="${y + dy}" text-anchor="${anchor}">${esc(a)}${last ? `<tspan class="rd-label-v" x="${x}" dy="18">${fmt(last.values[i])}${opts.pct ? '' : ' รายการ'}</tspan>` : ''}</text>`;
  }).join('');
  const polys = series.map((s, k) => `<g class="rd-series" data-series="${k}" style="--c:${s.color}"><polygon class="rd-poly" points="${s.values.map((v, i) => pt(i, v / top).join(',')).join(' ')}"/>${s.values.map((v, i) => `<circle class="rd-dot" cx="${pt(i, v / top)[0]}" cy="${pt(i, v / top)[1]}" r="4.5"><title>${esc(s.name)} · ${esc(axes[i])}: ${fmt(v)}${opts.pct ? '' : ' รายการ'}</title></circle>`).join('')}</g>`).join('');
  const side = series.map((s, k) => {
    const best = s.values.reduce((bi, v, i) => (v > s.values[bi] ? i : bi), 0);
    const main = opts.pct ? `${Math.round(s.values.reduce((a, b) => a + b, 0) / (s.values.length || 1))}%` : (s.total ?? s.values.reduce((a, b) => a + b, 0)).toLocaleString('th-TH');
    return `<div class="rd-card" data-series="${k}" style="--c:${s.color}"><div class="rd-card-h"><i></i>${esc(s.name)}</div><div class="rd-card-n"><strong>${main}</strong><small>${opts.pct ? 'คะแนนเฉลี่ย' : 'รายการ'}</small></div><div class="rd-card-f">${opts.pct ? 'ด้านที่ดีที่สุด' : 'มากที่สุด'}: <b>${esc(axes[best])}</b> ${fmt(s.values[best])}${opts.pct ? '' : ' รายการ'}</div></div>`;
  }).join('');
  return `<div class="rd rd2"><svg viewBox="-50 0 ${W + 100} ${H}" class="rd-svg" role="img" aria-label="Spider chart">${defs}${bands}${spokes}${ticks}${polys}${labels}</svg><aside class="rd-side">${side}</aside></div>`;
}
const RD_TITLE = 'ตัวชี้วัดคุณภาพครุภัณฑ์ 6 ด้าน เทียบตามปีงบประมาณ';
// Each axis is a % of that fiscal year's assets meeting one indicator (user picked option A).
const RD_AXES = ['พร้อมใช้งาน', 'ไม่ต้องซ่อม', 'อายุไม่เกิน 5 ปี', 'มีภาพประกอบ', 'มีผู้รับผิดชอบ', 'มีหมายเลข S/N'];
function radarPanel(radar, esc) {
  if (!radar || !radar.allYears.length) return panel(RD_TITLE, '<div class="dv-empty">ยังไม่มีวันที่จัดซื้อสำหรับสรุป</div>', 'rd-panel');
  const { rows, years } = radar;
  const chips = `<div class="rd-years"><span>เลือกปีงบประมาณ (สูงสุด 5 ปี):</span>${radar.allYears.map(y => `<button type="button" class="rd-year ${years.includes(y) ? 'on' : ''}" data-rd-year="${y}">${y}</button>`).join('')}</div>`;
  const nowFY = (() => { const d = new Date(); return d.getFullYear() + 543 + (d.getMonth() >= 9 ? 1 : 0); })();
  const tests = [r => ['กำลังใช้งาน', 'พร้อมใช้งาน / สำรอง'].includes(r.usage), r => r.usage !== 'ซ่อมบำรุง', r => nowFY - r.year < 5, r => r.img, r => r.owner, r => r.sn];
  const series = years.map(y => { const list = rows.filter(r => r.year === y); return { name: `ปีงบ ${y}`, color: RD_COLORS[radar.allYears.indexOf(y) % RD_COLORS.length], total: list.length, values: tests.map(t => (list.length ? 100 * list.filter(t).length / list.length : 0)) }; });
  const body = rows.some(r => years.includes(r.year)) ? radarSvg(RD_AXES, series, esc, { pct: true }) : '<div class="dv-empty">ไม่มีครุภัณฑ์ในปีงบประมาณที่เลือก</div>';
  return panel(RD_TITLE, chips + body, 'rd-panel');
}

// ---- Asset age bands (pairs with the spider chart) ----
const AGE_TITLE = 'อายุการใช้งานครุภัณฑ์';
const AGE_ICONS = ['sparkles', 'shield-check', 'hourglass', 'triangle-alert'];
const AGE_NOTES = ['เครื่องใหม่', 'สภาพดี', 'เริ่มเฝ้าระวัง', 'ควรวางแผนทดแทน'];
function agePanel(ages, esc, icon) {
  if (!ages || !ages.total) return panel(AGE_TITLE, '<div class="dv-empty">ยังไม่มีวันที่จัดซื้อสำหรับคำนวณอายุ</div>', 'ag-panel');
  const style = ages.style || 'a';
  const { bands, known, avg, unknown } = ages;
  const pct = n => (known ? Math.round(100 * n / known) : 0);
  const num = n => `<bdi data-num="${n}">${n.toLocaleString('th-TH')}</bdi>`;
  const avgTxt = known ? avg.toLocaleString('th-TH', { maximumFractionDigits: 1 }) : '-';
  const foot = `<div class="ag-foot">${unknown ? `ไม่มีวันที่จัดซื้อ ${num(unknown)} รายการ (ไม่นับรวม) · ` : ''}คำนวณจากวันที่ตรวจรับ/จัดซื้อ</div>`;
  let body;
  if (style === 'b') {
    // Gauge: 0-10+ years, needle at the average age.
    const cx = 160, cy = 150, R = 118, maxY = 10;
    const pa = y => Math.PI * (1 - Math.min(y, maxY) / maxY);
    const pt = (y, r) => [(cx + Math.cos(pa(y)) * r).toFixed(1), (cy - Math.sin(pa(y)) * r).toFixed(1)];
    const lims = [0, 3, 5, 7, maxY];
    const arcs = bands.map((b, i) => { const [x1, y1] = pt(lims[i], R), [x2, y2] = pt(lims[i + 1], R); return `<path class="ag-g-arc" style="--c:${b.color}" d="M${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2}"/>`; }).join('');
    const ticks = lims.map(y => { const [x, yy] = pt(y, R + 26); return `<text class="ag-g-tick" x="${x}" y="${yy}" text-anchor="middle">${y === maxY ? '10+' : y}</text>`; }).join('');
    const [nx, ny] = pt(known ? avg : 0, R - 30);
    body = `<div class="ag-e"><div class="ag-gauge"><svg viewBox="0 0 320 180">${arcs}${ticks}<line class="ag-g-needle" x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}"/><circle class="ag-g-hub" cx="${cx}" cy="${cy}" r="9"/></svg><div class="ag-g-c"><strong>${avgTxt}</strong><small>ปี · อายุเฉลี่ย</small></div></div>
      <div class="ag-tiles">${bands.map((b, i) => `<div class="ag-tile" style="--c:${b.color}"><span class="ag-tile-ic">${icon(AGE_ICONS[i], 16)}</span><div><small>${esc(b.name)}</small><b>${num(b.count)}</b><em>${pct(b.count)}%</em></div></div>`).join('')}</div></div>`;
  } else if (style === 'c') {
    // Waffle: 100 squares, each about 1% of assets.
    const cells = []; let used = 0;
    bands.forEach((b, i) => { const n = i === bands.length - 1 ? 100 - used : Math.round(100 * b.count / (known || 1)); for (let k = 0; k < n && used < 100; k += 1, used += 1) cells.push(b); });
    while (cells.length < 100) cells.push(null);
    body = `<div class="ag-f"><div class="ag-waffle">${cells.map(b => `<i style="--c:${b ? b.color : '#e6eef0'}"></i>`).join('')}</div>
      <ul class="ag-wlist">${bands.map((b, i) => `<li style="--c:${b.color}"><i></i><div><b>${esc(b.name)}</b><small>${AGE_NOTES[i]}</small></div><strong>${num(b.count)}<em> · ${pct(b.count)}%</em></strong></li>`).join('')}</ul>
      <div class="ag-wnote">1 ช่อง ≈ 1% ของครุภัณฑ์ · อายุเฉลี่ย <b>${avgTxt} ปี</b></div></div>`;
  } else {
    // Lifecycle: one 100% stacked bar + icon cards.
    body = `<div class="ag-d"><div class="ag-life-h"><span>อายุเฉลี่ย</span><strong>${avgTxt}</strong><span>ปี</span></div>
      <div class="ag-life">${bands.filter(b => b.count).map(b => `<div style="--c:${b.color};flex:${b.count}" title="${esc(b.name)}: ${b.count} รายการ"><span>${pct(b.count)}%</span></div>`).join('')}</div>
      <div class="ag-life-axis"><span>ใหม่</span><span>เก่า</span></div>
      <div class="ag-icards">${bands.map((b, i) => `<div class="ag-icard" style="--c:${b.color}"><span class="ag-icard-ic">${icon(AGE_ICONS[i], 18)}</span><small>${esc(b.name)}</small><strong>${num(b.count)}<em>รายการ</em></strong><span class="ag-icard-n">${AGE_NOTES[i]}</span></div>`).join('')}</div></div>`;
  }
  const sw = `<div class="ag-switch">${[['a', 'D · แถบวงจรชีวิต'], ['b', 'E · เกจวัด'], ['c', 'F · ตารางจุด']].map(([k, l]) => `<a href="?age=${k}" class="${k === style ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  return panel(AGE_TITLE, sw + body + foot, `ag-panel ag-${style}`);
}

function panel(title, body, extraClass = '', badge = '') {
  return `<article class="dv-panel ${extraClass}"><header><h3>${title}</h3>${badge ? `<span class="dv-badge">${badge}</span>` : ''}</header><div class="dv-panel-body">${body}</div></article>`;
}

export function renderDashboard(ctx) {
  const { total, icon, esc } = ctx;
  const cardColor = Object.fromEntries(CATEGORY_CARDS.map(([n, , c]) => [n, c]));
  const categories = ctx.categories
    .map((c, i) => ({ ...c, color: cardColor[c.name.replace(/\.+$/, '').trim()] || CAT_COLORS[i % CAT_COLORS.length] }))
    .sort((a, b) => b.count - a.count);
  const statuses = ctx.statuses.map(s => ({ ...s, color: TONE_COLORS[s.tone] }));
  const statusOf = name => statuses.find(s => s.name === name)?.count || 0;
  const repair = statusOf('ซ่อมบำรุง');
  const inUse = statusOf('กำลังใช้งาน');
  const ready = statusOf('พร้อมใช้งาน');
  const pendingDisposal = statusOf('รอแทงจำหน่าย');

  const usage = [
    { name: 'กำลังใช้งาน', count: inUse, color: TONE_COLORS.blue, icon: 'monitor-check' },
    { name: 'พร้อมใช้งาน / สำรอง', count: ready + statusOf('เครื่องสำรอง'), color: TONE_COLORS.mint, icon: 'badge-check' },
    { name: 'ซ่อมบำรุง', count: repair, color: TONE_COLORS.amber, icon: 'wrench' },
    { name: 'ใกล้ครบอายุ', count: statusOf('ใกล้ครบอายุ'), color: TONE_COLORS.violet, icon: 'hourglass' },
    { name: 'รอแทงจำหน่าย', count: pendingDisposal, color: TONE_COLORS.orange, icon: 'clock-3' },
    { name: 'แทงจำหน่ายแล้ว', count: statusOf('แทงจำหน่าย'), color: TONE_COLORS.slate, icon: 'archive' },
  ];
  const sortedBuildings = [...(ctx.buildings || [])].sort((a, b) => b.count - a.count);
  const shownBuildings = sortedBuildings.length > 8 ? [...sortedBuildings.slice(0, 7), { name: 'อาคารอื่น ๆ', count: sortedBuildings.slice(7).reduce((a, b) => a + b.count, 0) }] : sortedBuildings;
  const buildingColumns = shownBuildings.map(b => ({ label: esc(b.name), count: b.count, pick: b.name === 'อาคารอื่น ๆ' ? '' : 'bld', key: esc(b.name) }));
  const grid = `<section class="dva-grid dva-grid-2">${panel('จำแนกตามหมวดหมู่', pieChart(categories, total, esc))}${panel('จำแนกตามสถานะการใช้งาน', rankedBars(usage, esc, icon))}${panel('ครุภัณฑ์จำแนกตามอาคาร', yearColumns(buildingColumns, 'ยังไม่มีข้อมูลอาคาร · เพิ่มอาคารในตั้งค่าระบบ'), 'dva-status-cols')}${panel('จำนวนครุภัณฑ์แยกรายปีงบประมาณ (5 ปีย้อนหลัง)', yearLineChart(ctx.fiscalYears))}</section>`;
  return `<div class="dv dv-a">${categoryCards(ctx.categoryCounts || {}, total, esc, icon)}${grid}<section class="rd-wrap rd-pair">${radarPanel(ctx.radar, esc)}${agePanel(ctx.ages, esc, icon)}</section>${ctx.assetPanel}</div>`;
}

export function yearPicker(years, current, esc, opts = {}) {
  const { id = 'year-picker', label = 'ปีงบประมาณ', search = 'ค้นหาปี', numeric = true } = opts;
  return `<div class="year-picker" id="${id}"><span class="year-picker-label">${label}</span><button type="button" class="year-picker-button" aria-haspopup="listbox" aria-expanded="false"><span>${esc(current)}</span><i aria-hidden="true"></i></button><div class="year-picker-pop" hidden><input type="text"${numeric ? ' inputmode="numeric"' : ''} placeholder="${search}" aria-label="${search}" /><ul role="listbox">${['ทั้งหมด', ...years].map(y => `<li role="option" data-year="${esc(y)}" aria-selected="${String(y) === String(current)}">${esc(y)}</li>`).join('')}</ul></div></div>`;
}

export function bindYearPicker(onChange, id = 'year-picker') {
  const root = document.querySelector('#' + id);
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
  input.addEventListener('input', () => { const q = input.value.trim(); pop.querySelectorAll('li').forEach(li => { li.hidden = Boolean(q) && !li.dataset.year.toLocaleLowerCase().includes(q.toLocaleLowerCase()); }); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
    if (event.key === 'Enter') { const first = [...pop.querySelectorAll('li')].find(li => !li.hidden); if (first) { close(); onChange(first.dataset.year); } }
  });
  pop.querySelector('ul').addEventListener('click', event => { const li = event.target.closest('li'); if (li) { close(); onChange(li.dataset.year); } });
}
