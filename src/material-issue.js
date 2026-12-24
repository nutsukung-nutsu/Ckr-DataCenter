// ใบเบิกวัสดุ: เบิกหลายรายการจากคลังของหน่วยงานในครั้งเดียว ดูย้อนหลังและพิมพ์ได้
import './material-issue.css';
import { prettySelects } from './pretty-select.js';
import { thaiDate, today } from './material-lots.js';

const amount = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const round = value => Math.round(Number(value) * 1000) / 1000;
const squash = value => String(value || '').toLocaleLowerCase().replace(/\s+/g, '');
// ปีงบประมาณเริ่มเดือนตุลาคม
export const fiscalYear = iso => { const [year, month] = iso.split('-').map(Number); return year + 543 + (month >= 10 ? 1 : 0); };
export const slipNumber = (order, iso) => `${String(order).padStart(4, '0')}/${fiscalYear(iso)}`;

function dialog(html) {
  const modal = document.createElement('div'); modal.className = 'modal-backdrop'; modal.innerHTML = html; document.body.append(modal);
  const close = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = event => { if (event.key === 'Escape' && [...document.querySelectorAll('.modal-backdrop')].at(-1) === modal && !event.defaultPrevented) close(); };
  document.addEventListener('keydown', onKey);
  modal.addEventListener('click', event => { if (event.target.closest('[data-close]')) close(); });
  return { modal, close };
}

