// Bulk edit dialog for several assets at once. Same look as the CSV import preview (csv-preview.css).
// Resolves with Map(id -> patch) of changed fields, or null when cancelled.
// fields: [{ key, label, type: 'select' | 'number', options?: (draft) => string[] }]
// mode: 'a' = set one value for every row, 'b' = edit each row in the table, 'c' = set-all strip + editable rows.
import { createIcons, icons } from 'lucide';
import './csv-preview.css';
import './bulk-edit.css';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const ic = (name, size = 16) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const norm = value => (value === null || value === undefined ? '' : String(value).trim());
const MODES = { a: 'ตั้งค่าเดียวกันทุกรายการ', b: 'แก้ไขทีละแถวในตาราง', c: 'ตั้งค่าทุกแถว + ปรับรายแถว' };

export function bulkEdit({ rows, fields, mode: startMode = 'a', showModeSwitch = false, onDepartmentChange = null }) {
  let mode = MODES[startMode] ? startMode : 'a';
  const original = new Map(rows.map(row => [String(row.id), Object.fromEntries(fields.map(f => [f.key, norm(row[f.key])]))]));
  const drafts = new Map([...original].map(([id, values]) => [id, { ...values }]));
  const setAll = Object.fromEntries(fields.map(f => [f.key, { on: false, value: '' }]));
  let filter = 'all';
  let stripField = fields[0].key;
  const fieldByKey = Object.fromEntries(fields.map(f => [f.key, f]));

  // In mode A the drafts are always original + the switched-on set-all values.
  const rebuildFromSetAll = () => {
    for (const [id, base] of original) {
      const next = { ...base };
      for (const f of fields) if (setAll[f.key].on) next[f.key] = norm(setAll[f.key].value);
      if (setAll.department?.on && !setAll.assignee?.on && onDepartmentChange) Object.assign(next, onDepartmentChange(next, base));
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

  // ---------- Top panels ----------
  const setAllPanel = () => `<div class="be-setall">${fields.map(f => {
    const s = setAll[f.key];
    const draftLike = { department: setAll.department?.on ? setAll.department.value : '' };
    return `<label class="be-card ${s.on ? 'on' : ''}"><span class="be-card-top"><input type="checkbox" data-be-toggle="${f.key}" ${s.on ? 'checked' : ''}/><b>${esc(f.label)}</b></span>${s.on ? control(f, s.value, `data-be-all="${f.key}"`, draftLike) : '<small>ไม่เปลี่ยน</small>'}</label>`;
  }).join('')}</div>`;
  const stripPanel = () => {
    const f = fieldByKey[stripField];
    return `<div class="be-strip"><span class="be-strip-label">${ic('wand-sparkles', 15)} ตั้งค่าให้ทุกแถว</span><select class="be-input be-strip-field" data-be-strip-field>${fields.map(x => `<option value="${x.key}" ${x.key === stripField ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>${control(f, setAll[f.key].value, 'data-be-strip-value', {})}<button type="button" class="button secondary be-apply" data-be-apply>${ic('arrow-down-to-line', 15)} ใช้กับทุกแถว</button></div>`;
  };

  // ---------- Table ----------
  const visibleIds = () => [...drafts.keys()].filter(id => filter === 'all' || changedKeys(id).length);
  const readCell = (id, f) => {
    const before = original.get(id)[f.key], after = drafts.get(id)[f.key];
    if (before === after) return `<td>${esc(after) || '<span class="cp-empty">—</span>'}</td>`;
    return `<td class="be-changed"><span class="be-old">${esc(before) || 'ว่าง'}</span>${ic('arrow-right', 12)}<b>${esc(after) || 'ว่าง'}</b></td>`;
  };
  const editCell = (id, f) => {
    const changed = drafts.get(id)[f.key] !== original.get(id)[f.key];
    return `<td class="be-edit ${changed ? 'be-changed' : ''}" ${changed ? `title="เดิม: ${esc(original.get(id)[f.key]) || 'ว่าง'}"` : ''}>${control(f, drafts.get(id)[f.key], `data-be-cell="${esc(id)}" data-be-key="${f.key}"`, drafts.get(id))}</td>`;
  };
  function tableHtml() {
    const ids = visibleIds();
    if (!ids.length) return '<div class="cp-none">ยังไม่มีรายการที่แก้ไข</div>';
    const byId = new Map(rows.map(r => [String(r.id), r]));
    const body = ids.map((id, i) => {
      const r = byId.get(id); const n = changedKeys(id).length;
      const state = n ? `<span class="cp-badge cp-update">${ic('pencil', 12)}แก้ไข ${n} ช่อง</span>` : '<span class="cp-badge be-same">ไม่เปลี่ยน</span>';
      return `<tr class="cp-row"><td class="cp-num">${i + 1}</td><td class="be-asset"><b>${esc(r.asset_code || '—')}</b><small>${esc(r.name || '')}</small></td>${mode === 'a' ? `<td class="cp-state">${state}</td>` : ''}${fields.map(f => (mode === 'a' ? readCell(id, f) : editCell(id, f))).join('')}</tr>`;
    }).join('');
    return `<div class="cp-table-wrap"><table class="cp-table be-table be-mode-${mode}"><thead><tr><th class="cp-num">#</th><th>ครุภัณฑ์</th>${mode === 'a' ? '<th>ผลการแก้ไข</th>' : ''}${fields.map(f => `<th>${esc(f.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  const tab = (key, label, count, tone = '') => `<button type="button" class="cp-tab ${tone} ${filter === key ? 'active' : ''}" data-cp-filter="${key}"><span>${label}</span><b>${count}</b></button>`;
  const modeSwitch = () => showModeSwitch ? `<div class="be-modes" role="group" aria-label="แบบตัวอย่าง">${Object.entries(MODES).map(([k, label]) => `<button type="button" class="${k === mode ? 'active' : ''}" data-be-mode="${k}" title="${esc(label)}">แบบ ${k.toUpperCase()}</button>`).join('')}</div>` : '';

  function bodyHtml() {
    const top = mode === 'a' ? setAllPanel() : mode === 'c' ? stripPanel() : '';
    const changed = changedRows().length;
    const hint = mode === 'a' ? 'ติ๊กช่องที่ต้องการเปลี่ยน ค่าที่เลือกจะใช้กับทุกรายการ' : mode === 'b' ? 'แก้ไขค่าในตารางได้ทีละช่อง ช่องที่เปลี่ยนจะเป็นสีเหลือง' : 'เลือกช่องและค่าแล้วกด “ใช้กับทุกแถว” จากนั้นปรับรายแถวได้';
    return `${top}<div class="cp-toolbar"><div class="cp-file">${ic('list-checks', 15)} <span>เลือก ${rows.length} รายการ</span> · ${esc(hint)}</div><div class="cp-tabs">${tab('all', 'ทั้งหมด', rows.length)}${tab('changed', 'แก้ไขแล้ว', changed, 'tone-update')}</div></div>${tableHtml()}`;
  }
  function footHtml() {
    const n = changedRows().length, cells = changedCellCount();
    const note = n ? `${ic('info', 14)} จะเปลี่ยน ${cells} ช่อง ใน ${n} รายการ` : `${ic('info', 14)} ยังไม่มีการเปลี่ยนแปลง`;
    return `<span class="cp-foot-note">${note}</span><button type="button" class="button secondary" data-cp-cancel>ยกเลิก</button><button type="button" class="button primary" data-cp-ok ${n ? '' : 'disabled'}>${n ? `${ic('save', 16)} บันทึก ${n} รายการ` : 'ยังไม่มีการแก้ไข'}</button>`;
  }

  return new Promise(resolve => {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop cp-backdrop';
    modal.innerHTML = `<section class="cp-dialog be-dialog" role="dialog" aria-modal="true" aria-labelledby="be-title"><header class="cp-head"><div class="cp-head-icon">${ic('pencil-line', 22)}</div><div class="cp-head-text"><span class="cp-kicker">${esc(MODES[mode])}</span><h2 id="be-title">แก้ไขครุภัณฑ์หลายรายการ</h2></div><span class="be-mode-slot">${modeSwitch()}</span><button type="button" class="cp-close" data-cp-cancel aria-label="ปิด">${ic('x', 18)}</button></header><div class="cp-body"></div><div class="cp-foot"></div></section>`;
    const bodyEl = modal.querySelector('.cp-body'), footEl = modal.querySelector('.cp-foot');
    const render = () => {
      const wrap = bodyEl.querySelector('.cp-table-wrap'); const scroll = wrap ? [wrap.scrollTop, wrap.scrollLeft] : null;
      bodyEl.innerHTML = bodyHtml(); footEl.innerHTML = footHtml();
      modal.querySelector('.cp-kicker').textContent = MODES[mode];
      modal.querySelector('.be-mode-slot').innerHTML = modeSwitch();
      const next = bodyEl.querySelector('.cp-table-wrap'); if (next && scroll) [next.scrollTop, next.scrollLeft] = scroll;
      createIcons({ icons });
    };
    const result = () => new Map(changedRows().map(id => [id, Object.fromEntries(changedKeys(id).map(k => [k, fieldByKey[k].type === 'number' ? (drafts.get(id)[k] ? Number(drafts.get(id)[k]) : null) : (drafts.get(id)[k] || null)]))]));
    const close = value => { document.removeEventListener('keydown', onKey); modal.remove(); resolve(value); };
    const onKey = event => { if (event.key === 'Escape') close(null); };
    const setDraft = (id, key, value) => {
      const d = drafts.get(id); const prev = { ...d }; d[key] = norm(value);
      if (key === 'department' && onDepartmentChange) Object.assign(d, onDepartmentChange(d, prev));
    };
    modal.addEventListener('click', event => {
      if (event.target === modal || event.target.closest('[data-cp-cancel]')) {
        if (changedRows().length && !confirm('ยกเลิกการแก้ไขทั้งหมด?')) return; // eslint-disable-line no-alert
        return close(null);
      }
      if (event.target.closest('[data-cp-ok]')) return changedRows().length && close(result());
      const f = event.target.closest('[data-cp-filter]'); if (f) { filter = f.dataset.cpFilter; return render(); }
      const m = event.target.closest('[data-be-mode]'); if (m) { mode = m.dataset.beMode; if (mode === 'a') rebuildFromSetAll(); return render(); }
      if (event.target.closest('[data-be-apply]')) {
        const value = setAll[stripField].value; for (const id of drafts.keys()) setDraft(id, stripField, value); return render();
      }
    });
    modal.addEventListener('change', event => {
      const t = event.target;
      if (t.dataset.beToggle) { setAll[t.dataset.beToggle].on = t.checked; rebuildFromSetAll(); return render(); }
      if (t.dataset.beAll) { setAll[t.dataset.beAll].value = t.value; if (t.dataset.beAll === 'department' && setAll.assignee) setAll.assignee.value = ''; rebuildFromSetAll(); return render(); }
      if (t.dataset.beCell) { setDraft(t.dataset.beCell, t.dataset.beKey, t.value); return render(); }
      if ('beStripField' in t.dataset) { stripField = t.value; return render(); }
      if ('beStripValue' in t.dataset) { setAll[stripField].value = t.value; }
    });
    document.addEventListener('keydown', onKey);
    document.body.append(modal);
    render();
  });
}
