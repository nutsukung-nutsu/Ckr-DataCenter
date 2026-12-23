// Bulk edit dialog for several assets at once. Same look as the CSV import preview (csv-preview.css).
// Top: tick a field to set one value for every row. Table: every cell is directly editable and a changed
// cell keeps showing its original value ("เดิม: …"). Resolves with Map(id -> patch), or null when cancelled.
// fields: [{ key, label, type: 'select' | 'number', options?: (draft) => string[] }]
import { createIcons, icons } from 'lucide';
import { columnFilter } from './column-filter.js';
import './csv-preview.css';
import './bulk-edit.css';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const ic = (name, size = 16) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const norm = value => (value === null || value === undefined ? '' : String(value).trim());

// Dropdowns are searchable pop-overs: pencil renames a settings value (onRename), and when the search finds
// nothing an add button creates it (onAdd). Both only when canManage and the field has optionType.
export function bulkEdit({ rows, fields, onDepartmentChange = null, canManage = false, onAdd = null, onRename = null, onDelete = null, usageCount = null, photos = null, canMove = false, fiscalYearOf = null }) {
  // canMove adds a ย้ายที่ตั้ง button; pressing it resolves with { move: [ids of the ticked rows] }.
  // photos: { getThumb(row) -> Promise<url|null> } turns on the ภาพ column and card. New photos are uploaded on save.
  const original = new Map(rows.map(row => [String(row.id), Object.fromEntries(fields.map(f => [f.key, norm(row[f.key])]))]));
  const drafts = new Map([...original].map(([id, values]) => [id, { ...values }]));
  const overrides = new Map([...original.keys()].map(id => [id, {}])); // per-cell edits made in the table
  const setAll = Object.fromEntries(fields.map(f => [f.key, { on: false, value: '' }]));
  let filter = 'all';
  let search = '';
  const picked = new Set(original.keys()); // rows the top "set for all" cards apply to
  const byId = new Map(rows.map(r => [String(r.id), r]));
  const fieldByKey = Object.fromEntries(fields.map(f => [f.key, f]));

  // drafts = original, then the switched-on "all rows" values, then the per-cell table edits.
  const rebuild = () => {
    for (const [id, base] of original) {
      const next = { ...base };
      if (picked.has(id)) for (const f of fields) if (setAll[f.key].on && setAll[f.key].value !== '') next[f.key] = norm(setAll[f.key].value);
      if (next.department !== base.department && !setAll.assignee?.on && onDepartmentChange) Object.assign(next, onDepartmentChange(next, base));
      const own = overrides.get(id);
      for (const key of Object.keys(own)) {
        const prev = { ...next }; next[key] = own[key];
        if (key === 'department' && !('assignee' in own) && onDepartmentChange) Object.assign(next, onDepartmentChange(next, prev));
      }
      // Like the edit form: a new วันที่ได้รับ also sets ปีงบประมาณ, unless ปีงบประมาณ was set by hand.
      if (fiscalYearOf && fieldByKey.fiscal_year && next.received_date && next.received_date !== base.received_date && !setAll.fiscal_year?.on && !('fiscal_year' in own)) next.fiscal_year = norm(fiscalYearOf(next.received_date));
      drafts.set(id, next);
    }
  };
  // ---------- Photos: per-row picks override the "same photo for ticked rows" card ----------
  const MAX_PHOTOS = 2, PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const rowPhotos = new Map(); // id -> File[]
  const allPhotos = { on: false, files: [] };
  const thumbs = new Map(); // row id -> current photo url
  const objectUrls = new Map();
  const fileUrl = file => { if (!objectUrls.has(file)) objectUrls.set(file, URL.createObjectURL(file)); return objectUrls.get(file); };
  const photoFor = id => rowPhotos.get(id) || (allPhotos.on && allPhotos.files.length && picked.has(id) ? allPhotos.files : null);
  const fieldKeys = id => fields.filter(f => drafts.get(id)[f.key] !== original.get(id)[f.key]).map(f => f.key);
  const changedKeys = id => (photos && photoFor(id) ? [...fieldKeys(id), 'photo'] : fieldKeys(id));
  const changedRows = () => [...drafts.keys()].filter(id => changedKeys(id).length);
  const changedCellCount = () => [...drafts.keys()].reduce((sum, id) => sum + changedKeys(id).length, 0);

  // Values already on the selected rows stay pickable even if they are not in the settings lists.
  const rowValues = Object.fromEntries(fields.map(f => [f.key, [...new Set(rows.map(r => norm(r[f.key])).filter(Boolean))]]));
  const optionValues = (field, draft, current) => {
    const base = field.options ? field.options(draft || {}) : [];
    const values = field.key === 'assignee' && draft?.department ? base : [...base, ...rowValues[field.key].filter(v => !base.includes(v))];
    return current && !values.includes(current) ? [current, ...values] : values;
  };
  const shown = (field, value) => (value && field.format ? field.format(value) : value);
  const control = (field, value, attrs) => field.type === 'date'
    ? `<input type="date" class="be-input be-date" value="${esc(value)}" ${attrs} />`
    : field.type === 'number'
    ? `<input type="number" class="be-input" min="2500" max="3000" value="${esc(value)}" placeholder="—" ${attrs} />`
    : `<button type="button" class="be-input be-trigger" data-be-open ${attrs}><span>${value ? esc(value) : '<em>— ไม่ระบุ —</em>'}</span>${ic('chevron-down', 14)}</button>`;

  const photoCard = () => {
    if (!photos) return '';
    const body = !allPhotos.on ? '<small>ไม่เปลี่ยน</small>'
      : allPhotos.files.length ? `<span class="be-card-photos">${allPhotos.files.map(f => `<img src="${fileUrl(f)}" alt="" />`).join('')}<button type="button" class="be-photo-btn" data-be-photo-all>${ic('refresh-cw', 13)} เปลี่ยน</button></span>`
      : `<button type="button" class="be-photo-btn be-photo-pick" data-be-photo-all>${ic('image-plus', 14)} เลือกภาพ (สูงสุด ${MAX_PHOTOS})</button>`;
    return `<label class="be-card be-card-photo ${allPhotos.on ? 'on' : ''}"><span class="be-card-top"><input type="checkbox" data-be-toggle-photo ${allPhotos.on ? 'checked' : ''}/><b>ภาพ</b></span>${body}</label>`;
  };
  const setAllPanel = () => `<div class="be-setall">${fields.map(f => {
    const s = setAll[f.key];
    return `<label class="be-card ${s.on ? 'on' : ''}"><span class="be-card-top"><input type="checkbox" data-be-toggle="${f.key}" ${s.on ? 'checked' : ''}/><b>${esc(f.label)}</b></span>${s.on ? control(f, s.value, `data-be-all="${f.key}"`) : '<small>ไม่เปลี่ยน</small>'}</label>`;
  }).join('')}${photoCard()}</div>`;
  const photoCell = id => {
    if (!photos) return '';
    const next = photoFor(id), cur = thumbs.get(id);
    const img = url => (url ? `<img src="${esc(url)}" alt="" />` : `<span class="be-noimg">${ic('image', 16)}</span>`);
    if (!next) return `<td class="be-photo"><button type="button" class="be-photo-cell" data-be-photo="${esc(id)}" title="คลิกเพื่อเปลี่ยนภาพ">${img(cur)}<i>${ic('camera', 12)}</i></button></td>`;
    const own = rowPhotos.has(id);
    return `<td class="be-photo be-changed"><button type="button" class="be-photo-cell is-new" data-be-photo="${esc(id)}" title="คลิกเพื่อเปลี่ยนภาพ">${next.map(f => `<img src="${fileUrl(f)}" alt="" />`).join('')}<em>ใหม่</em></button><small class="be-was">เดิม: ${cur ? `<img class="be-was-img" src="${esc(cur)}" alt="" />` : 'ไม่มีภาพ'}${own ? `<button type="button" class="be-undo" data-be-photo-undo="${esc(id)}" title="กลับเป็นภาพเดิม">${ic('undo-2', 12)}</button>` : ''}</small></td>`;
  };
  const pickFiles = () => new Promise(resolve => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = PHOTO_TYPES.join(','); input.multiple = true;
    input.onchange = () => {
      const files = Array.from(input.files || []).slice(0, MAX_PHOTOS);
      if (files.some(f => !PHOTO_TYPES.includes(f.type) || f.size > 10 * 1024 * 1024)) { alert('กรุณาเลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB'); return resolve(null); } // eslint-disable-line no-alert
      resolve(files.length ? files : null);
    };
    input.click();
  });

  const matches = id => {
    if (!search) return true;
    const r = byId.get(id); const text = [r.asset_code, r.name, r.asset_type, ...Object.values(original.get(id)), ...Object.values(drafts.get(id))].join(' ').toLocaleLowerCase();
    return search.toLocaleLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));
  };
  // กรองจากค่าเดิม แถวที่กำลังแก้จึงไม่หายไประหว่างแก้ไข
  const heading = columnFilter();
  const columns = [null, null, { label: 'เลขครุภัณฑ์', get: id => byId.get(id).asset_code }, ...(photos ? [null] : []), { label: 'ผลการแก้ไข', get: id => (changedKeys(id).length ? 'แก้ไขแล้ว' : 'ไม่เปลี่ยน') }, ...fields.map(f => ({ id: f.key, label: f.label, get: id => shown(f, original.get(id)[f.key]) }))];
  const visibleIds = () => heading.rows(columns, [...drafts.keys()].filter(id => (filter === 'all' || (filter === 'picked' ? picked.has(id) : changedKeys(id).length)) && matches(id)));
  const cell = (id, f) => {
    const before = original.get(id)[f.key], after = drafts.get(id)[f.key], changed = before !== after;
    return `<td class="be-cell ${changed ? 'be-changed' : ''}">${control(f, after, `data-be-cell="${esc(id)}" data-be-key="${f.key}" title="คลิกเพื่อแก้ไข"`)}${changed ? `<small class="be-was">เดิม: <s>${esc(shown(f, before)) || 'ว่าง'}</s>${(f.key in overrides.get(id)) ? `<button type="button" class="be-undo" data-be-undo="${esc(id)}" data-be-key="${f.key}" title="กลับเป็นค่าเดิม">${ic('undo-2', 12)}</button>` : ''}</small>` : ''}</td>`;
  };
  function tableHtml() {
    const ids = visibleIds();
    if (!ids.length) return `<div class="cp-none">${search ? `ไม่พบ “${esc(search)}”` : 'ไม่มีแถวในกลุ่มนี้'}</div>`;
    const body = ids.map(id => {
      const r = byId.get(id); const n = changedKeys(id).length;
      const state = n ? `<span class="cp-badge cp-update">${ic('pencil', 12)}แก้ไข ${n} ช่อง</span>` : '<span class="cp-badge be-same">ไม่เปลี่ยน</span>';
      const num = [...drafts.keys()].indexOf(id) + 1;
      const on = picked.has(id);
      return `<tr class="cp-row be-pickable ${on ? 'be-picked' : ''} ${n ? 'be-row-changed' : ''}" data-be-row="${esc(id)}"><td class="cp-num">${num}</td><td class="be-pick"><input type="checkbox" data-be-pick="${esc(id)}" ${on ? 'checked' : ''} aria-label="เลือกแถว ${esc(r.asset_code || '')}" /></td><td class="be-asset"><b>${esc(r.asset_code || '—')}</b><small>${esc(r.name || '')}</small></td>${photoCell(id)}<td class="cp-state">${state}</td>${fields.map(f => cell(id, f)).join('')}</tr>`;
    }).join('');
    return `<div class="cp-table-wrap"><table class="cp-table be-table"><thead><tr><th class="cp-num">#</th><th class="be-pick"><input type="checkbox" data-be-pick-all ${ids.every(id => picked.has(id)) ? 'checked' : ''} aria-label="เลือกทุกแถวที่แสดง" /></th><th class="be-asset">เลขครุภัณฑ์</th>${photos ? `<th>ภาพ ${ic('camera', 11)}</th>` : ''}<th>ผลการแก้ไข</th>${fields.map(f => `<th>${esc(f.label)} ${ic('pencil', 11)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  const tab = (key, label, count, tone = '') => `<button type="button" class="cp-tab ${tone} ${filter === key ? 'active' : ''}" data-cp-filter="${key}"><span>${label}</span><b>${count}</b></button>`;
  function bodyHtml() {
    const scope = picked.size === rows.length ? `ทุกแถว (${rows.length})` : `${picked.size} แถวที่ติ๊ก`;
    return `<div class="be-scope">${ic('list-checks', 15)} ค่าที่ตั้งด้านล่างจะใช้กับ <b>${scope}</b> · คลิกแถวในตารางเพื่อเลือก/ไม่เลือก หรือคลิกช่องเพื่อแก้ทีละช่อง</div>${setAllPanel()}<div class="cp-toolbar"><label class="be-search">${ic('search', 15)}<input type="search" data-be-search value="${esc(search)}" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ สถานที่ ผู้รับผิดชอบ…" autocomplete="off" /></label><div class="cp-tabs">${tab('all', 'ทั้งหมด', rows.length)}${tab('picked', 'ติ๊กแล้ว', picked.size)}${tab('changed', 'แก้ไขแล้ว', changedRows().length, 'tone-update')}</div></div>${tableHtml()}`;
  }
  function footHtml() {
    const n = changedRows().length, cells = changedCellCount();
    const note = n ? `${ic('info', 14)} จะเปลี่ยน ${cells} ช่อง ใน ${n} รายการ · ช่องสีเหลืองคือช่องที่แก้` : `${ic('info', 14)} ยังไม่มีการเปลี่ยนแปลง`;
    return `<span class="cp-foot-note">${note}</span>${canMove ? `<button type="button" class="button secondary be-move" data-be-move ${picked.size ? '' : 'disabled'}>${ic('truck', 16)} <span>ย้ายที่ตั้ง<i> ${picked.size} รายการ</i></span></button>` : ''}<button type="button" class="button secondary" data-cp-cancel>ยกเลิก</button><button type="button" class="button primary" data-cp-ok ${n ? '' : 'disabled'}>${n ? `${ic('save', 16)} บันทึก ${n} รายการ` : 'ยังไม่มีการแก้ไข'}</button>`;
  }

  return new Promise(resolve => {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop cp-backdrop';
    modal.innerHTML = `<section class="cp-dialog be-dialog" role="dialog" aria-modal="true" aria-labelledby="be-title"><header class="cp-head"><div class="cp-head-icon">${ic('pencil-line', 22)}</div><div class="cp-head-text"><span class="cp-kicker">ตรวจและแก้ไขก่อนบันทึก</span><h2 id="be-title">แก้ไขครุภัณฑ์หลายรายการ</h2></div><button type="button" class="cp-close" data-cp-cancel aria-label="ปิด">${ic('x', 18)}</button></header><div class="cp-body"></div><div class="cp-foot"></div></section>`;
    const bodyEl = modal.querySelector('.cp-body'), footEl = modal.querySelector('.cp-foot');
    const render = () => {
      const wrap = bodyEl.querySelector('.cp-table-wrap'); const scroll = wrap ? [wrap.scrollTop, wrap.scrollLeft] : null;
      const searching = document.activeElement?.matches?.('[data-be-search]') ? document.activeElement.selectionStart : null;
      bodyEl.innerHTML = bodyHtml(); footEl.innerHTML = footHtml();
      if (searching !== null) { const box = bodyEl.querySelector('[data-be-search]'); box.focus(); box.setSelectionRange(searching, searching); }
      heading.mount({ table: bodyEl.querySelector('.be-table'), host: bodyEl, onChange: render });
      const next = bodyEl.querySelector('.cp-table-wrap'); if (next && scroll) [next.scrollTop, next.scrollLeft] = scroll;
      const numHead = bodyEl.querySelector('.be-table th.cp-num'), pickHead = bodyEl.querySelector('.be-table th.be-pick');
      if (numHead) { const t = bodyEl.querySelector('.be-table'); t.style.setProperty('--be-num-w', `${numHead.offsetWidth}px`); t.style.setProperty('--be-code-left', `${numHead.offsetWidth + (pickHead?.offsetWidth || 0)}px`); }
      createIcons({ icons });
    };
    const result = () => ({
      patches: new Map(changedRows().filter(id => fieldKeys(id).length).map(id => [id, Object.fromEntries(fieldKeys(id).map(k => [k, fieldByKey[k].type === 'number' ? (drafts.get(id)[k] ? Number(drafts.get(id)[k]) : null) : (drafts.get(id)[k] || null)]))])),
      photos: new Map(photos ? [...drafts.keys()].filter(photoFor).map(id => [id, photoFor(id)]) : []),
    });
    const close = value => { objectUrls.forEach(url => URL.revokeObjectURL(url)); closePop(); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', closePop); modal.remove(); resolve(value); };
    const onKey = event => { if (event.key !== 'Escape') return; if (pop) return closePop(); if (changedRows().length && !confirm('ยกเลิกการแก้ไขทั้งหมด?')) return; close(null); }; // eslint-disable-line no-alert

    // ---------- Searchable dropdown pop-over ----------
    let pop = null; // { el, key, cell (row id) | null for the set-all card, query, editing, busy }
    const squash = v => String(v || '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    const popDraft = () => (pop.cell ? { ...drafts.get(pop.cell), __id: pop.cell } : { department: setAll.department?.on ? setAll.department.value : '' });
    const popCurrent = () => (pop.cell ? drafts.get(pop.cell)[pop.key] : setAll[pop.key].value);
    const clearOverrides = key => overrides.forEach(own => { delete own[key]; });
    const choose = (key, cell, value) => {
      if (cell) overrides.get(cell)[key] = norm(value);
      else { setAll[key].value = norm(value); clearOverrides(key); if (key === 'department' && setAll.assignee) setAll.assignee.value = ''; }
      rebuild(); render();
    };
    function drawPopList() {
      const field = fieldByKey[pop.key], current = popCurrent(), q = pop.query.trim();
      const all = optionValues(field, popDraft(), current);
      const list = all.filter(v => squash(v).includes(squash(q)));
      const editable = canManage && field.optionType && onRename;
      const deleteBox = v => {
        const used = usageCount ? usageCount(field, v) : 0;
        const others = all.filter(x => x !== v);
        const pickReplacement = used ? `<select class="be-input" data-be-replace><option value="">เลือกชื่อที่จะใช้แทน…</option>${others.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}<option value="__none__">— ไม่ระบุ (ล้างค่า) —</option></select>` : '';
        return `<div class="be-pop-del"><p>${ic('trash-2', 14)} ลบ “<b>${esc(v)}</b>” ออกจากตั้งค่าระบบ${used ? `<br><small>มีครุภัณฑ์ ${used} รายการใช้ชื่อนี้อยู่ เลือกชื่อที่จะใช้แทน แล้วระบบจะเปลี่ยนให้ทุกรายการ</small>` : ''}</p>${pickReplacement}<div class="be-pop-del-actions"><button type="button" class="be-pop-del-cancel" data-be-del-cancel>ยกเลิก</button><button type="button" class="be-pop-del-ok" data-be-del-ok ${used ? 'disabled' : ''}>${used ? 'ลบและเปลี่ยนชื่อ' : 'ลบ'}</button></div></div>`;
      };
      const items = list.map(v => (pop.deleting === v ? deleteBox(v) : pop.editing === v
        ? `<div class="be-pop-edit"><input type="text" maxlength="100" value="${esc(v)}" data-be-rename-input aria-label="ชื่อใหม่" /><button type="button" class="be-pop-save" data-be-rename-save title="บันทึก">${ic('check', 14)}</button><button type="button" class="be-pop-cancel" data-be-rename-cancel title="ยกเลิก">${ic('x', 14)}</button></div>`
        : `<div class="be-pop-row"><button type="button" class="be-pop-opt ${v === current ? 'on' : ''}" data-be-choose="${esc(v)}">${esc(v)}${v === current ? ic('check', 14) : ''}</button>${editable ? `<button type="button" class="be-pop-pen" data-be-rename="${esc(v)}" title="แก้ไขชื่อ" aria-label="แก้ไขชื่อ ${esc(v)}">${ic('pencil', 13)}</button>` : ''}${editable && onDelete ? `<button type="button" class="be-pop-pen be-pop-bin" data-be-delete="${esc(v)}" title="ลบ" aria-label="ลบ ${esc(v)}">${ic('trash-2', 13)}</button>` : ''}</div>`)).join('');
      const exact = all.some(v => squash(v) === squash(q));
      const needDept = field.optionType === 'assignees' && !popDraft().department;
      const add = q && !list.length && !exact && canManage && field.optionType && onAdd
        ? (needDept ? `<div class="be-pop-hint">เลือกหน่วยงานก่อน จึงจะเพิ่มผู้รับผิดชอบได้</div>` : `<button type="button" class="be-pop-add" data-be-add>${ic('plus', 14)} เพิ่ม “${esc(q)}” ลงระบบ</button>`)
        : '';
      const clear = !q ? `<button type="button" class="be-pop-opt be-pop-none ${!current ? 'on' : ''}" data-be-choose="">— ไม่ระบุ —</button>` : '';
      const error = pop.error ? `<div class="be-pop-error">${ic('triangle-alert', 14)} ${esc(pop.error)}</div>` : ''; pop.error = '';
      pop.el.querySelector('.be-pop-list').innerHTML = error + clear + (items || (q ? `<div class="be-pop-empty">ไม่พบ “${esc(q)}”</div>` : '<div class="be-pop-empty">ยังไม่มีรายการ</div>')) + add;
      createIcons({ icons });
      pop.el.querySelector('[data-be-rename-input]')?.focus();
    }
    function placePop(trigger) {
      const r = trigger.getBoundingClientRect(), width = Math.max(r.width, 280), maxH = 320;
      const below = window.innerHeight - r.bottom - 12, top = below >= Math.min(maxH, 200) ? r.bottom + 4 : Math.max(8, r.top - Math.min(maxH, r.top - 12) - 4);
      Object.assign(pop.el.style, { top: `${top}px`, left: `${Math.min(r.left, window.innerWidth - width - 8)}px`, width: `${width}px`, maxHeight: `${Math.min(maxH, below >= 200 ? below : r.top - 12)}px` });
    }
    function openPop(trigger) {
      closePop();
      const el = document.createElement('div'); el.className = 'be-pop'; el.setAttribute('role', 'listbox');
      el.innerHTML = `<label class="be-pop-search">${ic('search', 14)}<input type="search" placeholder="ค้นหา${esc(fieldByKey[trigger.dataset.beKey || trigger.dataset.beAll].label)}…" autocomplete="off" data-be-pop-search /></label><div class="be-pop-list"></div>`;
      pop = { el, key: trigger.dataset.beKey || trigger.dataset.beAll, cell: trigger.dataset.beCell || null, query: '', editing: null, deleting: null, busy: false, trigger };
      modal.append(el); placePop(trigger); drawPopList();
      trigger.setAttribute('aria-expanded', 'true');
      el.querySelector('[data-be-pop-search]').focus();
      el.addEventListener('change', e => { if (e.target.matches('[data-be-replace]')) el.querySelector('[data-be-del-ok]').disabled = !e.target.value; });
      el.addEventListener('input', e => { if (e.target.matches('[data-be-pop-search]')) { pop.query = e.target.value; pop.editing = null; pop.deleting = null; drawPopList(); } });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target.matches('[data-be-rename-input]')) { e.preventDefault(); el.querySelector('[data-be-rename-save]')?.click(); }
        else if (e.key === 'Enter' && e.target.matches('[data-be-pop-search]')) { e.preventDefault(); (el.querySelector('.be-pop-list [data-be-choose]:not([data-be-choose=""])') || el.querySelector('[data-be-add]'))?.click(); }
        else if (e.key === 'Escape' && (pop.editing || pop.deleting)) { e.stopPropagation(); pop.editing = null; pop.deleting = null; drawPopList(); }
      });
      el.addEventListener('click', async e => {
        e.stopPropagation();
        if (pop.busy) return;
        const field = fieldByKey[pop.key];
        const pick = e.target.closest('[data-be-choose]'); if (pick) { const { key, cell } = pop; closePop(); return choose(key, cell, pick.dataset.beChoose); }
        const pen = e.target.closest('[data-be-rename]'); if (pen) { pop.editing = pen.dataset.beRename; pop.deleting = null; return drawPopList(); }
        const bin = e.target.closest('[data-be-delete]'); if (bin) { pop.deleting = bin.dataset.beDelete; pop.editing = null; return drawPopList(); }
        if (e.target.closest('[data-be-del-cancel]')) { pop.deleting = null; return drawPopList(); }
        if (e.target.closest('[data-be-del-ok]')) {
          const from = pop.deleting, pick = el.querySelector('[data-be-replace]')?.value;
          if (pick === '') return;
          const to = pick === '__none__' || pick === undefined ? '' : pick;
          pop.busy = true; const ok = await onDelete(field, from, to, popDraft()); pop.busy = false;
          if (!ok) return;
          // Assets that used the deleted name now carry the replacement, so treat it as their original value.
          const swap = obj => { if (obj[field.key] === from) obj[field.key] = to; };
          original.forEach(swap); overrides.forEach(swap); if (setAll[field.key].value === from) setAll[field.key].value = to;
          rowValues[field.key] = rowValues[field.key].filter(v => v !== from);
          rows.forEach(r => { if (norm(r[field.key]) === from) r[field.key] = to; });
          rebuild(); pop.deleting = null; const { trigger: t } = pop; render(); const again = modal.querySelector(t.dataset.beCell ? `[data-be-cell="${CSS.escape(t.dataset.beCell)}"][data-be-key="${field.key}"]` : `[data-be-all="${field.key}"]`); if (again) openPop(again); return;
        }
        if (e.target.closest('[data-be-rename-cancel]')) { pop.editing = null; return drawPopList(); }
        if (e.target.closest('[data-be-rename-save]')) {
          const from = pop.editing, to = norm(el.querySelector('[data-be-rename-input]').value).replace(/\s+/g, ' ');
          if (!to || to === from) { pop.editing = null; return drawPopList(); }
          const clash = optionValues(field, popDraft(), '').find(v => v !== from && squash(v) === squash(to));
          if (clash) { pop.error = `มี “${clash}” อยู่แล้ว ใช้รายการเดิมแทนเพื่อไม่ให้ข้อมูลซ้ำ`; return drawPopList(); }
          pop.busy = true; const ok = await onRename(field, from, to, popDraft()); pop.busy = false;
          if (!ok) return;
          // The rename also changed every asset that used the old name, so treat it as the original value too.
          const swap = obj => { if (obj[field.key] === from) obj[field.key] = to; };
          original.forEach(swap); overrides.forEach(swap); if (setAll[field.key].value === from) setAll[field.key].value = to;
          rowValues[field.key] = rowValues[field.key].map(v => (v === from ? to : v));
          rows.forEach(r => { if (norm(r[field.key]) === from) r[field.key] = to; });
          rebuild(); pop.editing = null; const { trigger: t } = pop; render(); const again = modal.querySelector(t.dataset.beCell ? `[data-be-cell="${CSS.escape(t.dataset.beCell)}"][data-be-key="${field.key}"]` : `[data-be-all="${field.key}"]`); if (again) { openPop(again); } return;
        }
        if (e.target.closest('[data-be-add]')) {
          const value = norm(pop.query).replace(/\s+/g, ' ');
          pop.busy = true; const added = await onAdd(field, value, popDraft()); pop.busy = false;
          if (!added) return;
          if (!rowValues[field.key].includes(added)) rowValues[field.key].push(added);
          const { key, cell } = pop; closePop(); return choose(key, cell, added);
        }
      });
    }
    function closePop() { if (!pop) return; pop.trigger?.setAttribute('aria-expanded', 'false'); pop.el.remove(); pop = null; }
    // Keep the pop-over attached to its cell while the table scrolls; close it once the cell scrolls out of view.
    bodyEl.addEventListener('scroll', () => { if (!pop) return; const r = pop.trigger.getBoundingClientRect(), box = bodyEl.getBoundingClientRect(); if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) closePop(); else placePop(pop.trigger); }, true);
    window.addEventListener('resize', closePop);

    modal.addEventListener('click', event => {
      if (pop && !event.target.closest('.be-pop')) { const same = event.target.closest('[data-be-open]') === pop.trigger; closePop(); if (same) return; }
      const opener = event.target.closest('[data-be-open]'); if (opener) return openPop(opener);
      if (event.target === modal || event.target.closest('[data-cp-cancel]')) {
        if (changedRows().length && !confirm('ยกเลิกการแก้ไขทั้งหมด?')) return; // eslint-disable-line no-alert
        return close(null);
      }
      if (event.target.closest('[data-be-move]')) {
        if (!picked.size || (changedRows().length && !confirm('การแก้ไขที่ยังไม่บันทึกจะหายไป ไปหน้าย้ายที่ตั้งเลยไหม?'))) return; // eslint-disable-line no-alert
        return close({ move: [...picked] });
      }
      if (event.target.closest('[data-cp-ok]')) return changedRows().length && close(result());
      const f = event.target.closest('[data-cp-filter]'); if (f) { filter = f.dataset.cpFilter; return render(); }
      if (event.target.closest('[data-be-pick-all]')) { const ids = visibleIds(); const all = ids.every(id => picked.has(id)); ids.forEach(id => (all ? picked.delete(id) : picked.add(id))); rebuild(); return render(); }
      const row = event.target.closest('[data-be-row]');
      if (row && !event.target.closest('select, input:not([data-be-pick]), button, label')) { const id = row.dataset.beRow; if (picked.has(id)) picked.delete(id); else picked.add(id); rebuild(); return render(); }
      const photoBtn = event.target.closest('[data-be-photo]');
      if (photoBtn) { pickFiles().then(files => { if (files) { rowPhotos.set(photoBtn.dataset.bePhoto, files); render(); } }); return; }
      const photoUndo = event.target.closest('[data-be-photo-undo]'); if (photoUndo) { rowPhotos.delete(photoUndo.dataset.bePhotoUndo); return render(); }
      if (event.target.closest('[data-be-photo-all]')) { event.preventDefault(); pickFiles().then(files => { if (files) { allPhotos.files = files; render(); } }); return; }
      const undo = event.target.closest('[data-be-undo]'); if (undo) { delete overrides.get(undo.dataset.beUndo)[undo.dataset.beKey]; rebuild(); return render(); }
    });
    modal.addEventListener('input', event => { if (event.target.matches('[data-be-search]')) { search = event.target.value.trim(); render(); } });
    // A typed year passes through 0002, 0020, … so only take a date once the year is complete (พ.ศ. is converted to ค.ศ.).
    const commitDate = t => {
      let value = t.value; const year = Number(value.slice(0, 4));
      if (value && year > 2400) value = `${year - 543}${value.slice(4)}`; else if (value && year < 1900) return;
      const cellId = t.dataset.beCell;
      const before = cellId ? drafts.get(cellId).received_date : setAll[t.dataset.beAll].value;
      if (value !== before) choose(cellId ? t.dataset.beKey : t.dataset.beAll, cellId || null, value);
    };
    modal.addEventListener('change', event => {
      const t = event.target;
      if (t.type === 'date') return commitDate(t);
      // Setting a field for all rows replaces earlier per-cell edits of that field.
      if ('beTogglePhoto' in t.dataset) { allPhotos.on = t.checked; return render(); }
      if (t.dataset.beToggle) { setAll[t.dataset.beToggle].on = t.checked; if (t.checked) clearOverrides(t.dataset.beToggle); rebuild(); return render(); }
      if (t.dataset.beAll) return choose(t.dataset.beAll, null, t.value);
      if (t.dataset.beCell) return choose(t.dataset.beKey, t.dataset.beCell, t.value);
    });
    document.addEventListener('keydown', onKey);
    document.body.append(modal);
    render();
    if (photos?.getThumb) Promise.all(rows.map(async r => { const url = await photos.getThumb(r).catch(() => null); if (url) thumbs.set(String(r.id), url); })).then(() => { if (modal.isConnected && !pop) render(); });
  });
}
