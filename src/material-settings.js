// ตั้งค่าระบบ › คลังวัสดุ: หมวดหมู่ (พร้อมประเภทในแต่ละหมวด) สถานที่จัดเก็บ และหน่วยนับ
// ใช้ชื่อคลาสเดียวกับการ์ดหมวดหมู่ครุภัณฑ์ ปุ่มเพิ่ม แก้ไข ลบ และลากสลับลำดับจึงใช้ตัวจัดการเดิมใน main.js
import './material-settings.css';
import { categoryLook, typeIcon } from './material-icons.js';

const other = o => Number(/^อื่น\s*ๆ/.test(o.value));
const bySort = (a, b) => other(a) - other(b) || (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
const live = list => list.filter(item => item.is_active !== false);

export function materialCategoriesCard({ options, picked, canEdit, icon, h }) {
  const categories = live(options.filter(o => o.option_type === 'material_categories')).sort(bySort);
  const types = live(options.filter(o => o.option_type === 'material_types')).sort(bySort);
  const typesOf = category => types.filter(o => String(o.department_id || '') === String(category.id));
  const orphans = types.filter(o => !categories.some(c => String(c.id) === String(o.department_id || '')));
  const active = categories.some(c => String(c.id) === picked) ? picked : String(categories[0]?.id || '');
  const grip = canEdit ? `<span class="ck-grip" data-drag-handle title="ลากเพื่อสลับตำแหน่ง" aria-hidden="true">${icon('grip-vertical', 15)}</span>` : '';
  const actions = o => canEdit ? `<div class="catalog-option-actions"><button type="button" class="catalog-edit" data-option-id="${h(o.id)}" aria-label="แก้ไข ${h(o.value)}">${icon('pencil', 14)} แก้ไข</button><button type="button" class="catalog-delete" data-option-id="${h(o.id)}" aria-label="ลบ ${h(o.value)}">${icon('trash-2', 14)} ลบ</button></div>` : '';
  const use = (type, value) => `<small class="mt-use" data-use="${type}" data-value="${h(value)}"></small>`;
  const typeRow = (o, move = '') => `<div class="catalog-option" data-catalog-row="${h(o.id)}" ${move ? '' : `data-order-id="${h(o.id)}"`}>${move ? '' : grip}<span class="mt-ic">${icon(typeIcon(o.value), 16)}</span><span class="catalog-option-value">${h(o.value)}</span>${use('material_types', o.value)}${move}${actions(o)}</div>`;
  const mover = o => canEdit ? `<select class="type-move" data-option-id="${h(o.id)}" aria-label="ย้าย ${h(o.value)} ไปหมวดหมู่"><option value="">ย้ายไปหมวด…</option>${categories.map(c => `<option value="${h(c.id)}">${h(c.value)}</option>`).join('')}</select>` : ' ';
  return `<article class="panel catalog-card ck-card ck-b mt-card"><div class="catalog-card-heading"><div><h3>หมวดหมู่และประเภทวัสดุ</h3><p>เลือกหมวดหมู่ทางซ้าย แล้วเพิ่มประเภทของหมวดนั้นทางขวา ลากเพื่อสลับลำดับได้</p></div><span class="catalog-count">${categories.length} หมวด · ${types.length} ประเภท</span></div>
    ${orphans.length ? `<div class="mt-orphans"><b>ประเภทที่ยังไม่อยู่ในหมวดใด</b><div class="catalog-option-list ck-type-rows">${orphans.map(o => typeRow(o, mover(o))).join('')}</div></div>` : ''}
    <div class="ck-split"><aside class="ck-split-side">${canEdit ? `<form class="ck-cat-add" data-option-type="material_categories"><input name="value" maxlength="100" placeholder="เพิ่มหมวดหมู่วัสดุ" aria-label="เพิ่มหมวดหมู่วัสดุ" required /><button type="submit" class="button primary" title="เพิ่มหมวดหมู่" aria-label="เพิ่มหมวดหมู่">${icon('plus', 16)}</button></form>` : ''}<nav class="ck-split-list" aria-label="หมวดหมู่วัสดุ" data-reorder>${categories.map(c => `<div class="ck-split-row ${String(c.id) === active ? 'active' : ''}" data-ck-row="${h(c.id)}" data-order-id="${h(c.id)}" style="--c:${categoryLook(c.value).color}">${grip}<button type="button" class="ck-split-item" data-ck-pick="${h(c.id)}"><span class="ck-ic">${icon(categoryLook(c.value).icon, 16)}</span><span>${h(c.value)}</span><small>${typesOf(c).length}</small></button>${canEdit ? `<span class="ck-row-actions"><button type="button" class="ck-cat-edit" data-option-id="${h(c.id)}" title="แก้ไขชื่อหมวด" aria-label="แก้ไข ${h(c.value)}">${icon('pencil', 13)}</button><button type="button" class="catalog-delete ck-cat-del" data-option-id="${h(c.id)}" title="ลบหมวด" aria-label="ลบ ${h(c.value)}">${icon('trash-2', 13)}</button></span>` : ''}</div>`).join('')}</nav></aside>
    ${categories.map(c => `<section class="ck-split-panel" data-ck-panel="${h(c.id)}" ${String(c.id) === active ? '' : 'hidden'} style="--c:${categoryLook(c.value).color}"><header class="ck-split-head"><span class="ck-ic">${icon(categoryLook(c.value).icon, 22)}</span><div><strong>${h(c.value)}</strong><small>${typesOf(c).length} ประเภท ${use('material_categories', c.value)}</small></div></header>${canEdit ? `<form class="category-type-form ck-add" data-option-type="material_types" data-category-id="${h(c.id)}"><input name="value" maxlength="100" placeholder="เพิ่มประเภทใน${h(c.value)}" aria-label="เพิ่มประเภทใน${h(c.value)}" required/><button type="submit" class="button primary">${icon('plus', 15)} เพิ่ม</button></form>` : ''}<div class="catalog-option-list ck-type-rows" data-reorder>${typesOf(c).map(o => typeRow(o)).join('') || '<span class="catalog-empty">ยังไม่มีประเภทในหมวดนี้</span>'}</div></section>`).join('')}</div></article>`;
}

const LISTS = {
  material_units: { title: 'หน่วยนับ', text: 'ใช้ในฟอร์มวัสดุ หน้านับยอด และคลังวัสดุในระบบยืม-คืน', unit: 'หน่วย', example: 'เพิ่มหน่วยนับ เช่น แพ็ค', icon: 'ruler' },
  material_locations: { title: 'สถานที่จัดเก็บ', text: 'ห้อง ตู้ หรือชั้นวางที่เก็บวัสดุ แยกจากสถานที่ของครุภัณฑ์', unit: 'แห่ง', example: 'เพิ่มสถานที่ เช่น ตู้ A ชั้น 2', icon: 'map-pin' },
};
export function materialListCard({ type, options, canEdit, icon, h }) {
  const info = LISTS[type];
  const units = live(options.filter(o => o.option_type === type)).sort(bySort);
  return `<article class="panel catalog-card ck-b mt-units"><div class="catalog-card-heading"><div><h3>${info.title}</h3><p>${info.text}</p></div><span class="catalog-count">${units.length} ${info.unit}</span></div>${canEdit ? `<form class="catalog-add-form ck-add" data-option-type="${type}"><input name="value" maxlength="100" placeholder="${info.example}" aria-label="เพิ่ม${info.title}" required /><button type="submit" class="button primary">${icon('plus', 15)} เพิ่ม</button></form>` : ''}<div class="mt-unit-grid">${units.map(o => `<div class="catalog-option" data-catalog-row="${h(o.id)}"><span class="mt-ic">${icon(info.icon, 16)}</span><span class="catalog-option-value">${h(o.value)}</span><small class="mt-use" data-use="${type}" data-value="${h(o.value)}"></small>${canEdit ? `<div class="catalog-option-actions"><button type="button" class="catalog-edit" data-option-id="${h(o.id)}" title="แก้ไข" aria-label="แก้ไข ${h(o.value)}">${icon('pencil', 14)}</button><button type="button" class="catalog-delete" data-option-id="${h(o.id)}" title="ลบ" aria-label="ลบ ${h(o.value)}">${icon('trash-2', 14)}</button></div>` : ''}</div>`).join('') || '<span class="catalog-empty">ยังไม่มี${info.title}</span>'}</div></article>`;
}

export function fillMaterialUse(root, countOf) {
  root.querySelectorAll('[data-use]').forEach(node => { const n = countOf(node.dataset.use, node.dataset.value); node.textContent = n ? `ใช้อยู่ ${n} รายการ` : 'ยังไม่ใช้'; node.classList.toggle('none', !n); });
}