// tools: { icon, h, renderIcons, toast, thumb, loadImages }
// pool = วัสดุทั้งหมดของคลังนี้, start = รายการที่เลือกไว้, onSubmit(slip) คืนข้อความผิดพลาดหรือค่าว่าง
export function openIssue({ store, pool, start, departments, people, userName, note, onSubmit }, tools) {
  const { icon, h, renderIcons, toast, thumb, loadImages } = tools;
  const lines = new Map(start.map(item => [String(item.id), 1])); const find = id => pool.find(item => String(item.id) === id);
  const option = (value, on, ic) => `<option value="${h(value)}" ${on ? 'selected' : ''} data-icon="${ic}">${h(value)}</option>`;
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal" role="dialog" aria-modal="true" aria-labelledby="mi-title"><header class="af-head"><div class="af-head-icon">${icon('package-minus', 22)}</div><div class="af-head-text"><h2 id="mi-title">เบิกวัสดุ</h2><p>จากคลัง${h(store)}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header>
    <form class="af-form"><div class="af-body"><section class="af-section mi-items"><div class="mi-items-head"><h3>รายการที่เบิก <b></b></h3><div class="mi-find"><label class="search-box">${icon('search', 16)}<input type="search" placeholder="ค้นหาเพื่อเพิ่มรายการ" aria-label="ค้นหาเพื่อเพิ่มรายการ" autocomplete="off" /></label><div class="mi-found" hidden></div></div></div><div class="mi-lines"></div></section>
    <section class="af-section"><h3 class="mi-h">ผู้เบิกและการใช้งาน</h3><div class="form-grid af-grid"><div class="field"><label class="field-label">ผู้เบิก <b>*</b></label><select name="requester" data-soft data-find="ค้นหาหรือพิมพ์ชื่อผู้เบิก" data-add="ใช้ชื่อผู้เบิก"><option value="" data-placeholder>เลือกหรือพิมพ์ชื่อผู้เบิก</option>${[...new Set([userName, ...people].filter(Boolean))].map(name => option(name, name === userName, 'user-round')).join('')}</select></div><div class="field"><label class="field-label">นำไปใช้ที่หน่วยงาน <b>*</b></label><select name="department" data-soft data-find="ค้นหาหน่วยงาน">${[...new Set([store, ...departments])].map(name => option(name, name === store, 'landmark')).join('')}</select></div><div class="field"><label class="field-label">วันที่เบิก <b>*</b></label><input type="date" name="issued_on" value="${today()}" max="${today()}" required /></div><div class="field"><label class="field-label">นำไปใช้งาน</label><input name="purpose" maxlength="200" placeholder="เช่น จัดประชุมวิชาการ (ถ้ามี)" /></div></div></section></div>
    <div class="modal-actions af-foot"><span class="mi-sum" aria-live="polite"></span><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">${icon('check', 16)} ยืนยันการเบิก</button></div></form></section>`);
  const $ = selector => modal.querySelector(selector); const box = $('.mi-lines'); const found = $('.mi-found'); const search = $('.mi-find input'); const form = $('form');
  prettySelects(modal);
  const problem = (item, quantity) => !(quantity > 0) ? 'ใส่จำนวนมากกว่าศูนย์' : quantity > Number(item.quantity) ? `มีให้เบิก ${amount(item.quantity)} ${item.unit}` : '';
  function after(item, quantity) {
    const wrong = problem(item, quantity); if (wrong) return `<span class="bad">${h(wrong)}</span>`;
    const left = round(Number(item.quantity) - quantity); const low = left <= Number(item.minimum_quantity);
    return `<span class="${low ? 'low' : ''}">เหลือหลังเบิก <b>${amount(left)}</b> ${h(item.unit)}${left === 0 ? ' (หมด)' : low ? ' <span class="mi-min">ถึงขั้นต่ำแล้ว</span>' : ''}</span>`;
  }
  function refresh(id) {
    const row = box.querySelector(`[data-line="${CSS.escape(id)}"]`); const item = find(id); const quantity = lines.get(id);
    row.querySelector('.mi-left').innerHTML = after(item, quantity); row.classList.toggle('wrong', Boolean(problem(item, quantity)));
    row.querySelector('[data-step="-1"]').disabled = quantity <= 1; row.querySelector('[data-step="1"]').disabled = quantity + 1 > Number(item.quantity); total();
  }
  function total() {
    const wrong = [...lines].filter(([id, quantity]) => problem(find(id), quantity)).length;
    $('.mi-items-head b').textContent = `${lines.size} รายการ`; $('.mi-sum').innerHTML = !lines.size ? 'ยังไม่มีรายการ' : wrong ? `<span class="bad">จำนวนไม่ถูกต้อง ${wrong} รายการ</span>` : `เบิก <b>${lines.size}</b> รายการ`;
    $('[type=submit]').disabled = !lines.size || wrong > 0;
  }
  function draw() {
    const target = form.elements.department.value;
    box.innerHTML = [...lines].map(([id, quantity]) => { const item = find(id); const other = item.reserved_for && item.reserved_for !== target; return `<div class="mi-line" data-line="${h(id)}">${thumb(item)}<div class="mi-name"><strong>${h(item.name)}</strong><small>${h(item.sku || '')} · คงเหลือ ${amount(item.quantity)} ${h(item.unit)}</small>${other ? `<small class="mi-lock">${icon('lock', 12)} สงวนไว้ให้${h(item.reserved_for)}</small>` : ''}${note(item)}</div><div class="mi-qty"><button type="button" data-step="-1" aria-label="ลดจำนวน ${h(item.name)}">${icon('minus', 16)}</button><input type="number" min="0.001" step="any" max="${Number(item.quantity)}" inputmode="decimal" value="${quantity}" aria-label="จำนวนที่เบิก ${h(item.name)}" /><button type="button" data-step="1" aria-label="เพิ่มจำนวน ${h(item.name)}">${icon('plus', 16)}</button><span>${h(item.unit)}</span></div><div class="mi-left" aria-live="polite"></div><button type="button" class="mi-drop" data-drop aria-label="นำ ${h(item.name)} ออก">${icon('trash-2', 17)}</button></div>`; }).join('') || `<p class="mi-none">${icon('package-open', 24)} ยังไม่มีรายการ ค้นหาวัสดุด้านบนเพื่อเพิ่ม</p>`;
    renderIcons(); [...lines.keys()].forEach(refresh); total(); loadImages();
  }
  function suggest() {
    const word = squash(search.value); found.hidden = !word; if (!word) return;
    const list = pool.filter(item => !lines.has(String(item.id)) && squash(`${item.name} ${item.sku}`).includes(word)).sort((a, b) => (Number(b.quantity) > 0) - (Number(a.quantity) > 0)).slice(0, 7);
    found.innerHTML = list.map(item => `<button type="button" data-add-item="${h(item.id)}" ${Number(item.quantity) > 0 ? '' : 'disabled'}>${thumb(item)}<span><strong>${h(item.name)}</strong><small>${Number(item.quantity) > 0 ? `คงเหลือ ${amount(item.quantity)} ${h(item.unit)}` : 'ไม่มียอดให้เบิก'}</small></span>${icon('plus', 16)}</button>`).join('') || '<p>ไม่พบวัสดุ หรืออยู่ในรายการแล้ว</p>';
    renderIcons(); loadImages();
  }
  search.addEventListener('input', suggest); search.addEventListener('focus', suggest);
  search.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); found.querySelector('button:not(:disabled)')?.click(); } else if (event.key === 'Escape' && search.value) { event.preventDefault(); search.value = ''; suggest(); } });
  modal.addEventListener('pointerdown', event => { if (!event.target.closest('.mi-find')) found.hidden = true; });
  found.addEventListener('click', event => { const button = event.target.closest('[data-add-item]'); if (!button) return; lines.set(button.dataset.addItem, 1); search.value = ''; found.hidden = true; draw(); search.focus({ preventScroll: true }); found.hidden = true; });
  box.addEventListener('click', event => {
    const row = event.target.closest('[data-line]'); if (!row) return; const id = row.dataset.line; const step = event.target.closest('[data-step]');
    if (event.target.closest('[data-drop]')) { lines.delete(id); draw(); } else if (step) { lines.set(id, round(Math.max(1, (lines.get(id) || 0) + Number(step.dataset.step)))); row.querySelector('input').value = lines.get(id); refresh(id); }
  });
  box.addEventListener('input', event => { const id = event.target.closest('[data-line]').dataset.line; lines.set(id, round(event.target.value)); refresh(id); });
  box.addEventListener('focusin', event => { if (event.target.matches('input')) event.target.select(); });
  form.elements.department.addEventListener('change', draw);
  form.addEventListener('submit', async event => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const submit = $('[type=submit]');
    if (!String(data.requester || '').trim()) return toast('เลือกหรือพิมพ์ชื่อผู้เบิก', true);
    const locked = [...lines.keys()].map(find).find(item => item.reserved_for && item.reserved_for !== data.department);
    if (locked) return toast(`${locked.name} สงวนไว้ให้${locked.reserved_for}`, true);
    submit.disabled = true;
    const wrong = await onSubmit({ store, department: data.department, requester: data.requester.trim(), issued_on: data.issued_on, purpose: data.purpose.trim(), lines: [...lines].map(([id, quantity]) => ({ material_id: find(id).id, sku: find(id).sku, name: find(id).name, unit: find(id).unit, quantity })) });
    if (wrong) { submit.disabled = false; return toast(wrong, true); }
    close();
  });
  draw();
}

