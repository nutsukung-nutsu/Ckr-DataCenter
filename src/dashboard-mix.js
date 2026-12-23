// การ์ด "จำแนกตามหมวดหมู่" (วงแหวน) และ "จำแนกตามสถานะการใช้งาน" (แท่งแนวนอน)
import './dashboard-mix.css';

// สีประจำสถานะ: ผูกกับชื่อสถานะ ไม่เปลี่ยนตามอันดับ
const STATUS = {
  'พร้อมใช้งาน': '#16a06a', 'ใช้งานได้': '#c79a12', 'เครื่องสำรอง': '#d0567f',
  'กำลังใช้งาน': '#2b8fd6', 'อยู่ระหว่างยืม-คืน': '#f0a23b', 'จัดสรรแล้ว': '#0089a0',
  'ซ่อมบำรุง': '#d8433f', 'รอแทงจำหน่าย': '#6a4ce2', 'แทงจำหน่ายแล้ว': '#7b8b91',
  'สถานะอื่น ๆ': '#a9b8bd',
};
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
function categoryRing(p, total, esc, icon) {
  return `${catHead(p, total, esc, icon)}<div class="dx-a-cat">${ring(p.rows, total, esc)}<div class="dx-list">${p.rows.map(r => `<div class="dx-li"${pickAttrs(r, esc)}${hint(r, total, esc)}><i style="background:${r.color}"></i><span>${esc(r.label)}</span><strong>${num(r.count)}</strong><small>${share(r.count, total)}</small></div>`).join('')}</div></div>`;
}
// ---------- สถานะ ----------
function statusRows(ctx) {
  const rows = (ctx.usage || []).map(r => ({ ...r }));
  rows.push({ name: 'จัดสรรแล้ว', icon: 'circle-check', count: ctx.granted || 0 });
  const left = ctx.statusTotal - rows.reduce((s, r) => s + r.count, 0);
  if (left > 0) rows.push({ name: 'สถานะอื่น ๆ', icon: 'circle-dot', count: left, noPick: true });
  const order = Object.keys(STATUS);
  return rows.map(r => ({ ...r, color: STATUS[r.name], pick: r.noPick ? '' : 'status', key: r.name })).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
}
function allocStrip(rows, esc, icon) {
  if (!rows?.length) return '';
  return `<section class="dx-alloc"><h4>การจัดสรรครุภัณฑ์</h4><div>${rows.map(r => `<div class="dx-step${zero(r.count)}" style="--c:${r.color}" ${r.go ? `data-go="${r.go}" title="เปิดคำขอในหน้าการจัดสรรครุภัณฑ์"` : 'data-pick="status"'} data-key="${esc(r.name)}"><span>${icon(r.icon, 15)}${esc(r.name)}</span><strong>${num(r.count)} <small>${r.unit}</small></strong></div>`).join('')}</div></section>`;
}
// แท่งแนวนอนเรียงมากไปน้อย (ผู้ใช้เลือก) ความยาวเทียบกับสถานะที่มากที่สุด
function statusBars(rows, total, esc, icon) {
  const max = Math.max(1, ...rows.map(r => r.count));
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  return `<div class="dx-hb">${sorted.map(r => `<div class="dx-hr${zero(r.count)}" style="--c:${r.color}"${pickAttrs(r, esc)}${hint(r, total, esc)}><i>${icon(r.icon, 15)}</i><span>${esc(r.name)}</span><em><b style="width:${r.count / max * 100}%"></b></em><strong>${num(r.count)}</strong><small>${share(r.count, total)}</small></div>`).join('')}</div>`;
}

export function mixCards(ctx, categories, panel) {
  const { total, esc, icon } = ctx;
  const p = categoryParts(ctx, categories); const rows = statusRows(ctx);
  const cat = !total ? '<div class="dv-empty">ไม่มีครุภัณฑ์ตามตัวกรองที่เลือก</div>' : categoryRing(p, total, esc, icon);
  const st = statusBars(rows, ctx.statusTotal, esc, icon);
  return panel('จำแนกตามหมวดหมู่', cat, 'dx') + panel('จำแนกตามสถานะการใช้งาน', st + allocStrip(ctx.allocation, esc, icon), 'dx');
}
