// Bulk edit dialog for several assets at once. Same look as the CSV import preview (csv-preview.css).
// Top: tick a field to set one value for every row. Table: every cell is directly editable and a changed
// cell keeps showing its original value ("เดิม: …"). Resolves with Map(id -> patch), or null when cancelled.
// fields: [{ key, label, type: 'select' | 'number', options?: (draft) => string[] }]
import { createIcons, icons } from 'lucide';
import './csv-preview.css';
import './bulk-edit.css';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const ic = (name, size = 16) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const norm = value => (value === null || value === undefined ? '' : String(value).trim());

export function bulkEdit({ rows, fields, onDepartmentChange = null }) {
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
      drafts.set(id, next);
    }
  };
  const changedKeys = id => fields.filter(f => drafts.get(id)[f.key] !== original.get(id)[f.key]).map(f => f.key);
  const changedRows = () => [...drafts.keys()].filter(id => changedKeys(id).length);
  const changedCellCount = () => [...drafts.keys()].reduce((sum, id) => sum + changedKeys(id).length, 0);

  // Values already on the selected rows stay pickable even if they are not in the settings lists.
  const rowValues = Object.fromEntries(fields.map(f => [f.key, [...new Set(rows.map(r => norm(r[f.key])).filter(Boolean))]]));
  const optionList = (field, draft, current) => {
    const base = field.options ? field.options(draft || {}) : [];
    const values = field.key === 'assignee' && draft?.department ? base : [...base, ...rowValues[field.key].filter(v => !base.includes(v))];
    const list = current && !values.includes(current) ? [current, ...values] : values;
    return `<option value="">— ไม่ระบุ —</option>${list.map(v => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;
  };
  const control = (field, value, attrs, draft) => field.type === 'number'
    ? `<input type="number" class="be-input" min="2500" max="3000" value="${esc(value)}" placeholder="—" ${attrs} />`
    : `<select class="be-input" ${attrs}>${optionList(field, draft, value)}</select>`;

  const setAllPanel = () => `<div class="be-setall">${fields.map(f => {
    const s = setAll[f.key];
    const draftLike = { department: setAll.department?.on ? setAll.department.value : '' };
    return `<label class="be-card ${s.on ? 'on' : ''}"><span class="be-card-top"><input type="checkbox" data-be-toggle="${f.key}" ${s.on ? 'checked' : ''}/><b>${esc(f.label)}</b></span>${s.on ? control(f, s.value, `data-be-all="${f.key}"`, draftLike) : '<small>ไม่เปลี่ยน</small>'}</label>`;
  }).join('')}</div>`;

  const matches = id => {
    if (!search) return true;
    const r = byId.get(id); const text = [r.asset_code, r.name, r.asset_type, ...Object.values(original.get(id)), ...Object.values(drafts.get(id))].join(' ').toLocaleLowerCase();
    return search.toLocaleLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));
  };
  const visibleIds = () => [...drafts.keys()].filter(id => (filter === 'all' || (filter === 'picked' ? picked.has(id) : changedKeys(id).length)) && matches(id));
  const cell = (id, f) => {
    const before = original.get(id)[f.key], after = drafts.get(id)[f.key], changed = before !== after;
    return `<td class="be-cell ${changed ? 'be-changed' : ''}">${control(f, after, `data-be-cell="${esc(id)}" data-be-key="${f.key}" title="คลิกเพื่อแก้ไข"`, drafts.get(id))}${changed ? `<small class="be-was">เดิม: <s>${esc(before) || 'ว่าง'}</s>${(f.key in overrides.get(id)) ? `<button type="button" class="be-undo" data-be-undo="${esc(id)}" data-be-key="${f.key}" title="กลับเป็นค่าเดิม">${ic('undo-2', 12)}</button>` : ''}</small>` : ''}</td>`;
  };
  function tableHtml() {
    const ids = visibleIds();
    if (!ids.length) return `<div class="cp-none">${search ? `ไม่พบ “${esc(search)}”` : 'ไม่มีแถวในกลุ่มนี้'}</div>`;
    const body = ids.map(id => {
      const r = byId.get(id); const n = changedKeys(id).length;
      const state = n ? `<span class="cp-badge cp-update">${ic('pencil', 12)}แก้ไข ${n} ช่อง</span>` : '<span class="cp-badge be-same">ไม่เปลี่ยน</span>';
      const num = [...drafts.keys()].indexOf(id) + 1;
      const on = picked.has(id);
      return `<tr class="cp-row be-pickable ${on ? 'be-picked' : ''} ${n ? 'be-row-changed' : ''}" data-be-row="${esc(id)}"><td class="cp-num">${num}</td><td class="be-pick"><input type="checkbox" data-be-pick="${esc(id)}" ${on ? 'checked' : ''} aria-label="เลือกแถว ${esc(r.asset_code || '')}" /></td><td class="be-asset"><b>${esc(r.asset_code || '—')}</b><small>${esc(r.name || '')}</small></td><td class="cp-state">${state}</td>${fields.map(f => cell(id, f)).join('')}</tr>`;
    }).join('');
    return `<div class="cp-table-wrap"><table class="cp-table be-table"><thead><tr><th class="cp-num">#</th><th class="be-pick"><input type="checkbox" data-be-pick-all ${ids.every(id => picked.has(id)) ? 'checked' : ''} aria-label="เลือกทุกแถวที่แสดง" /></th><th>ครุภัณฑ์</th><th>ผลการแก้ไข</th>${fields.map(f => `<th>${esc(f.label)} ${ic('pencil', 11)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  const tab = (key, label, count, tone = '') => `<button type="button" class="cp-tab ${tone} ${filter === key ? 'active' : ''}" data-cp-filter="${key}"><span>${label}</span><b>${count}</b></button>`;
  function bodyHtml() {
    const scope = picked.size === rows.length ? `ทุกแถว (${rows.length})` : `${picked.size} แถวที่ติ๊ก`;
    return `<div class="be-scope">${ic('list-checks', 15)} ค่าที่ตั้งด้านล่างจะใช้กับ <b>${scope}</b> · คลิกแถวในตารางเพื่อเลือก/ไม่เลือก หรือคลิกช่องเพื่อแก้ทีละช่อง</div>${setAllPanel()}<div class="cp-toolbar"><label class="be-search">${ic('search', 15)}<input type="search" data-be-search value="${esc(search)}" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ สถานที่ ผู้รับผิดชอบ…" autocomplete="off" /></label><div class="cp-tabs">${tab('all', 'ทั้งหมด', rows.length)}${tab('picked', 'ติ๊กแล้ว', picked.size)}${tab('changed', 'แก้ไขแล้ว', changedRows().length, 'tone-update')}</div></div>${tableHtml()}`;
  }
  function footHtml() {
    const n = changedRows().length, cells = changedCellCount();
    const note = n ? `${ic('info', 14)} จะเปลี่ยน ${cells} ช่อง ใน ${n} รายการ · ช่องสีเหลืองคือช่องที่แก้` : `${ic('info', 14)} ยังไม่มีการเปลี่ยนแปลง`;
    return `<span class="cp-foot-note">${note}</span><button type="button" class="button secondary" data-cp-cancel>ยกเลิก</button><button type="button" class="button primary" data-cp-ok ${n ? '' : 'disabled'}>${n ? `${ic('save', 16)} บันทึก ${n} รายการ` : 'ยังไม่มีการแก้ไข'}</button>`;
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
      const next = bodyEl.querySelector('.cp-table-wrap'); if (next && scroll) [next.scrollTop, next.scrollLeft] = scroll;
      createIcons({ icons });
    };
    const result = () => new Map(changedRows().map(id => [id, Object.fromEntries(changedKeys(id).map(k => [k, fieldByKey[k].type === 'number' ? (drafts.get(id)[k] ? Number(drafts.get(id)[k]) : null) : (drafts.get(id)[k] || null)]))]));
    const close = value => { document.removeEventListener('keydown', onKey); modal.remove(); resolve(value); };
    const onKey = event => { if (event.key === 'Escape') close(null); };
    modal.addEventListener('click', event => {
      if (event.target === modal || event.target.closest('[data-cp-cancel]')) {
        if (changedRows().length && !confirm('ยกเลิกการแก้ไขทั้งหมด?')) return; // eslint-disable-line no-alert
        return close(null);
      }
      if (event.target.closest('[data-cp-ok]')) return changedRows().length && close(result());
      const f = event.target.closest('[data-cp-filter]'); if (f) { filter = f.dataset.cpFilter; return render(); }
      if (event.target.closest('[data-be-pick-all]')) { const ids = visibleIds(); const all = ids.every(id => picked.has(id)); ids.forEach(id => (all ? picked.delete(id) : picked.add(id))); rebuild(); return render(); }
      const row = event.target.closest('[data-be-row]');
      if (row && !event.target.closest('select, input:not([data-be-pick]), button, label')) { const id = row.dataset.beRow; if (picked.has(id)) picked.delete(id); else picked.add(id); rebuild(); return render(); }
      const undo = event.target.closest('[data-be-undo]'); if (undo) { delete overrides.get(undo.dataset.beUndo)[undo.dataset.beKey]; rebuild(); return render(); }
    });
    modal.addEventListener('input', event => { if (event.target.matches('[data-be-search]')) { search = event.target.value.trim(); render(); } });
    modal.addEventListener('change', event => {
      const t = event.target;
      // Setting a field for all rows replaces earlier per-cell edits of that field.
      const clearOverrides = key => overrides.forEach(own => { delete own[key]; });
      if (t.dataset.beToggle) { setAll[t.dataset.beToggle].on = t.checked; if (t.checked) clearOverrides(t.dataset.beToggle); rebuild(); return render(); }
      if (t.dataset.beAll) { setAll[t.dataset.beAll].value = t.value; clearOverrides(t.dataset.beAll); if (t.dataset.beAll === 'department' && setAll.assignee) setAll.assignee.value = ''; rebuild(); return render(); }
      if (t.dataset.beCell) { overrides.get(t.dataset.beCell)[t.dataset.beKey] = norm(t.value); rebuild(); return render(); }
    });
    document.addEventListener('keydown', onKey);
    document.body.append(modal);
    render();
  });
}
