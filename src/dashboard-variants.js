// Dashboard layouts offered for review. Same data, three different arrangements.
// A = compact KPI strip + chart grid, B = large cards, C = table first.
import './dashboard-variants.css';

export const DASHBOARD_LAYOUTS = [
  { id: 'a', label: 'แบบ A', hint: 'แถบตัวเลข + กราฟ' },
  { id: 'b', label: 'แบบ B', hint: 'การ์ดใหญ่' },
  { id: 'c', label: 'แบบ C', hint: 'ตารางเป็นหลัก' },
];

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

function barList(items, esc, emptyText = 'ยังไม่มีข้อมูลสำหรับสรุป') {
  if (!items.length) return `<div class="dv-empty">${emptyText}</div>`;
  const max = Math.max(1, ...items.map(i => i.count));
  return items.map(item => `<div class="dv-bar"><div class="dv-bar-label"><span>${esc(item.name)}</span><strong>${item.count}</strong></div><div class="dv-bar-track"><i style="width:${Math.max(item.count ? 3 : 0, item.count / max * 100)}%;background:${item.color || 'linear-gradient(90deg,#1595a2,#2ec2c6)'}"></i></div></div>`).join('');
}

function yearColumns(years, emptyText = 'ยังไม่มีวันที่จัดซื้อสำหรับสรุป') {
  if (!years.length) return `<div class="dv-empty">${emptyText}</div>`;
  const max = Math.max(1, ...years.map(y => y.count));
  return `<div class="dv-years">${years.map(y => `<div class="dv-year"><span class="dv-year-count">${y.count}</span><div class="dv-year-track"><i style="height:${Math.max(y.count ? 6 : 0, y.count / max * 100)}%"></i></div><span class="dv-year-label">${y.year}</span></div>`).join('')}</div>`;
}

function stackedStatus(statuses, total) {
  if (!total) return '<div class="dv-stack"><i style="flex:1;background:#e4eef0"></i></div>';
  return `<div class="dv-stack">${statuses.filter(s => s.count).map(s => `<i title="${s.name} ${s.count}" style="flex:${s.count};background:${TONE_COLORS[s.tone]}"></i>`).join('')}</div>`;
}

function panel(title, body, extraClass = '') {
  return `<article class="dv-panel ${extraClass}"><header><h3>${title}</h3></header><div class="dv-panel-body">${body}</div></article>`;
}

