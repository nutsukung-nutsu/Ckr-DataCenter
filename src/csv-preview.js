// Preview dialog shown before every CSV import. Resolves true when the user confirms.
// rows: [{ cells: string[], status: 'new' | 'update' | 'skip', reason?: string, note?: string }]
import { createIcons, icons } from 'lucide';
import './csv-preview.css';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const ic = (name, size = 16) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const STATUS = { new: { label: 'นำเข้า', icon: 'circle-plus' }, update: { label: 'อัปเดต', icon: 'refresh-cw' }, skip: { label: 'ข้าม', icon: 'circle-x' } };
const MAX_ROWS = 1000;

function previewVariant() {
  const fromUrl = new URLSearchParams(location.search).get('csvp');
  if (fromUrl && /^[abc]$/.test(fromUrl)) { try { localStorage.setItem('ckr-csvp', fromUrl); } catch {} return fromUrl; }
  try { const saved = localStorage.getItem('ckr-csvp'); if (saved && /^[abc]$/.test(saved)) return saved; } catch {}
  return 'a';
}

export function csvPreview({ title, fileName = '', headers = [], rows = [], usedColumns = null, confirmLabel = 'นำเข้า' }) {
  const variant = previewVariant();
  const width = Math.max(headers.length, ...rows.map(row => row.cells.length));
  const head = Array.from({ length: width }, (_, index) => headers[index] ?? `คอลัมน์ ${index + 1}`);
  const used = index => !usedColumns || usedColumns.has(index);
  const counts = { all: rows.length, new: 0, update: 0, skip: 0, warn: 0 };
  rows.forEach(row => { counts[row.status] += 1; if (row.note && row.status !== 'skip') counts.warn += 1; });
  const importable = counts.new + counts.update;
  const reasons = new Map();
  rows.forEach(row => { if (row.status === 'skip') { const key = row.reason || 'ข้อมูลไม่ครบ'; reasons.set(key, (reasons.get(key) || 0) + 1); } });
  let filter = 'all', reasonFilter = '';

  const statusBadge = row => `<span class="cp-badge cp-${row.status}">${ic(STATUS[row.status].icon, 13)}${STATUS[row.status].label}</span>`;
  const rowMessage = row => row.status === 'skip' ? `<small class="cp-why">${esc(row.reason || 'ข้อมูลไม่ครบ')}</small>` : row.note ? `<small class="cp-note">${esc(row.note)}</small>` : '';
  const visibleRows = () => rows.map((row, index) => ({ row, index })).filter(({ row }) => (filter === 'all' || (filter === 'ok' ? row.status !== 'skip' : row.status === filter)) && (!reasonFilter || row.reason === reasonFilter));
  const headCells = () => head.map((label, index) => `<th class="${used(index) ? '' : 'cp-unused'}" title="${used(index) ? '' : 'ระบบไม่ใช้คอลัมน์นี้'}">${esc(label)}${used(index) ? '' : '<em>ไม่ใช้</em>'}</th>`).join('');
  const bodyCells = row => head.map((_, index) => `<td class="${used(index) ? '' : 'cp-unused'}">${esc(row.cells[index] ?? '') || '<span class="cp-empty">—</span>'}</td>`).join('');

  function tableHtml() {
    const list = visibleRows();
    const shown = list.slice(0, MAX_ROWS);
    if (!list.length) return '<div class="cp-none">ไม่มีแถวในกลุ่มนี้</div>';
    let body;
    if (variant === 'c') body = shown.map(({ row, index }) => `<tr class="cp-row cp-row-${row.status}"><td class="cp-num"><i class="cp-dot"></i>${index + 1}</td>${bodyCells(row)}</tr>${row.status === 'skip' || row.note ? `<tr class="cp-msg cp-row-${row.status}"><td></td><td colspan="${head.length}">${ic(row.status === 'skip' ? 'circle-x' : 'triangle-alert', 13)} ${esc(row.status === 'skip' ? row.reason || 'ข้อมูลไม่ครบ' : row.note)}</td></tr>` : ''}`).join('');
    else body = shown.map(({ row, index }) => `<tr class="cp-row cp-row-${row.status}"><td class="cp-num">${index + 1}</td><td class="cp-state">${statusBadge(row)}${rowMessage(row)}</td>${bodyCells(row)}</tr>`).join('');
    const more = list.length > shown.length ? `<div class="cp-more">แสดง ${shown.length} แถวแรก จาก ${list.length} แถว</div>` : '';
    return `<div class="cp-table-wrap"><table class="cp-table"><thead><tr><th class="cp-num">#</th>${variant === 'c' ? '' : '<th class="cp-state">ผลตรวจ</th>'}${headCells()}</tr></thead><tbody>${body}</tbody></table></div>${more}`;
  }
  const tab = (key, label, count, tone = '') => `<button type="button" class="cp-tab ${tone} ${filter === key && !reasonFilter ? 'active' : ''}" data-cp-filter="${key}"><span>${label}</span><b>${count}</b></button>`;
  const tabs = () => `<div class="cp-tabs" role="tablist">${tab('all', 'ทั้งหมด', counts.all)}${tab('new', 'นำเข้าใหม่', counts.new, 'tone-new')}${counts.update ? tab('update', 'อัปเดต', counts.update, 'tone-update') : ''}${tab('skip', 'จะข้าม', counts.skip, 'tone-skip')}</div>`;
  const fileLine = `${ic('file-spreadsheet', 15)} <span>${esc(fileName || 'ไฟล์ CSV')}</span> · ${rows.length} แถว · ${head.length} คอลัมน์`;
  const confirmText = importable ? `${ic('file-up', 16)} ${esc(confirmLabel)} ${importable} รายการ` : 'ไม่มีรายการให้นำเข้า';
  const foot = `<div class="cp-foot"><span class="cp-foot-note">${counts.skip ? `${ic('info', 14)} แถวที่ “ข้าม” จะไม่ถูกบันทึก` : `${ic('circle-check', 14)} ทุกแถวพร้อมนำเข้า`}</span><button type="button" class="button secondary" data-cp-cancel>ยกเลิก</button><button type="button" class="button primary" data-cp-ok ${importable ? '' : 'disabled'}>${confirmText}</button></div>`;

  function bodyHtml() {
    if (variant === 'b') {
      const reasonList = reasons.size ? [...reasons].map(([reason, count]) => `<button type="button" class="cp-reason ${reasonFilter === reason ? 'active' : ''}" data-cp-reason="${esc(reason)}"><span>${esc(reason)}</span><b>${count}</b></button>`).join('') : `<p class="cp-allgood">${ic('badge-check', 18)} ไม่พบปัญหาในไฟล์</p>`;
      return `<aside class="cp-side"><div class="cp-file">${fileLine}</div><div class="cp-stats"><button type="button" data-cp-filter="all" class="cp-stat ${filter === 'all' && !reasonFilter ? 'active' : ''}"><b>${counts.all}</b><span>แถวในไฟล์</span></button><button type="button" data-cp-filter="ok" class="cp-stat tone-new ${filter === 'ok' ? 'active' : ''}"><b>${importable}</b><span>นำเข้าได้${counts.update ? ` (อัปเดต ${counts.update})` : ''}</span></button><button type="button" data-cp-filter="skip" class="cp-stat tone-skip ${filter === 'skip' && !reasonFilter ? 'active' : ''}"><b>${counts.skip}</b><span>จะข้าม</span></button></div><h4>สาเหตุที่ข้าม</h4><div class="cp-reasons">${reasonList}</div>${counts.warn ? `<p class="cp-warn-line">${ic('triangle-alert', 14)} มีข้อสังเกต ${counts.warn} แถว (ยังนำเข้าได้)</p>` : ''}</aside><section class="cp-main">${tableHtml()}</section>`;
    }
    if (variant === 'c') {
      const chips = head.map((label, index) => `<span class="cp-chip ${used(index) ? 'on' : 'off'}">${ic(used(index) ? 'check' : 'minus', 12)}${esc(label)}</span>`).join('');
      return `<div class="cp-file">${fileLine}</div><div class="cp-chips"><small>หัวตารางในไฟล์</small>${chips}</div>${tabs()}${tableHtml()}`;
    }
    return `<div class="cp-toolbar"><div class="cp-file">${fileLine}</div>${tabs()}</div>${tableHtml()}`;
  }

  return new Promise(resolve => {
    const modal = document.createElement('div');
    modal.className = `modal-backdrop cp-backdrop cp-v${variant}`;
    const render = () => {
      modal.innerHTML = `<section class="cp-dialog" role="dialog" aria-modal="true" aria-labelledby="cp-title"><header class="cp-head"><div class="cp-head-icon">${ic('table-properties', 22)}</div><div class="cp-head-text"><span class="cp-kicker">ตรวจข้อมูลก่อนนำเข้า</span><h2 id="cp-title">${esc(title)}</h2></div><button type="button" class="cp-close" data-cp-cancel aria-label="ปิด">${ic('x', 18)}</button></header><div class="cp-body">${bodyHtml()}</div>${foot}</section>`;
      createIcons({ icons });
    };
    const close = value => { document.removeEventListener('keydown', onKey); modal.remove(); resolve(value); };
    const onKey = event => { if (event.key === 'Escape') close(false); };
    modal.addEventListener('click', event => {
      if (event.target === modal || event.target.closest('[data-cp-cancel]')) return close(false);
      if (event.target.closest('[data-cp-ok]')) return importable && close(true);
      const filterButton = event.target.closest('[data-cp-filter]');
      if (filterButton) { filter = filterButton.dataset.cpFilter; reasonFilter = ''; return render(); }
      const reasonButton = event.target.closest('[data-cp-reason]');
      if (reasonButton) { const reason = reasonButton.dataset.cpReason; reasonFilter = reasonFilter === reason ? '' : reason; filter = reasonFilter ? 'skip' : 'all'; return render(); }
    });
    document.addEventListener('keydown', onKey);
    document.body.append(modal);
    render();
  });
}
