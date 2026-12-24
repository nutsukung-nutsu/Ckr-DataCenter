// ใบเบิกและใบจัดสรรวัสดุ: หลายรายการจากคลังของหน่วยงานในครั้งเดียว ดูย้อนหลังและพิมพ์ได้
// เบิก = นำไปใช้ ยอดออกจากคลัง · จัดสรร = ยอดออกจากคลังนี้ และเข้าคลังของหน่วยงานปลายทางเมื่อหน่วยงานกดรับ
import './material-issue.css';
import { prettySelects } from './pretty-select.js';
import { thaiDate, today } from './material-lots.js';

const amount = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const round = value => Math.round(Number(value) * 1000) / 1000;
const squash = value => String(value || '').toLocaleLowerCase().replace(/\s+/g, '');
// ปีงบประมาณเริ่มเดือนตุลาคม
export const fiscalYear = iso => { const [year, month] = iso.split('-').map(Number); return year + 543 + (month >= 10 ? 1 : 0); };
export const slipNumber = (order, iso, kind = 'issue') => `${KINDS[kind].prefix}${String(order).padStart(4, '0')}/${fiscalYear(iso)}`;
const KINDS = {
  issue: { verb: 'เบิก', slip: 'ใบเบิก', prefix: '', icon: 'package-minus', signs: slip => [['ผู้เบิก', slip.requester], ['ผู้จ่ายวัสดุ'], ['ผู้อนุมัติ']] },
  allocate: { verb: 'จัดสรร', slip: 'ใบจัดสรร', prefix: 'จส ', icon: 'send', signs: slip => [['ผู้จัดสรร', slip.requester], ['ผู้รับวัสดุ', slip.receiver], ['ผู้อนุมัติ']] },
};
const kindOf = slip => KINDS[slip.kind] || KINDS.issue;
// มุมมองของใบต่อคลังที่เปิดอยู่: ใบจัดสรรใบเดียวเป็นขาออกของต้นทาง และขาเข้าของปลายทาง
export const SLIP_VIEWS = {
  issue: { label: 'เบิก', icon: 'package-minus', tone: 'low' },
  sent: { label: 'จัดสรรออก', icon: 'send', tone: 'sent' },
  received: { label: 'รับจัดสรร', icon: 'package-check', tone: 'good' },
};
export const slipView = (slip, store) => (slip.kind !== 'allocate' ? 'issue' : slip.store === store ? 'sent' : 'received');
export const isWaiting = slip => slip.kind === 'allocate' && slip.status === 'pending';
const STATES = { pending: ['รอหน่วยงานรับ', 'low', 'hourglass'], received: ['รับเข้าคลังแล้ว', 'good', 'circle-check'], cancelled: ['ยกเลิกแล้ว', 'none', 'ban'] };
const stateBadge = (slip, store, icon) => {
  if (slip.kind !== 'allocate') return `<span class="ms-badge mi-state good">${icon('circle-check', 13)} เบิกแล้ว</span>`;
  const [label, tone, name] = STATES[slip.status]; return `<span class="ms-badge mi-state ${tone}">${icon(name, 13)} ${isWaiting(slip) && slipView(slip, store) === 'received' ? 'รอรับเข้าคลัง' : label}</span>`;
};
const closedText = slip => `${slip.status === 'cancelled' ? 'ยกเลิก' : 'รับ'}เมื่อ ${thaiDate(new Date(slip.closed_at).toLocaleDateString('sv-SE'))}`;
export const inSlipStore = (slip, store) => slip.store === store || (slip.kind === 'allocate' && slip.department === store);

export function dialog(html) {
  const modal = document.createElement('div'); modal.className = 'modal-backdrop'; modal.innerHTML = html; document.body.append(modal);
  const close = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = event => { if (event.key === 'Escape' && [...document.querySelectorAll('.modal-backdrop')].at(-1) === modal && !event.defaultPrevented) close(); };
  document.addEventListener('keydown', onKey);
  modal.addEventListener('click', event => { if (event.target.closest('[data-close]')) close(); });
  return { modal, close };
}