export function renderDashboardVariant(layout, ctx) {
  const { total, totalValue, icon, esc, money } = ctx;
  const categories = ctx.categories.map((c, i) => ({ ...c, color: CAT_COLORS[i % CAT_COLORS.length] }));
  const statuses = ctx.statuses.map(s => ({ ...s, color: TONE_COLORS[s.tone] }));
  const statusOf = name => statuses.find(s => s.name === name)?.count || 0;
  const repair = statusOf('ซ่อมบำรุง');
  const inUse = statusOf('กำลังใช้งาน');
  const ready = statusOf('พร้อมใช้งาน');
  const aging = statusOf('ใกล้ครบอายุ') + statusOf('รอแทงจำหน่าย');
  const legend = categories.map(c => `<div class="dv-legend-row"><i style="background:${c.color}"></i><span>${esc(c.name)}</span><strong>${c.count}</strong><small>${pct(c.count, total)}%</small></div>`).join('');
  const categoryDonut = `<div class="dv-donut-wrap"><div class="dv-donut-box">${donut(categories, total)}<div class="dv-donut-center"><strong>${total}</strong><span>รายการ</span></div></div><div class="dv-legend">${legend}</div></div>`;

  if (layout === 'b') {
    const hero = `<section class="dvb-hero"><div class="dvb-hero-main"><span class="dvb-kicker">${icon('boxes', 16)} ครุภัณฑ์ทั้งหมด</span><div class="dvb-hero-value">${total}<small>รายการ</small></div><p>มูลค่ารวม ${money(totalValue)}</p>${stackedStatus(statuses, total)}<div class="dvb-hero-legend">${statuses.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)} <b>${s.count}</b></span>`).join('')}</div></div><div class="dvb-hero-side"><div class="dvb-hero-stat"><span>กำลังใช้งาน</span><strong>${inUse}</strong></div><div class="dvb-hero-stat"><span>พร้อมใช้งาน</span><strong>${ready}</strong></div><div class="dvb-hero-stat warn"><span>ซ่อมบำรุง</span><strong>${repair}</strong></div><div class="dvb-hero-stat alert"><span>ใกล้หมดอายุ / รอจำหน่าย</span><strong>${aging}</strong></div></div></section>`;
    const catCards = `<section class="dvb-cats">${categories.map(c => `<article class="dvb-cat" style="--c:${c.color}"><div class="dvb-cat-icon">${icon(c.icon, 26)}</div><div class="dvb-cat-body"><span>ครุภัณฑ์${esc(c.name)}</span><strong>${c.count}<small>รายการ</small></strong></div><div class="dvb-cat-ring" style="--p:${pct(c.count, total)}"><span>${pct(c.count, total)}%</span></div></article>`).join('')}</section>`;
    const statusTiles = `<section class="dvb-status">${statuses.map(s => `<article class="dvb-status-tile" style="--c:${s.color}"><div class="dvb-status-icon">${icon(s.icon, 20)}</div><div><span>${esc(s.name)}</span><strong>${s.count}</strong></div></article>`).join('')}</section>`;
    const charts = `<section class="dvb-charts">${panel('สัดส่วนตามหมวดหมู่', categoryDonut)}${panel('สรุปตามปีงบประมาณ', yearColumns(ctx.fiscalYears))}${panel('ข้อมูลแต่ละอาคาร', barList(ctx.buildings, esc), 'dvb-wide')}</section>`;
    return `<div class="dv dv-b">${hero}${catCards}${statusTiles}${charts}${ctx.assetPanel}</div>`;
  }

  if (layout === 'c') {
    const side = `<aside class="dvc-side"><div class="dvc-total"><span>ครุภัณฑ์ทั้งหมด</span><strong>${total}<small>รายการ</small></strong><p>มูลค่ารวม ${money(totalValue)}</p></div><div class="dvc-block"><h4>ตามหมวดหมู่</h4>${categories.map(c => `<button class="dvc-row" data-dash-category="${esc(c.name)}"><i style="background:${c.color}"></i><span>${esc(c.name)}</span><strong>${c.count}</strong></button>`).join('')}</div><div class="dvc-block"><h4>ตามสถานะ</h4>${stackedStatus(statuses, total)}${statuses.map(s => `<button class="dvc-row" data-dash-status="${esc(s.name)}"><i style="background:${s.color}"></i><span>${esc(s.name)}</span><strong>${s.count}</strong></button>`).join('')}</div></aside>`;
    const alerts = `<div class="dvc-alerts"><div class="dvc-alert warn">${icon('wrench', 18)}<span>ซ่อมบำรุง</span><strong>${repair}</strong></div><div class="dvc-alert alert">${icon('clock-3', 18)}<span>ใกล้หมดอายุ / รอจำหน่าย</span><strong>${aging}</strong></div><div class="dvc-alert ok">${icon('badge-check', 18)}<span>พร้อมใช้งาน</span><strong>${ready}</strong></div></div>`;
    const minis = `<section class="dvc-minis">${panel('ปีงบประมาณ', yearColumns(ctx.fiscalYears))}${panel('อาคาร', barList(ctx.buildings, esc))}</section>`;
    return `<div class="dv dv-c"><div class="dvc-layout">${side}<div class="dvc-main">${alerts}${ctx.assetPanel}${minis}</div></div></div>`;
  }

  // Layout A: compact KPI strip + chart grid
  const kpi = (label, value, sub, ic, color) => `<div class="dva-kpi" style="--c:${color}"><div class="dva-kpi-icon">${icon(ic, 18)}</div><div><span>${label}</span><strong>${value}</strong><small>${sub}</small></div></div>`;
  const strip = `<section class="dva-strip">${kpi('ครุภัณฑ์ทั้งหมด', total, 'ทุกประเภท', 'boxes', '#11808f')}${kpi('มูลค่ารวม', money(totalValue), 'ราคาจัดซื้อ', 'wallet', '#7c6ee6')}${kpi('กำลังใช้งาน', inUse, `${pct(inUse, total)}% ของทั้งหมด`, 'monitor-check', TONE_COLORS.blue)}${kpi('พร้อมใช้งาน', ready, 'ไม่รวมแทงจำหน่าย', 'badge-check', TONE_COLORS.mint)}${kpi('ซ่อมบำรุง', repair, 'ต้องติดตาม', 'wrench', TONE_COLORS.amber)}${kpi('ใกล้หมดอายุ / รอจำหน่าย', aging, 'วางแผนทดแทน', 'clock-3', TONE_COLORS.orange)}</section>`;
  const statusPanel = `${stackedStatus(statuses, total)}<div class="dva-status-list">${statuses.map(s => `<div class="dva-status-row"><i style="background:${s.color}"></i><span>${esc(s.name)}</span><strong>${s.count}</strong><small>${pct(s.count, total)}%</small></div>`).join('')}</div>`;
  const grid = `<section class="dva-grid">${panel('สัดส่วนตามหมวดหมู่', categoryDonut)}${panel('สถานะการใช้งาน', statusPanel)}${panel('สรุปตามปีงบประมาณ', yearColumns(ctx.fiscalYears))}${panel('ข้อมูลแต่ละอาคาร', barList(ctx.buildings, esc), 'dva-wide')}</section>`;
  return `<div class="dv dv-a">${strip}${grid}${ctx.assetPanel}</div>`;
}

export function layoutSwitcher(current) {
  return `<div class="dv-switcher" role="group" aria-label="เลือกรูปแบบแดชบอร์ด"><span>ตัวอย่างดีไซน์:</span>${DASHBOARD_LAYOUTS.map(l => `<button type="button" data-dash-layout="${l.id}" class="${l.id === current ? 'active' : ''}"><b>${l.label}</b><small>${l.hint}</small></button>`).join('')}</div>`;
}
