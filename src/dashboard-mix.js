// ตัวอย่างการ์ด "จำแนกตามหมวดหมู่" และ "จำแนกตามสถานะการใช้งาน" 3 แบบ (?dx=a|b|c) รอผู้ใช้เลือก
import './dashboard-mix.css';

const KEY = 'bcn-ckr-dx';
const VARIANTS = { a: 'วงแหวน + แถบสัดส่วน', b: 'แท่งเรียงลำดับ + กลุ่มสถานะ', c: 'แผนผังพื้นที่ + ตารางช่อง' };
const asked = new URLSearchParams(location.search).get('dx');
if (VARIANTS[asked]) localStorage.setItem(KEY, asked);
export const dxVariant = () => (VARIANTS[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'a');
export const setDxVariant = v => localStorage.setItem(KEY, v);
export const dxSwitcher = () => `<div class="dx-switch" role="group" aria-label="เลือกแบบตัวอย่าง"><b>แบบตัวอย่าง</b>${Object.entries(VARIANTS).map(([k, name]) => `<button type="button" data-dx="${k}" aria-pressed="${k === dxVariant()}">${k.toUpperCase()} · ${name}</button>`).join('')}</div>`;

// สีประจำสถานะ: ผูกกับชื่อสถานะ ไม่เปลี่ยนตามอันดับ
const STATUS = {
  'พร้อมใช้งาน': ['#16a06a', 'free'], 'ใช้งานได้': ['#c79a12', 'free'], 'เครื่องสำรอง': ['#d0567f', 'free'],
  'กำลังใช้งาน': ['#2b8fd6', 'used'], 'อยู่ระหว่างยืม-คืน': ['#f0a23b', 'used'], 'จัดสรรแล้ว': ['#0089a0', 'used'],
  'ซ่อมบำรุง': ['#d8433f', 'care'], 'รอแทงจำหน่าย': ['#6a4ce2', 'care'], 'แทงจำหน่ายแล้ว': ['#7b8b91', 'care'],
  'สถานะอื่น ๆ': ['#a9b8bd', 'care'],
};
const GROUPS = [['free', 'พร้อมหยิบใช้', 'badge-check', '#16a06a'], ['used', 'มีผู้ใช้อยู่', 'users', '#2b8fd6'], ['care', 'ซ่อมและจำหน่าย', 'wrench', '#d8433f']];
const TYPE_COLORS = ['#2b8fd6', '#e8743b', '#17a398', '#d9a01e', '#7c6ee6', '#d0567f'];
const REST = '#94a7ad';

const th = n => n.toLocaleString('th-TH');
const num = n => `<bdi data-num="${n}">${th(n)}</bdi>`;
const share = (n, total) => { const p = total ? n / total * 100 : 0; return `${p > 0 && p < 1 ? '<1' : Math.round(p)}%`; };
const zero = n => (n ? '' : ' is-zero');

// ---------- หมวดหมู่ ----------
// มีหมวดเดียว = แยกตามประเภทอุปกรณ์แทน (วงกลม 100% ไม่บอกอะไร)
function categoryParts(ctx, categories) {
  const { total } = ctx;
  const rows = categories.filter(c => c.count);
  const rest = total - rows.reduce((s, r) => s + r.count, 0);
  if (rest > 0) rows.push({ name: 'ไม่ระบุหมวด', count: rest, color: REST, items: [], icon: 'circle-dot' });
  const full = n => (n === 'อื่น ๆ' || n === 'ไม่ระบุหมวด' ? n : `ครุภัณฑ์${n}`);
  if (rows.length !== 1) return { byType: false, rows: rows.map(r => ({ ...r, label: full(r.name), pick: 'cat', key: r.name })), title: `${th(rows.length)} หมวดหมู่` };
  const only = rows[0];
  const order = ctx.typeOrder || [];
  const items = [...only.items];
  const shown = items.length > 7 ? items.slice(0, 6) : items;
  const used = new Set();
  const colorOf = type => { // สีตามลำดับประเภทของทั้งทะเบียน การกรองจึงไม่ทำให้สีสลับ
    let i = Math.max(0, order.indexOf(type)) % TYPE_COLORS.length;
    for (let k = 0; k < TYPE_COLORS.length && used.has(i); k += 1) i = (i + 1) % TYPE_COLORS.length;
    if (used.has(i)) return REST;
    used.add(i); return TYPE_COLORS[i];
  };
  const list = shown.map(t => ({ label: t.type, count: t.count, color: colorOf(t.type), pick: 'atype', key: t.type }));
  if (items.length > shown.length) list.push({ label: `ประเภทอื่นอีก ${th(items.length - shown.length)} ประเภท`, count: items.slice(6).reduce((s, t) => s + t.count, 0), color: REST });
  return { byType: true, only: { ...only, label: full(only.name) }, rows: list, title: `${th(items.length)} ประเภท` };
}
const pickAttrs = (r, esc) => (r.pick ? ` data-pick="${r.pick}" data-key="${esc(r.key)}"` : '');
const typeList = (r, esc) => (r.pick === 'cat' && r.items?.length ? r.items.slice(0, 8).map(t => `\n${esc(t.type)} ${th(t.count)}`).join('') : '');
const hint = (r, total, esc) => ` title="${esc(r.label || r.name)}: ${th(r.count)} รายการ (${share(r.count, total)})${typeList(r, esc)}"`;
function catHead(p, total, esc, icon) {
  if (!p.byType) return `<p class="dx-note">ครุภัณฑ์ ${th(total)} รายการ ใน ${p.title}</p>`;
  return `<p class="dx-note"><span class="dx-tag" style="--c:${p.only.color}">${icon(p.only.icon || 'package', 14)}${esc(p.only.label)}</span>แยกตามประเภทอุปกรณ์ ${p.title}</p>`;
}

function ring(rows, total, esc) {
  const C = 110, r = 84, w = 34, len = 2 * Math.PI * r;
  let at = 0;
  const gap = rows.length > 1 ? 2.5 : 0;
  const arcs = rows.map(x => { const d = x.count / total * len; const s = `<circle class="dx-arc"${pickAttrs(x, esc)} cx="${C}" cy="${C}" r="${r}" fill="none" stroke="${x.color}" stroke-width="${w}" stroke-dasharray="${Math.max(1, d - gap).toFixed(2)} ${len.toFixed(2)}" stroke-dashoffset="${(-at).toFixed(2)}" transform="rotate(-90 ${C} ${C})"><title>${esc(x.label)}: ${th(x.count)} รายการ (${share(x.count, total)})${typeList(x, esc)}</title></circle>`; at += d; return s; }).join('');
  return `<div class="dx-ring"><svg viewBox="0 0 220 220" role="img" aria-label="สัดส่วนครุภัณฑ์">${arcs}</svg><div class="dx-ring-c" data-key="total"><strong>${num(total)}</strong><span>รายการ</span></div></div>`;
}
function catA(p, total, esc, icon) {
  return `${catHead(p, total, esc, icon)}<div class="dx-a-cat">${ring(p.rows, total, esc)}<div class="dx-list">${p.rows.map(r => `<div class="dx-li"${pickAttrs(r, esc)}${hint(r, total, esc)}><i style="background:${r.color}"></i><span>${esc(r.label)}</span><strong>${num(r.count)}</strong><small>${share(r.count, total)}</small></div>`).join('')}</div></div>`;
}
function catB(p, total, esc, icon) {
  const max = Math.max(1, ...p.rows.map(r => r.count));
  return `${catHead(p, total, esc, icon)}<div class="dx-bars">${p.rows.map(r => `<div class="dx-br"${pickAttrs(r, esc)}${hint(r, total, esc)}><div><span>${esc(r.label)}</span><strong>${num(r.count)} <small>รายการ</small></strong></div><em><b style="width:${r.count / max * 100}%;background:${p.byType ? '#1595a2' : r.color}"></b></em>${!p.byType && r.items?.length ? `<p>${r.items.slice(0, 3).map(t => `${esc(t.type)} ${th(t.count)}`).join(' · ')}${r.items.length > 3 ? ` · อีก ${th(r.items.length - 3)} ประเภท` : ''}</p>` : ''}</div>`).join('')}</div>`;
}
// Squarified treemap ในกรอบ W x H คืนค่าเป็นเปอร์เซ็นต์
function treemap(rows, W, H) {
  const sum = rows.reduce((s, r) => s + r.count, 0) || 1;
  const todo = [...rows].sort((a, b) => b.count - a.count).map(r => ({ r, area: r.count / sum * W * H }));
  const out = []; let x = 0, y = 0, w = W, h = H;
  const worst = (row, side) => { const s = row.reduce((a, b) => a + b.area, 0); return Math.max(...row.map(t => Math.max(side * side * t.area / (s * s), s * s / (side * side * t.area)))); };
  while (todo.length) {
    const side = Math.min(w, h); const row = [todo.shift()];
    while (todo.length && worst([...row, todo[0]], side) <= worst(row, side)) row.push(todo.shift());
    const thick = row.reduce((a, b) => a + b.area, 0) / side; let at = 0;
    row.forEach(t => { const l = t.area / thick; out.push({ r: t.r, ...(w >= h ? { x, y: y + at, w: thick, h: l } : { x: x + at, y, w: l, h: thick }) }); at += l; });
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out.map(t => ({ r: t.r, x: t.x / W * 100, y: t.y / H * 100, w: t.w / W * 100, h: t.h / H * 100 }));
}
function catC(p, total, esc, icon) {
  const cells = treemap(p.rows, 100, 58);
  // ช่องที่แคบเกินกว่าจะใส่ชื่อ มีชื่อกำกับใต้แผนผัง
  const names = cells.filter(t => t.w < 24 || t.h < 24).map(t => `<span class="${t.w < 10 || t.h < 14 ? 'tiny' : ''}"${pickAttrs(t.r, esc)}><i style="background:color-mix(in srgb,${t.r.color} 84%,#000)"></i>${esc(t.r.label)} ${th(t.r.count)}</span>`).join('');
  return `${catHead(p, total, esc, icon)}<div class="dx-map">${cells.map(t => `<div class="dx-cell" style="left:${t.x}%;top:${t.y}%;width:${t.w}%;height:${t.h}%"><div${pickAttrs(t.r, esc)}${hint(t.r, total, esc)} style="--c:${t.r.color}"><strong>${num(t.r.count)}</strong><span>${esc(t.r.label)}</span><small>${share(t.r.count, total)}</small></div></div>`).join('')}</div>${names ? `<div class="dx-names">${names}</div>` : ''}`;
}

// ---------- สถานะ ----------
function statusRows(ctx) {
  const rows = (ctx.usage || []).map(r => ({ ...r }));
  rows.push({ name: 'จัดสรรแล้ว', icon: 'circle-check', count: ctx.granted || 0 });
  const left = ctx.statusTotal - rows.reduce((s, r) => s + r.count, 0);
  if (left > 0) rows.push({ name: 'สถานะอื่น ๆ', icon: 'circle-dot', count: left, noPick: true });
  const order = Object.keys(STATUS);
  return rows.map(r => ({ ...r, color: STATUS[r.name][0], group: STATUS[r.name][1], pick: r.noPick ? '' : 'status', key: r.name })).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
}
function allocStrip(rows, esc, icon) {
  if (!rows?.length) return '';
  return `<section class="dx-alloc"><h4>การจัดสรรครุภัณฑ์</h4><div>${rows.map(r => `<div class="dx-step${zero(r.count)}" style="--c:${r.color}" ${r.go ? `data-go="${r.go}" title="เปิดคำขอในหน้าการจัดสรรครุภัณฑ์"` : 'data-pick="status"'} data-key="${esc(r.name)}"><span>${icon(r.icon, 15)}${esc(r.name)}</span><strong>${num(r.count)} <small>${r.unit}</small></strong></div>`).join('')}</div></section>`;
}
function statusA(rows, total, esc, icon) {
  const on = rows.filter(r => r.count);
  return `<div class="dx-stack">${on.map(r => { const p = r.count / total * 100; return `<div${pickAttrs(r, esc)}${hint(r, total, esc)} style="flex:${r.count} 1 0;background:${r.color}${['#c79a12', '#f0a23b', '#a9b8bd'].includes(r.color) ? ';color:#16282c' : ''}">${p >= 9 ? share(r.count, total) : ''}</div>`; }).join('') || '<div style="flex:1;background:#e4eef0"></div>'}</div>
  <div class="dx-tiles">${rows.map(r => `<div class="dx-tile${zero(r.count)}" style="--c:${r.color}"${pickAttrs(r, esc)}${hint(r, total, esc)}><i>${icon(r.icon, 16)}</i><span>${esc(r.name)}</span><strong>${num(r.count)}</strong></div>`).join('')}</div>`;
}
function statusB(rows, total, esc, icon) {
  return `<div class="dx-groups">${GROUPS.map(([id, name, ic, color]) => { const list = rows.filter(r => r.group === id); const n = list.reduce((s, r) => s + r.count, 0); return `<section style="--c:${color}"><header><span>${icon(ic, 16)}${name}</span><strong data-key="g-${id}">${num(n)}<small>${share(n, total)}</small></strong></header>${list.map(r => `<div class="dx-gr${zero(r.count)}"${pickAttrs(r, esc)}${hint(r, total, esc)}><div><span>${esc(r.name)}</span><b>${num(r.count)}</b></div><em><i style="width:${total ? r.count / total * 100 : 0}%"></i></em></div>`).join('')}</section>`; }).join('')}</div>`;
}
function statusC(rows, total, esc, icon) {
  const per = Math.max(1, Math.ceil(total / 100)); // ช่องละ 1 รายการ จนกว่าจะเกิน 100
  const cells = rows.flatMap(r => Array.from({ length: r.count ? Math.max(1, Math.round(r.count / per)) : 0 }, () => r));
  const cols = cells.length <= 30 ? Math.max(6, Math.ceil(cells.length / 2)) : cells.length <= 60 ? 15 : 20;
  return `<div class="dx-waffle" style="--n:${cols}" role="img" aria-label="ครุภัณฑ์แยกตามสถานะ">${cells.map(r => `<i${pickAttrs(r, esc)}${hint(r, total, esc)} style="background:${r.color}"></i>`).join('')}</div><p class="dx-note dx-per">1 ช่อง = ${per === 1 ? '' : 'ประมาณ '}${th(per)} รายการ</p>
  <div class="dx-legend">${rows.map(r => `<div class="${zero(r.count).trim()}" style="--c:${r.color}"${pickAttrs(r, esc)}${hint(r, total, esc)}>${icon(r.icon, 15)}<span>${esc(r.name)}</span><strong>${num(r.count)}</strong></div>`).join('')}</div>`;
}

export function mixCards(ctx, categories, panel) {
  const { total, esc, icon } = ctx; const v = dxVariant();
  const p = categoryParts(ctx, categories); const rows = statusRows(ctx);
  const cat = !total ? '<div class="dv-empty">ไม่มีครุภัณฑ์ตามตัวกรองที่เลือก</div>' : { a: catA, b: catB, c: catC }[v](p, total, esc, icon);
  const st = { a: statusA, b: statusB, c: statusC }[v](rows, ctx.statusTotal, esc, icon);
  return panel('จำแนกตามหมวดหมู่', cat, `dx dx-${v}`) + panel('จำแนกตามสถานะการใช้งาน', st + allocStrip(ctx.allocation, esc, icon), `dx dx-${v}`);
}