// tools: { icon, h, renderIcons, toast, thumb, loadImages }
// pool = วัสดุทั้งหมดของคลังนี้, start = รายการที่เลือกไว้, onSubmit(slip) คืนข้อความผิดพลาดหรือค่าว่าง
// เฉพาะการจัดสรร: heldBy(วัสดุ, หน่วยงาน) = ยอดที่คลังปลายทางมีอยู่
export function openIssue({ kind = 'issue', heldBy, store, pool, start, departments, people, userName, note, onSubmit }, tools) {
  const { icon, h, renderIcons, toast, thumb, loadImages } = tools;
  const { verb, icon: kindIcon } = KINDS[kind]; const moving = kind === 'allocate';
  const lines = new Map(start.map(item => [String(item.id), 1])); const find = id => pool.find(item => String(item.id) === id);
  const option = (value, on, ic) => `<option value="${h(value)}" ${on ? 'selected' : ''} data-icon="${ic}">${h(value)}</option>`;
  const targets = [...new Set(moving ? departments : [store, ...departments])].filter(name => !moving || name !== store);
  const field = (label, control, need = false) => `<div class="field"><label class="field-label">${label}${need ? ' <b>*</b>' : ''}</label>${control}</div>`;
  const dateField = field(`วันที่${verb}`, `<input type="date" name="issued_on" value="${today()}" max="${today()}" required />`, true);
  const fields = moving
    ? field('จัดสรรให้หน่วยงาน', `<select name="department" data-soft data-find="ค้นหาหน่วยงาน"><option value="" data-placeholder>เลือกหน่วยงานที่รับ</option>${targets.map(name => option(name, false, 'landmark')).join('')}</select>`, true)
      + dateField
      + field('หมายเหตุ', '<input name="purpose" maxlength="200" placeholder="เช่น จัดสรรประจำไตรมาส (ถ้ามี)" />')
    : field('ผู้เบิก', `<select name="requester" data-soft data-find="ค้นหาหรือพิมพ์ชื่อผู้เบิก" data-add="ใช้ชื่อผู้เบิก"><option value="" data-placeholder>เลือกหรือพิมพ์ชื่อผู้เบิก</option>${[...new Set([userName, ...people].filter(Boolean))].map(name => option(name, name === userName, 'user-round')).join('')}</select>`, true)
      + field('นำไปใช้ที่หน่วยงาน', `<select name="department" data-soft data-find="ค้นหาหน่วยงาน">${targets.map(name => option(name, name === store, 'landmark')).join('')}</select>`, true) + dateField
      + field('นำไปใช้งาน', '<input name="purpose" maxlength="200" placeholder="เช่น จัดประชุมวิชาการ (ถ้ามี)" />');
  const itemsPart = `<section class="af-section mi-items"><div class="mi-items-head"><h3>รายการที่${verb} <b></b></h3><div class="mi-find"><label class="search-box">${icon('search', 16)}<input type="search" placeholder="ค้นหาเพื่อเพิ่มรายการ" aria-label="ค้นหาเพื่อเพิ่มรายการ" autocomplete="off" /></label><div class="mi-found" hidden></div></div></div><div class="mi-lines"></div></section>`;
  const formPart = `<section class="af-section"><h3 class="mi-h">${moving ? 'หน่วยงานที่รับ' : 'ผู้เบิกและการใช้งาน'}</h3><div class="form-grid af-grid">${fields}</div>${moving ? `<p class="mi-flow">${icon('info', 16)}<span>ยอดออกจากคลังนี้ทันที และเข้าคลังของหน่วยงานพร้อมวันหมดอายุเมื่อหน่วยงานกดรับ ก่อนกดรับยังยกเลิกได้</span></p>` : ''}</section>`;
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal" role="dialog" aria-modal="true" aria-labelledby="mi-title"><header class="af-head"><div class="af-head-icon">${icon(kindIcon, 22)}</div><div class="af-head-text"><h2 id="mi-title">${moving ? 'จัดสรรให้หน่วยงาน' : 'เบิกวัสดุ'}</h2><p>จากคลัง${h(store)}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header>
    <form class="af-form"><div class="af-body">${moving ? formPart + itemsPart : itemsPart + formPart}</div>
    <div class="modal-actions af-foot"><span class="mi-sum" aria-live="polite"></span><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">${icon('check', 16)} ยืนยันการ${verb}</button></div></form></section>`);
  const $ = selector => modal.querySelector(selector); const box = $('.mi-lines'); const found = $('.mi-found'); const search = $('.mi-find input'); const form = $('form');
  prettySelects(modal);
  const problem = (item, quantity) => !(quantity > 0) ? 'ใส่จำนวนมากกว่าศูนย์' : quantity > Number(item.quantity) ? `มีให้${verb} ${amount(item.quantity)} ${item.unit}` : '';
  function after(item, quantity) {
    const wrong = problem(item, quantity); if (wrong) return `<span class="bad">${h(wrong)}</span>`;
    const left = round(Number(item.quantity) - quantity); const low = left <= Number(item.minimum_quantity);
    const target = moving && form.elements.department.value;
    return `<span class="${low ? 'low' : ''}">เหลือหลัง${verb} <b>${amount(left)}</b> ${h(item.unit)}${left === 0 ? ' (หมด)' : low ? ' <span class="mi-min">ถึงขั้นต่ำแล้ว</span>' : ''}</span>${target ? `<span class="mi-then">ปลายทางมีอยู่ <b>${amount(heldBy(item, target))}</b> ${h(item.unit)}</span>` : ''}`;
  }
  function refresh(id) {
    const row = box.querySelector(`[data-line="${CSS.escape(id)}"]`); const item = find(id); const quantity = lines.get(id);
    row.querySelector('.mi-left').innerHTML = after(item, quantity); row.classList.toggle('wrong', Boolean(problem(item, quantity)));
    row.querySelector('[data-step="-1"]').disabled = quantity <= 1; row.querySelector('[data-step="1"]').disabled = quantity + 1 > Number(item.quantity); total();
  }
  function total() {
    const wrong = [...lines].filter(([id, quantity]) => problem(find(id), quantity)).length;
    $('.mi-items-head b').textContent = `${lines.size} รายการ`; $('.mi-sum').innerHTML = !lines.size ? 'ยังไม่มีรายการ' : wrong ? `<span class="bad">จำนวนไม่ถูกต้อง ${wrong} รายการ</span>` : `${verb} <b>${lines.size}</b> รายการ`;
    $('[type=submit]').disabled = !lines.size || wrong > 0;
  }
  function draw() {
    const target = form.elements.department.value;
    box.innerHTML = [...lines].map(([id, quantity]) => { const item = find(id); const other = target && item.reserved_for && item.reserved_for !== target; return `<div class="mi-line" data-line="${h(id)}">${thumb(item)}<div class="mi-name"><strong>${h(item.name)}</strong><small>${h(item.sku || '')} · คงเหลือ ${amount(item.quantity)} ${h(item.unit)}</small>${other ? `<small class="mi-lock">${icon('lock', 12)} สงวนไว้ให้${h(item.reserved_for)}</small>` : ''}${note(item)}</div><div class="mi-qty"><button type="button" data-step="-1" aria-label="ลดจำนวน ${h(item.name)}">${icon('minus', 16)}</button><input type="number" min="0.001" step="any" max="${Number(item.quantity)}" inputmode="decimal" value="${quantity}" aria-label="จำนวนที่${verb} ${h(item.name)}" /><button type="button" data-step="1" aria-label="เพิ่มจำนวน ${h(item.name)}">${icon('plus', 16)}</button><span>${h(item.unit)}</span></div><div class="mi-left" aria-live="polite"></div><button type="button" class="mi-drop" data-drop aria-label="นำ ${h(item.name)} ออก">${icon('trash-2', 17)}</button></div>`; }).join('') || `<p class="mi-none">${icon('package-open', 24)} ยังไม่มีรายการ ค้นหาวัสดุด้านบนเพื่อเพิ่ม</p>`;
    renderIcons(); [...lines.keys()].forEach(refresh); total(); loadImages();
  }
  function suggest() {
    const word = squash(search.value); found.hidden = !word; if (!word) return;
    const list = pool.filter(item => !lines.has(String(item.id)) && squash(`${item.name} ${item.sku}`).includes(word)).sort((a, b) => (Number(b.quantity) > 0) - (Number(a.quantity) > 0)).slice(0, 7);
    found.innerHTML = list.map(item => `<button type="button" data-add-item="${h(item.id)}" ${Number(item.quantity) > 0 ? '' : 'disabled'}>${thumb(item)}<span><strong>${h(item.name)}</strong><small>${Number(item.quantity) > 0 ? `คงเหลือ ${amount(item.quantity)} ${h(item.unit)}` : `ไม่มียอดให้${verb}`}</small></span>${icon('plus', 16)}</button>`).join('') || '<p>ไม่พบวัสดุ หรืออยู่ในรายการแล้ว</p>';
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
    if (moving && !data.department) return toast('เลือกหน่วยงานที่รับจัดสรร', true);
    if (!moving && !String(data.requester || '').trim()) return toast('เลือกหรือพิมพ์ชื่อผู้เบิก', true);
    const locked = [...lines.keys()].map(find).find(item => item.reserved_for && item.reserved_for !== data.department);
    if (locked) return toast(`${locked.name} สงวนไว้ให้${locked.reserved_for}`, true);
    submit.disabled = true;
    const wrong = await onSubmit({ kind, store, department: data.department, requester: moving ? userName || '' : data.requester.trim(), issued_on: data.issued_on, purpose: data.purpose.trim(), lines: [...lines].map(([id, quantity]) => ({ material_id: find(id).id, sku: find(id).sku, name: find(id).name, unit: find(id).unit, quantity })) });
    if (wrong) { submit.disabled = false; return toast(wrong, true); }
    close();
  });
  draw();
}

