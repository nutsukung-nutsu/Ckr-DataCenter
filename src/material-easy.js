// หน้าใช้งานง่ายสำหรับหน่วยงาน: ปุ่มงานหลัก รับวัสดุตามใบจัดสรร เบิกใช้โดยเลือกจากภาพ และนับยอด
import './material-easy.css';
import { dialog } from './material-issue.js';
import { prettySelects } from './pretty-select.js';
import { thaiDate, today } from './material-lots.js';
import { categoryLook, typeIcon } from './material-icons.js';

const amount = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const round = value => Math.round(Number(value) * 1000) / 1000;
const squash = value => String(value || '').toLocaleLowerCase().replace(/\s+/g, '');
const PAGE = 48;

const REASONS = ['ใช้ในสำนักงาน', 'การเรียนการสอน', 'จัดประชุม', 'จัดกิจกรรมหรือโครงการ'];

// ready = จำนวนรายการที่มีให้เบิก, waiting = จำนวนใบจัดสรรที่รอกดรับ
export function taskCardsHtml({ icon }, ready, waiting) {
  const card = (key, name, title, text, disabled) => `<button type="button" class="me-card ${key} ${key === 'receive' && waiting ? 'waiting' : ''}" data-task="${key}" ${disabled ? 'disabled' : ''}><span class="me-ic">${icon(name, 28)}</span><span><strong>${title}</strong><small>${text}</small></span>${key === 'receive' && waiting ? `<b class="me-badge">${waiting}</b>` : ''}${icon('chevron-right', 20)}</button>`;
  return `<nav class="me-cards" aria-label="งานหลักของคลัง">${card('receive', 'package-check', 'รับวัสดุเข้าคลัง', waiting ? `มีใบจัดสรรรอรับ ${waiting} ใบ` : 'ยังไม่มีวัสดุจัดสรรมา')}${card('issue', 'hand-helping', 'เบิกมาใช้งาน', ready ? `มีให้เบิก ${ready} รายการ` : 'ยังไม่มีวัสดุให้เบิก', !ready)}${card('count', 'clipboard-check', 'นับยอดคงเหลือ', 'ปรับยอดให้ตรงกับของที่มีจริง')}</nav>`;
}

// ---------- ส่วนที่หน้าต่างรับ เบิก และนับยอดใช้ร่วมกัน ----------
const words = (item, typeOf) => squash([item.name, item.sku, item.category, typeOf(item), item.compatible_models].join(' '));
const headHtml = ({ icon, h }, name, title, store, extra) => `<header class="af-head"><div class="af-head-icon">${icon(name, 24)}</div><div class="af-head-text"><h2 id="me-title">${title}</h2><p>คลัง${h(store)}</p></div>${extra}<button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header>`;
const findHtml = ({ icon }) => `<label class="search-box me-find">${icon('search', 18)}<input type="search" placeholder="ค้นหาชื่อ รุ่น หรือรหัส" aria-label="ค้นหาวัสดุ" autocomplete="off" /></label>`;
// รายการประเภทด้านซ้าย จัดกลุ่มตามหมวดหมู่ บนมือถือเป็นแถบเลื่อนแนวนอน
function railHtml({ icon, h }, items, typeOf, picked) {
  const row = (name, label, ic, n) => `<button type="button" data-type-name="${h(name)}" aria-pressed="${picked === name}">${icon(ic, 18)}<span>${h(label)}</span><b>${n}</b></button>`;
  const groups = [...new Set(items.map(item => item.category))].map(category => { const own = items.filter(item => item.category === category); const types = [...new Set(own.map(typeOf))]; return `<p>${h(category)}</p>${types.map(type => row(`${category}|${type}`, type, typeIcon(type) || categoryLook(category).icon, own.filter(item => typeOf(item) === type).length)).join('')}`; });
  return `<nav class="me-rail" aria-label="ประเภทวัสดุ">${row('', 'ทั้งหมด', 'boxes', items.length)}${groups.join('')}</nav>`;
}
const inType = (item, type, typeOf) => !type || `${item.category}|${typeOf(item)}` === type;
function bindRail(root, onPick) {
  root.querySelectorAll('[data-type-name]').forEach(button => button.addEventListener('click', () => { root.querySelectorAll('[data-type-name]').forEach(other => other.setAttribute('aria-pressed', other === button)); onPick(button.dataset.typeName); }));
}