const slipTable = (slip, h) => `<table><thead><tr><th>ลำดับ</th><th>รหัส</th><th>รายการ</th><th>จำนวน</th><th>หน่วย</th></tr></thead><tbody>${slip.lines.map((line, index) => `<tr><td>${index + 1}</td><td>${h(line.sku || '')}</td><td>${h(line.name)}</td><td>${amount(line.quantity)}</td><td>${h(line.unit)}</td></tr>`).join('')}</tbody></table>`;
const slipFacts = (slip, h) => [['วันที่เบิก', thaiDate(slip.issued_on, 'long')], ['ผู้เบิก', slip.requester], ['เบิกจากคลัง', slip.store], ['นำไปใช้ที่', slip.department], ['นำไปใช้งาน', slip.purpose || '—']].map(([label, value]) => `<div><span>${label}</span><strong>${h(value)}</strong></div>`).join('');

export function printSlip(slip, h) {
  document.querySelector('#mi-print')?.remove(); const root = document.createElement('div'); root.id = 'mi-print';
  root.innerHTML = `<h1>ใบเบิกวัสดุ</h1><p class="org">วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</p><p class="no">เลขที่ ${h(slip.number)}</p><div class="facts">${slipFacts(slip, h)}</div>${slipTable(slip, h)}<p class="count">รวม ${slip.lines.length} รายการ</p><div class="signs">${['ผู้เบิก', 'ผู้จ่ายวัสดุ', 'ผู้อนุมัติ'].map((role, n) => `<div><i></i><span>(${n ? '................................................' : h(slip.requester)})</span><b>${role}</b><span>วันที่ ........ / ........ / ............</span></div>`).join('')}</div>`;
  document.body.append(root); document.body.classList.add('mi-printing');
  window.addEventListener('afterprint', () => { document.body.classList.remove('mi-printing'); root.remove(); }, { once: true });
  window.print();
}
export function openSlip(slip, { icon, h, renderIcons }, fresh = false) {
  const { modal } = dialog(`<section class="asset-modal materials-modal af axd mi-modal mi-view" role="dialog" aria-modal="true" aria-label="ใบเบิกเลขที่ ${h(slip.number)}"><header class="af-head axd-head"><div class="axd-head-text"><h2>${fresh ? 'เบิกวัสดุเรียบร้อย' : 'ใบเบิกวัสดุ'}</h2><p>เลขที่ ${h(slip.number)}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header><div class="af-body"><div class="mi-facts">${slipFacts(slip, h)}</div><div class="mi-table">${slipTable(slip, h)}</div></div><div class="modal-actions af-foot"><button type="button" class="button secondary" data-close>ปิด</button><button type="button" class="button primary" data-print>${icon('printer', 16)} พิมพ์ใบเบิก</button></div></section>`);
  renderIcons(); modal.querySelector('[data-print]').addEventListener('click', () => printSlip(slip, h));
}
export function slipsHtml(slips, { icon, h }) {
  if (!slips.length) return `<div class="ms-empty">${icon('file-text', 28)}<span>ยังไม่มีใบเบิกของคลังนี้</span></div>`;
  return `<table class="ms-table mi-slips"><thead><tr><th>เลขที่</th><th>วันที่เบิก</th><th>รายการ</th><th>ผู้เบิก</th><th>นำไปใช้ที่</th><th>จัดการ</th></tr></thead><tbody>${slips.map(slip => `<tr><td><button type="button" class="ms-open" data-slip="${h(slip.id)}">${h(slip.number)}</button></td><td data-label="วันที่เบิก">${thaiDate(slip.issued_on)}</td><td data-label="รายการ"><strong>${slip.lines.length} รายการ</strong><small class="mi-names">${h(slip.lines.slice(0, 2).map(line => line.name).join(', '))}${slip.lines.length > 2 ? ` และอีก ${slip.lines.length - 2}` : ''}</small></td><td data-label="ผู้เบิก">${h(slip.requester)}</td><td data-label="นำไปใช้ที่">${h(slip.department)}</td><td><div class="ms-actions"><span class="ms-act"><button type="button" class="stock-action view" data-slip="${h(slip.id)}" aria-label="ดูใบเบิก ${h(slip.number)}">${icon('eye', 18)}</button><span class="ms-tip" aria-hidden="true">ดูใบเบิก</span></span><span class="ms-act"><button type="button" class="stock-action edit" data-slip-print="${h(slip.id)}" aria-label="พิมพ์ใบเบิก ${h(slip.number)}">${icon('printer', 18)}</button><span class="ms-tip" aria-hidden="true">พิมพ์</span></span></div></td></tr>`).join('')}</tbody></table>`;
}