const slipTable = (slip, h) => `<table><thead><tr><th>ลำดับ</th><th>รหัส</th><th>รายการ</th><th>จำนวน</th><th>หน่วย</th></tr></thead><tbody>${slip.lines.map((line, index) => `<tr><td>${index + 1}</td><td>${h(line.sku || '')}</td><td>${h(line.name)}</td><td>${amount(line.quantity)}</td><td>${h(line.unit)}</td></tr>`).join('')}</tbody></table>`;
const slipFacts = (slip, h) => (slip.kind === 'allocate'
  ? [['วันที่จัดสรร', thaiDate(slip.issued_on, 'long')], ['ผู้จัดสรร', slip.requester || '—'], ['ผู้รับวัสดุ', slip.receiver || '—'], ['จากคลัง', slip.store], ['ให้หน่วยงาน', slip.department], ['หมายเหตุ', slip.purpose || '—'], ...(slip.closed_at ? [['สถานะ', `${STATES[slip.status][0]} (${closedText(slip)}${slip.closed_by ? ` โดย ${slip.closed_by}` : ''})`]] : [])]
  : [['วันที่เบิก', thaiDate(slip.issued_on, 'long')], ['ผู้เบิก', slip.requester], ['เบิกจากคลัง', slip.store], ['นำไปใช้ที่', slip.department], ['นำไปใช้งาน', slip.purpose || '—']])
  .map(([label, value]) => `<div><span>${label}</span><strong>${h(value)}</strong></div>`).join('');