// items = วัสดุที่เลือกได้, start = รายการที่เลือกไว้แล้ว (ข้ามไปขั้นยืนยัน), typeOf(item) = ประเภท
// onSubmit({ lines, ...ข้อมูลในฟอร์ม }) คืนข้อความผิดพลาดหรือค่าว่าง
export function openEasyIssue({ store, items, start = [], people = [], userName, typeOf, note, onSubmit }, { icon, h, renderIcons, toast, thumb, loadImages }) {
  const lines = new Map(start.map(item => [String(item.id), { quantity: 1 }]));
  const find = id => items.find(item => String(item.id) === id);
  let step = start.length ? 2 : 1; let type = ''; let shown = PAGE; const form = { person: userName || '', reason: '', date: today() };
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal me-modal" role="dialog" aria-modal="true" aria-labelledby="me-title">${headHtml({ icon, h }, 'hand-helping', 'เบิกมาใช้งาน', store, '<ol class="me-steps"><li>เลือกวัสดุ</li><li>ตรวจและยืนยัน</li></ol>')}<form class="af-form" novalidate><div class="af-body"></div><div class="modal-actions af-foot"><div class="me-basket" aria-hidden="true"></div><span class="mi-sum" aria-live="polite"></span><button type="button" class="button secondary" data-back></button><button type="submit" class="button primary"></button></div></form></section>`);
  const $ = selector => modal.querySelector(selector); const body = $('.af-body');

  const limit = item => Number(item.quantity);
  const problem = (item, quantity) => (!(quantity > 0) ? 'ใส่จำนวนมากกว่าศูนย์' : quantity > limit(item) ? `มีให้เบิก ${amount(item.quantity)} ${item.unit}` : '');
  const locked = item => item.reserved_for && item.reserved_for !== store;
  const level = item => (!(Number(item.quantity) > 0) ? (item.counted_at ? 'out' : 'none') : Number(item.quantity) <= Number(item.minimum_quantity) ? 'low' : 'ok');
  const heldText = item => (Number(item.quantity) > 0 ? `คงเหลือ ${amount(item.quantity)} ${h(item.unit)}` : item.counted_at ? 'หมด' : 'ยังไม่มีในคลัง');
  const stepper = item => { const { quantity } = lines.get(String(item.id)); return `<div class="me-qty"><button type="button" data-step="-1" aria-label="ลดจำนวน ${h(item.name)}">${icon(quantity > 1 ? 'minus' : 'trash-2', 18)}</button><input type="number" min="0.001" step="any" inputmode="decimal" value="${quantity}" aria-label="จำนวน ${h(item.name)}" /><button type="button" data-step="1" aria-label="เพิ่มจำนวน ${h(item.name)}" ${quantity + 1 > limit(item) ? 'disabled' : ''}>${icon('plus', 18)}</button></div>`; };

  function setQuantity(id, quantity) { if (quantity > 0) lines.set(id, { quantity: round(quantity) }); else lines.delete(id); }
  function footer() {
    const wrong = [...lines].filter(([id, line]) => problem(find(id), line.quantity)).length;
    $('.mi-sum').innerHTML = !lines.size ? 'แตะภาพวัสดุที่จะนำไปใช้ แตะซ้ำเพื่อเพิ่มจำนวน' : wrong ? `<span class="bad">จำนวนไม่ถูกต้อง ${wrong} รายการ</span>` : `เลือกแล้ว <b>${lines.size}</b> รายการ`;
    const ids = [...lines.keys()]; const key = step === 1 ? ids.join() : ''; const basket = $('.me-basket'); // ภาพย่อของที่เลือกไว้ วาดใหม่เฉพาะเมื่อรายการเปลี่ยน
    if (basket.dataset.key !== key) { basket.dataset.key = key; basket.innerHTML = key ? ids.slice(-4).map(id => thumb(find(id))).join('') + (ids.length > 4 ? `<i>+${ids.length - 4}</i>` : '') : ''; loadImages(); }
    $('[data-back]').innerHTML = step === 1 ? 'ยกเลิก' : `${icon('arrow-left', 17)} เลือกเพิ่ม`;
    const next = $('[type=submit]'); next.disabled = !lines.size || wrong > 0; next.innerHTML = step === 1 ? `ถัดไป ${icon('arrow-right', 17)}` : `${icon('check', 18)} ยืนยันการเบิก`;
    modal.querySelectorAll('.me-steps li').forEach((li, index) => { li.classList.toggle('on', index + 1 === step); li.classList.toggle('done', index + 1 < step); if (index + 1 === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    renderIcons();
  }

  // ---------- ขั้นที่ 1 เลือกจากภาพ ----------
  const tileHtml = item => {
    const on = lines.has(String(item.id)); const stop = locked(item);
    return `<article class="me-tile ${on ? 'on' : ''}" data-tile="${h(item.id)}"><button type="button" class="me-pick" data-pick-item ${stop ? 'disabled' : ''} aria-pressed="${on}">${thumb(item)}<strong>${h(item.name)}</strong><small class="me-held ${stop ? 'none' : level(item)}">${stop ? `เฉพาะ${h(item.reserved_for)}` : heldText(item)}</small>${on || stop ? '' : `<span class="me-plus">${icon('plus', 18)} เลือก</span>`}</button>${on ? `${stepper(item)}<i class="me-tick">${icon('check', 16)}</i>` : ''}</article>`;
  };
  function drawGrid() {
    const word = squash($('.me-find input').value);
    const list = items.filter(item => inType(item, type, typeOf) && words(item, typeOf).includes(word));
    $('.me-grid').innerHTML = list.slice(0, shown).map(tileHtml).join('') || `<p class="me-none">${icon('search-x', 26)}<span>${items.length ? 'ไม่พบวัสดุที่ค้นหา' : 'ยังไม่มีวัสดุในคลัง'}</span></p>`;
    $('.me-more').hidden = list.length <= shown; $('.me-more').textContent = `แสดงเพิ่ม (เหลืออีก ${list.length - shown} รายการ)`;
    renderIcons(); loadImages();
  }
  function drawTile(id) {
    const old = body.querySelector(`[data-tile="${CSS.escape(id)}"]`); if (!old) return;
    const holder = document.createElement('div'); holder.innerHTML = tileHtml(find(id)); const fresh = holder.firstElementChild;
    fresh.querySelector('.ms-thumb').replaceWith(old.querySelector('.ms-thumb')); old.replaceWith(fresh); renderIcons(); // ใช้ภาพเดิมเพื่อไม่ให้กะพริบ
  }
  function drawPick() {
    body.innerHTML = `<div class="me-shop">${railHtml({ icon, h }, items, typeOf, type)}<div class="me-main">${findHtml({ icon })}<div class="me-grid"></div><button type="button" class="button secondary me-more" hidden></button></div></div>`;
    $('.me-find input').addEventListener('input', () => { shown = PAGE; drawGrid(); });
    $('.me-more').addEventListener('click', () => { shown += PAGE; drawGrid(); });
    bindRail(body, name => { type = name; shown = PAGE; drawGrid(); $('.me-main').scrollTop = 0; });
    drawGrid();
  }

  // ---------- ขั้นที่ 2 ตรวจและยืนยัน ----------
  const lineHtml = id => {
    const item = find(id); const line = lines.get(id); const wrong = problem(item, line.quantity); const left = round(Number(item.quantity) - line.quantity);
    return `<div class="me-line ${wrong ? 'wrong' : ''}" data-line="${h(id)}">${thumb(item)}<div class="mi-name"><strong>${h(item.name)}</strong><small class="me-after">${wrong ? `<span class="bad">${h(wrong)}</span>` : `เหลือในคลัง <b>${amount(left)}</b> ${h(item.unit)}`}</small>${note(item)}</div><div class="me-count">${stepper(item)}<span>${h(item.unit)}</span></div></div>`;
  };
  function drawConfirm() {
    const pills = `<div class="me-pills" role="group" aria-label="เลือกข้อความสำเร็จรูป">${REASONS.map(text => `<button type="button" data-reason="${h(text)}" aria-pressed="${form.reason === text}">${h(text)}</button>`).join('')}</div>`;
    const person = `<div class="field"><label class="field-label">ผู้เบิก <b>*</b></label><select name="person" data-soft data-find="ค้นหาหรือพิมพ์ชื่อผู้เบิก" data-add="ใช้ชื่อผู้เบิก"><option value="" data-placeholder>เลือกหรือพิมพ์ชื่อผู้เบิก</option>${[...new Set([form.person, userName, ...people].filter(Boolean))].map(name => `<option value="${h(name)}" ${name === form.person ? 'selected' : ''} data-icon="user-round">${h(name)}</option>`).join('')}</select></div>`;
    const date = `<div class="field"><label class="field-label">วันที่เบิก <b>*</b></label><input type="date" name="date" value="${form.date}" max="${today()}" /></div>`;
    body.innerHTML = `<div class="me-check"><section class="af-section"><div class="me-lines">${[...lines.keys()].map(lineHtml).join('')}</div></section><section class="af-section"><div class="field me-reason"><label class="field-label" for="me-reason">นำไปใช้งานอะไร</label>${pills}<input id="me-reason" name="reason" maxlength="200" value="${h(form.reason)}" placeholder="เลือกด้านบน หรือพิมพ์เอง (ถ้ามี)" /></div><div class="form-grid af-grid">${person + date}</div></section></div>`;
    prettySelects(body); renderIcons(); loadImages();
  }
  function drawLine(id) {
    const old = body.querySelector(`[data-line="${CSS.escape(id)}"]`); const holder = document.createElement('div'); holder.innerHTML = lineHtml(id); const fresh = holder.firstElementChild;
    fresh.querySelector('.ms-thumb').replaceWith(old.querySelector('.ms-thumb')); old.replaceWith(fresh); renderIcons();
  }
  function draw() { body.classList.toggle('me-picking', step === 1); if (step === 1) drawPick(); else drawConfirm(); footer(); body.scrollTop = 0; }

  body.addEventListener('click', event => {
    const reason = event.target.closest('[data-reason]'); if (reason) { form.reason = body.querySelector('[name=reason]').value = reason.dataset.reason; markReason(); return; }
    const holder = event.target.closest('[data-tile],[data-line]'); if (!holder) return; const id = holder.dataset.tile || holder.dataset.line; const button = event.target.closest('[data-step]');
    const add = event.target.closest('[data-pick-item]') ? 1 : button ? Number(button.dataset.step) : 0; if (!add) return;
    const next = round((lines.get(id)?.quantity || 0) + add); if (next > limit(find(id))) return toast(`มีให้เบิก ${amount(find(id).quantity)} ${find(id).unit}`, true);
    setQuantity(id, next);
    if (holder.dataset.tile) { drawTile(id); body.querySelector(`[data-tile="${CSS.escape(id)}"] ${button ? `[data-step="${add}"]` : '[data-pick-item]'}`)?.focus({ preventScroll: true }); }
    else if (!lines.has(id)) { if (!lines.size) { step = 1; draw(); } else drawConfirm(); }
    else { drawLine(id); body.querySelector(`[data-line="${CSS.escape(id)}"] [data-step="${add}"]`)?.focus({ preventScroll: true }); }
    footer();
  });
  const markReason = () => body.querySelectorAll('[data-reason]').forEach(button => button.setAttribute('aria-pressed', button.dataset.reason === form.reason));
  body.addEventListener('input', event => {
    const input = event.target; const holder = input.closest('[data-tile],[data-line]');
    if (input.name) { form[input.name] = input.value; if (input.name === 'reason') markReason(); return; }
    if (!holder) return; const id = holder.dataset.tile || holder.dataset.line;
    if (input.type === 'number') { lines.get(id).quantity = round(input.value); footer(); }
  });
  body.addEventListener('change', event => {
    const input = event.target; if (input.name) form[input.name] = input.value;
    const id = input.type === 'number' && input.closest('[data-line]')?.dataset.line; if (id) { drawLine(id); footer(); }
  });
  body.addEventListener('focusin', event => { if (event.target.matches('.me-qty input')) event.target.select(); });
  $('[data-back]').addEventListener('click', () => { if (step === 1) return close(); step = 1; draw(); });
  $('form').addEventListener('submit', async event => {
    event.preventDefault(); if (event.submitter === null && document.activeElement?.type === 'search') return;
    if (step === 1) { if (lines.size) { step = 2; draw(); } return; }
    if (!form.person.trim()) return toast('เลือกหรือพิมพ์ชื่อผู้เบิก', true);
    if (!form.date || form.date > today()) return toast('วันที่เบิกไม่ถูกต้อง', true);
    const submit = $('[type=submit]'); const back = $('[data-back]'); submit.disabled = back.disabled = true; submit.textContent = 'กำลังบันทึก…';
    const error = await onSubmit({ ...form, person: form.person.trim(), reason: form.reason.trim(), lines: [...lines].map(([id, line]) => ({ item: find(id), ...line })) });
    if (!error) return close();
    back.disabled = false; footer(); toast(error, true);
  });
  draw(); if (step === 1 && matchMedia('(min-width: 761px)').matches) $('.me-find input').focus();
}

// ---------- รับวัสดุตามใบจัดสรร ----------
// รายการและจำนวนกำหนดโดยหน่วยงานที่จัดสรร ผู้รับทำได้เพียงตรวจนับแล้วกดรับทั้งใบ
// itemOf(line) = วัสดุสำหรับแสดงภาพ, onReceive(slip, ผู้รับ) คืนข้อความผิดพลาดหรือค่าว่าง
export function openReceive({ store, slips, people = [], userName, itemOf, onReceive }, { icon, h, renderIcons, toast, thumb, loadImages }) {
  let left = slips.length;
  const names = [...new Set([userName, ...people].filter(Boolean))];
  const lineHtml = line => `<li>${thumb(itemOf(line))}<strong>${h(line.name)}</strong><span class="me-fixed"><b>${amount(line.quantity)}</b> ${h(line.unit)}</span></li>`;
  const slipHtml = slip => `<article class="me-slip" data-slip-card="${h(slip.id)}"><header><span class="me-ic">${icon('package-check', 24)}</span><div><strong>จาก${h(slip.store)}</strong><small>เลขที่ ${h(slip.number)} · ${thaiDate(slip.issued_on)}${slip.requester ? ` · ผู้จัดสรร ${h(slip.requester)}` : ''}</small></div><button type="button" class="button primary" data-receive-slip>${icon('check', 18)} รับเข้าคลัง ${slip.lines.length} รายการ</button></header>${slip.purpose ? `<p class="me-purpose">${icon('message-square-text', 16)} ${h(slip.purpose)}</p>` : ''}<ul>${slip.lines.map(lineHtml).join('')}</ul></article>`;
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal me-modal receive" role="dialog" aria-modal="true" aria-labelledby="me-title">${headHtml({ icon, h }, 'package-check', 'รับวัสดุเข้าคลัง', store, '')}<div class="af-body">${slips.length ? `<section class="me-receiver"><div class="field"><label class="field-label">ผู้รับวัสดุ <b>*</b></label><select name="receiver" data-soft data-find="ค้นหาหรือพิมพ์ชื่อผู้รับ" data-add="ใช้ชื่อผู้รับ"><option value="" data-placeholder>เลือกหรือพิมพ์ชื่อผู้รับ</option>${names.map(name => `<option value="${h(name)}" ${name === userName ? 'selected' : ''} data-icon="user-round">${h(name)}</option>`).join('')}</select></div><p>${icon('lock', 18)}<span>จำนวนกำหนดโดยหน่วยงานที่จัดสรร ตรวจนับของให้ตรงก่อนกดรับ ถ้าไม่ตรงให้แจ้งหน่วยงานที่จัดสรร</span></p></section>${slips.map(slipHtml).join('')}` : `<div class="me-empty"><span class="me-ic">${icon('package-open', 34)}</span><strong>ยังไม่มีวัสดุรอรับ</strong><p>เมื่องานพัสดุหรืองานเทคโนโลยีสารสนเทศจัดสรรวัสดุมาให้ รายการจะแสดงที่นี่ให้กดรับ</p></div>`}</div><div class="modal-actions af-foot"><span class="mi-sum" aria-live="polite"></span><button type="button" class="button secondary" data-close>ปิด</button></div></section>`);
  const sum = () => { modal.querySelector('.mi-sum').innerHTML = left ? `รอรับ <b>${left}</b> ใบ` : ''; };
  modal.addEventListener('click', async event => {
    const button = event.target.closest('[data-receive-slip]'); if (!button) return; const card = button.closest('[data-slip-card]');
    const receiver = modal.querySelector('[name=receiver]').value.trim(); if (!receiver) return toast('เลือกหรือพิมพ์ชื่อผู้รับวัสดุ', true);
    button.disabled = true; const error = await onReceive(slips.find(slip => String(slip.id) === card.dataset.slipCard), receiver);
    if (error) { button.disabled = false; return toast(error, true); }
    left -= 1; if (!left) return close();
    card.classList.add('done'); button.outerHTML = `<span class="me-diff same">${icon('check', 15)} รับเข้าคลังแล้ว</span>`; renderIcons(); sum();
  });
  prettySelects(modal); renderIcons(); loadImages(); sum();
}

// ---------- นับยอดคงเหลือ ----------
// locations = สถานที่จัดเก็บที่เลือกได้, onSubmit(rows) คืนข้อความผิดพลาดหรือค่าว่าง โดย rows = [{ id, counted, minimum, location }] เฉพาะช่องที่แก้
export function openCount({ store, items, typeOf, locations = [], onSubmit }, { icon, h, renderIcons, toast, thumb, loadImages }) {
  const entries = new Map(); const find = id => items.find(item => String(item.id) === id); let type = ''; let shown = PAGE; const opened = new Set();
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal me-modal count" role="dialog" aria-modal="true" aria-labelledby="me-title">${headHtml({ icon, h }, 'clipboard-check', 'นับยอดคงเหลือ', store, '')}<form class="af-form" novalidate><div class="af-body me-picking"></div><div class="modal-actions af-foot"><div class="me-progress"><span class="mi-sum" aria-live="polite"></span><u><i></i></u></div><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">${icon('check', 18)} บันทึกยอด</button></div></form></section>`);
  const $ = selector => modal.querySelector(selector); const body = $('.af-body'); 
  const bad = value => value !== undefined && !(Number(value) >= 0);
  const resultHtml = (item, entry) => {
    if (entry?.counted === undefined) return '<span class="me-diff wait">ยังไม่นับ</span>'; if (bad(entry.counted)) return '<span class="me-diff less">จำนวนไม่ถูกต้อง</span>';
    const change = round(entry.counted - Number(item.quantity)); return !change ? `<span class="me-diff same">${icon('check', 15)} ยอดตรง</span>` : `<span class="me-diff ${change > 0 ? 'more' : 'less'}">${change > 0 ? 'เพิ่ม' : 'ลด'} ${amount(Math.abs(change))} ${h(item.unit)}</span>`;
  };
  const rowHtml = item => {
    const id = String(item.id); const entry = entries.get(id); const open = opened.has(id);
    return `<article class="me-tally ${entry?.counted !== undefined ? 'done' : ''}" data-row="${h(id)}">${thumb(item)}<div class="mi-name"><strong>${h(item.name)}</strong><small>ในระบบ <b>${amount(item.quantity)}</b> ${h(item.unit)}</small></div><div class="me-result">${resultHtml(item, entry)}</div><div class="me-enter"><button type="button" class="me-same" data-same title="นับได้เท่ากับยอดในระบบ">ตรงกับระบบ</button><label><input type="number" min="0" step="any" inputmode="decimal" data-counted value="${h(entry?.counted ?? '')}" placeholder="นับได้" aria-label="นับได้ ${h(item.name)}" /><span>${h(item.unit)}</span></label><button type="button" class="me-extra" data-extra aria-expanded="${open}" title="จำนวนขั้นต่ำและที่จัดเก็บ" aria-label="จำนวนขั้นต่ำและที่จัดเก็บ ${h(item.name)}">${icon('sliders-horizontal', 18)}</button></div>${open ? `<div class="me-fields"><div class="field"><label class="field-label">เตือนเมื่อเหลือไม่เกิน (${h(item.unit)})</label><input type="number" min="0" step="any" inputmode="decimal" data-minimum value="${h(entry?.minimum ?? Number(item.minimum_quantity))}" /></div><div class="field"><label class="field-label">สถานที่จัดเก็บ</label><select data-location data-find="ค้นหาสถานที่จัดเก็บ"><option value="">ยังไม่ระบุ</option>${[...new Set([...locations, item.location].filter(Boolean))].map(name => `<option value="${h(name)}" ${name === (entry?.location ?? item.location) ? 'selected' : ''} data-icon="map-pin">${h(name)}</option>`).join('')}</select></div></div>` : ''}</article>`;
  };
  function footer() {
    const done = [...entries.values()].filter(entry => entry.counted !== undefined).length; const wrong = [...entries.values()].some(entry => bad(entry.counted) || bad(entry.minimum) || entry.minimum === '');
    $('.mi-sum').innerHTML = wrong ? '<span class="bad">มีจำนวนที่ไม่ถูกต้อง</span>' : `นับแล้ว <b>${done}</b> จาก ${items.length} รายการ`;
    $('.me-progress i').style.width = `${items.length ? done / items.length * 100 : 0}%`; $('[type=submit]').disabled = !entries.size || wrong;
  }
  function drawList() {
    const word = squash($('.me-find input').value); const list = items.filter(item => inType(item, type, typeOf) && words(item, typeOf).includes(word));
    $('.me-tallies').innerHTML = list.slice(0, shown).map(rowHtml).join('') || `<p class="me-none">${icon('search-x', 26)}<span>${items.length ? 'ไม่พบวัสดุที่ค้นหา' : 'ยังไม่มีวัสดุในคลัง'}</span></p>`;
    $('.me-more').hidden = list.length <= shown; $('.me-more').textContent = `แสดงเพิ่ม (เหลืออีก ${list.length - shown} รายการ)`;
    prettySelects(body); renderIcons(); loadImages();
  }
  function draw() {
    body.innerHTML = `<div class="me-shop">${railHtml({ icon, h }, items, typeOf, type)}<div class="me-main">${findHtml({ icon })}<div class="me-tallies"></div><button type="button" class="button secondary me-more" hidden></button></div></div>`;
    $('.me-find input').addEventListener('input', () => { shown = PAGE; drawList(); }); $('.me-more').addEventListener('click', () => { shown += PAGE; drawList(); });
    bindRail(body, name => { type = name; shown = PAGE; drawList(); $('.me-main').scrollTop = 0; });
    drawList(); footer();
  }
  // เก็บเฉพาะช่องที่ต่างจากเดิม ช่องที่ล้างแล้วถือว่าไม่ได้แก้
  function keep(row, field, value, unchanged) {
    const id = row.dataset.row; const entry = { ...entries.get(id) }; if (unchanged) delete entry[field]; else entry[field] = value;
    if (Object.keys(entry).length) entries.set(id, entry); else entries.delete(id);
    row.classList.toggle('done', entry.counted !== undefined); row.querySelector('.me-result').innerHTML = resultHtml(find(id), entry); renderIcons(); footer();
  }
  body.addEventListener('input', event => {
    const row = event.target.closest('[data-row]'); if (!row) return; const { value } = event.target;
    if (event.target.matches('[data-counted]')) keep(row, 'counted', value, value === '');
    if (event.target.matches('[data-minimum]')) keep(row, 'minimum', value, value !== '' && Number(value) === Number(find(row.dataset.row).minimum_quantity));
  });
  body.addEventListener('change', event => { const row = event.target.closest('[data-row]'); if (row && event.target.matches('[data-location]')) keep(row, 'location', event.target.value, event.target.value === (find(row.dataset.row).location || '')); });
  body.addEventListener('click', event => {
    const row = event.target.closest('[data-row]'); if (!row) return; const item = find(row.dataset.row);
    if (event.target.closest('[data-same]')) { row.querySelector('[data-counted]').value = Number(item.quantity); keep(row, 'counted', String(Number(item.quantity)), false); }
    if (event.target.closest('[data-extra]')) {
      const id = row.dataset.row; if (opened.has(id)) opened.delete(id); else opened.add(id);
      const holder = document.createElement('div'); holder.innerHTML = rowHtml(item); const next = holder.firstElementChild; next.querySelector('.ms-thumb').replaceWith(row.querySelector('.ms-thumb')); row.replaceWith(next); prettySelects(next); renderIcons(); next.querySelector('[data-extra]').focus({ preventScroll: true });
    }
  });
  body.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.matches('input')) return; event.preventDefault();
    const all = [...body.querySelectorAll('[data-counted]')]; if (event.target.matches('[data-counted]')) all[all.indexOf(event.target) + 1]?.focus();
  });
  $('form').addEventListener('submit', async event => {
    event.preventDefault(); const submit = $('[type=submit]'); if (submit.disabled) return; submit.disabled = true;
    const error = await onSubmit([...entries].map(([id, entry]) => ({ id, ...(entry.counted !== undefined ? { counted: Number(entry.counted) } : {}), ...(entry.minimum !== undefined ? { minimum: Number(entry.minimum) } : {}), ...(entry.location !== undefined ? { location: entry.location } : {}) })));
    if (error) { footer(); toast(error, true); } else close();
  });
  draw();
}