export function printSlip(slip, h) {
  document.querySelector('#mi-print')?.remove(); const root = document.createElement('div'); root.id = 'mi-print';
  root.innerHTML = `<h1>${kindOf(slip).slip}วัสดุ</h1><p class="org">วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</p><p class="no">เลขที่ ${h(slip.number)}</p><div class="facts">${slipFacts(slip, h)}</div>${slipTable(slip, h)}<p class="count">รวม ${slip.lines.length} รายการ</p><div class="signs">${kindOf(slip).signs(slip).map(([role, name]) => `<div><i></i><span>(${name ? h(name) : '................................................'})</span><b>${role}</b><span>วันที่ ........ / ........ / ............</span></div>`).join('')}</div>`;
  document.body.append(root); document.body.classList.add('mi-printing');
  window.addEventListener('afterprint', () => { document.body.classList.remove('mi-printing'); root.remove(); }, { once: true });
  window.print();
}
// เลือกวัสดุจากรายการกลางเพื่อรับเข้าคลังของหน่วยงาน ใช้เมื่อคลังยังไม่เคยมีวัสดุนั้น
const PICKER_LIMIT = 40;
export function openPicker({ store, items, held, onPick }, { icon, h, renderIcons, thumb, loadImages }) {
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal mi-picker" role="dialog" aria-modal="true" aria-labelledby="mp-title"><header class="af-head"><div class="af-head-icon">${icon('package-plus', 22)}</div><div class="af-head-text"><h2 id="mp-title">รับวัสดุเข้าคลัง</h2><p>เลือกวัสดุที่จะรับเข้าคลัง${h(store)}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header><div class="af-body"><label class="search-box">${icon('search', 16)}<input type="search" placeholder="ค้นหาชื่อ รุ่น รหัส หรือประเภท" aria-label="ค้นหาวัสดุ" autocomplete="off" /></label><div class="mi-found mi-pickable"></div></div></section>`);
  const search = modal.querySelector('input'); const box = modal.querySelector('.mi-pickable');
  const draw = () => {
    const word = squash(search.value); const list = items.filter(item => squash([item.name, item.sku, item.category, item.material_type].join(' ')).includes(word));
    box.innerHTML = list.slice(0, PICKER_LIMIT).map(item => `<button type="button" data-item="${h(item.id)}">${thumb(item)}<span><strong>${h(item.name)}</strong><small>${h([item.sku, item.material_type || item.category].filter(Boolean).join(' · '))}</small></span><small>${h(held(item))}</small>${icon('chevron-right', 17)}</button>`).join('') + (list.length > PICKER_LIMIT ? `<p>แสดง ${PICKER_LIMIT} จาก ${list.length} รายการ พิมพ์ค้นหาเพื่อดูรายการอื่น</p>` : list.length ? '' : '<p>ไม่พบวัสดุนี้ในรายการกลาง แจ้งเจ้าหน้าที่พัสดุหรือไอทีให้เพิ่มรายการ</p>');
    renderIcons(); loadImages();
  };
  search.addEventListener('input', draw); draw(); search.focus();
  box.addEventListener('click', event => { const button = event.target.closest('[data-item]'); if (!button) return; close(); onPick(items.find(item => String(item.id) === button.dataset.item)); });
}
// closing = { receive, cancel, people, userName, onClose(action, receiver) } ปิดใบจัดสรรที่รอรับ คืนข้อความผิดพลาดหรือค่าว่าง
export function openSlip(slip, { icon, h, renderIcons, toast }, { fresh = false, closing = {} } = {}) {
  const { verb, slip: name } = kindOf(slip); const receive = isWaiting(slip) && closing.receive; const cancel = isWaiting(slip) && closing.cancel;
  const receiveForm = receive ? `<section class="mi-receive"><h3>${icon('package-check', 19)} รับเข้าคลัง${h(slip.department)}</h3><p>ตรวจนับให้ครบตามรายการด้านล่างก่อนกดรับ</p><div class="field"><label class="field-label">ผู้รับวัสดุ <b>*</b></label><select name="receiver" data-soft data-find="ค้นหาหรือพิมพ์ชื่อผู้รับ" data-add="ใช้ชื่อผู้รับ"><option value="" data-placeholder>เลือกหรือพิมพ์ชื่อผู้รับ</option>${[...new Set([closing.userName, ...closing.people].filter(Boolean))].map(person => `<option value="${h(person)}" ${person === closing.userName ? 'selected' : ''} data-icon="user-round">${h(person)}</option>`).join('')}</select></div></section>` : '';
  const title = fresh ? `${verb}วัสดุเรียบร้อย` : receive ? 'รับการจัดสรร' : `${name}วัสดุ`;
  const state = isWaiting(slip) && !receive ? `<p class="mi-wait">${icon('hourglass', 17)}<span>รอ${h(slip.department)}กดรับ ยอดจึงจะเข้าคลังของหน่วยงาน</span></p>` : '';
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af axd mi-modal mi-view" role="dialog" aria-modal="true" aria-label="${name}เลขที่ ${h(slip.number)}"><header class="af-head axd-head"><div class="axd-head-text"><h2>${title}</h2><p>เลขที่ ${h(slip.number)}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header><div class="af-body">${state}${receiveForm}<div class="mi-facts">${slipFacts(slip, h)}</div><div class="mi-table">${slipTable(slip, h)}</div></div><div class="modal-actions af-foot">${cancel ? `<button type="button" class="button secondary mi-cancel" data-cancel>${icon('undo-2', 16)} <span>ยกเลิกการจัดสรร</span></button>` : ''}<button type="button" class="button secondary" data-close>ปิด</button><button type="button" class="button ${receive ? 'secondary' : 'primary'}" data-print>${icon('printer', 16)} พิมพ์${name}</button>${receive ? `<button type="button" class="button primary" data-receive>${icon('package-check', 16)} รับเข้าคลัง</button>` : ''}</div></section>`);
  prettySelects(modal); renderIcons(); modal.querySelector('[data-print]').addEventListener('click', () => printSlip(slip, h));
  const finish = async (button, action, receiver) => { button.disabled = true; const wrong = await closing.onClose(action, receiver); if (wrong) { button.disabled = false; return toast(wrong, true); } close(); };
  modal.querySelector('[data-receive]')?.addEventListener('click', event => { const receiver = modal.querySelector('[name=receiver]').value.trim(); if (!receiver) return toast('เลือกหรือพิมพ์ชื่อผู้รับวัสดุ', true); finish(event.currentTarget, 'receive', receiver); });
  // กดครั้งแรกถามยืนยัน กดซ้ำจึงยกเลิกจริง
  modal.querySelector('[data-cancel]')?.addEventListener('click', event => { const button = event.currentTarget; if (button.classList.contains('sure')) return finish(button, 'cancel'); button.classList.add('sure'); button.querySelector('span').textContent = 'ยืนยันยกเลิก ยอดกลับเข้าคลังเดิม'; });
}
// store = คลังที่เปิดดู ใช้บอกว่าใบจัดสรรเป็นขาออกหรือขาเข้า
export function slipsHtml(slips, store, { icon, h }, canReceive = false, none = 'ยังไม่มีใบเบิกของคลังนี้') {
  if (!slips.length) return `<div class="ms-empty">${icon('file-text', 28)}<span>${none}</span></div>`;
  const place = { issue: slip => ['นำไปใช้ที่', slip.department], sent: slip => ['ให้', slip.department], received: slip => ['จาก', slip.store] };
  return `<table class="ms-table mi-slips"><thead><tr><th>เลขที่</th><th>วันที่</th><th>รายการ</th><th>${slips.every(slip => slip.kind === 'allocate') ? 'ผู้จัดสรร' : 'ผู้เบิก / ผู้จัดสรร'}</th><th>หน่วยงาน</th><th>สถานะ</th><th>จัดการ</th></tr></thead><tbody>${slips.map(slip => {
    const key = slipView(slip, store); const view = SLIP_VIEWS[key]; const name = kindOf(slip).slip; const [relation, department] = place[key](slip);
    return `<tr><td><button type="button" class="ms-open" data-slip="${h(slip.id)}">${h(slip.number)}</button><span class="ms-badge mi-kind ${view.tone}">${icon(view.icon, 13)} ${view.label}</span></td><td data-label="วันที่">${thaiDate(slip.issued_on)}</td><td data-label="รายการ"><strong>${slip.lines.length} รายการ</strong><small class="mi-names">${h(slip.lines.slice(0, 2).map(line => line.name).join(', '))}${slip.lines.length > 2 ? ` และอีก ${slip.lines.length - 2}` : ''}</small></td><td data-label="${slip.kind === 'allocate' ? 'ผู้จัดสรร' : 'ผู้เบิก'}">${h(slip.requester || '—')}${slip.receiver ? `<small class="mi-names">ผู้รับ ${h(slip.receiver)}</small>` : ''}</td><td data-label="หน่วยงาน"><small class="mi-names">${relation}</small>${h(department)}</td><td data-label="สถานะ">${stateBadge(slip, store, icon)}${slip.closed_at ? `<small class="mi-names">${closedText(slip)}</small>` : ''}</td><td><div class="ms-actions">${canReceive && isWaiting(slip) && key === 'received' ? `<button type="button" class="button primary mi-take" data-slip="${h(slip.id)}">${icon('package-check', 16)} รับ</button>` : ''}<span class="ms-act"><button type="button" class="stock-action view" data-slip="${h(slip.id)}" aria-label="ดู${name} ${h(slip.number)}">${icon('eye', 18)}</button><span class="ms-tip" aria-hidden="true">ดู${name}</span></span><span class="ms-act"><button type="button" class="stock-action edit" data-slip-print="${h(slip.id)}" aria-label="พิมพ์${name} ${h(slip.number)}">${icon('printer', 18)}</button><span class="ms-tip" aria-hidden="true">พิมพ์</span></span></div></td></tr>`;
  }).join('')}</tbody></table>`;
}
