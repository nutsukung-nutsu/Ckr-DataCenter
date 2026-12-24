// หน้าใช้งานง่ายสำหรับหน่วยงาน: ปุ่มงานหลัก และหน้าต่างรับเข้าหรือเบิกใช้แบบ 2 ขั้น คือเลือกจากภาพ แล้วตรวจและยืนยัน
import './material-easy.css';
import { dialog } from './material-issue.js';
import { prettySelects } from './pretty-select.js';
import { dateError, thaiDate, today } from './material-lots.js';

const amount = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const round = value => Math.round(Number(value) * 1000) / 1000;
const squash = value => String(value || '').toLocaleLowerCase().replace(/\s+/g, '');
const PAGE = 48;

const MODES = {
  receive: { title: 'รับวัสดุเข้าคลัง', icon: 'package-plus', pick: 'แตะภาพวัสดุที่ได้รับ', verb: 'รับเข้า', confirm: 'ยืนยันรับเข้าคลัง', reasons: ['จัดซื้อ', 'งานพัสดุ', 'งานเทคโนโลยีสารสนเทศ', 'รับบริจาค'] },
  issue: { title: 'เบิกมาใช้งาน', icon: 'hand-helping', pick: 'แตะภาพวัสดุที่จะนำไปใช้', verb: 'เบิก', confirm: 'ยืนยันการเบิก', reasons: ['ใช้ในสำนักงาน', 'การเรียนการสอน', 'จัดประชุม', 'จัดกิจกรรมหรือโครงการ'] },
};

export function taskCardsHtml({ icon }, ready) {
  const card = (key, name, title, text, disabled) => `<button type="button" class="me-card ${key}" data-task="${key}" ${disabled ? 'disabled' : ''}><span class="me-ic">${icon(name, 28)}</span><span><strong>${title}</strong><small>${text}</small></span>${icon('chevron-right', 20)}</button>`;
  return `<nav class="me-cards" aria-label="งานหลักของคลัง">${card('receive', MODES.receive.icon, MODES.receive.title, 'บันทึกวัสดุที่ซื้อหรือได้รับมา')}${card('issue', MODES.issue.icon, MODES.issue.title, ready ? `มีให้เบิก ${ready} รายการ` : 'ยังไม่มีวัสดุให้เบิก', !ready)}${card('count', 'clipboard-check', 'นับยอดคงเหลือ', 'ปรับยอดให้ตรงกับของที่มีจริง')}</nav>`;
}

// items = วัสดุที่เลือกได้, start = รายการที่เลือกไว้แล้ว (ข้ามไปขั้นยืนยัน), typeOf(item) = ประเภท, isDated(item) = มีวันหมดอายุ
// onSubmit({ lines, ...ข้อมูลในฟอร์ม }) คืน { error, saved } โดย saved = รหัสของรายการที่บันทึกไปแล้ว
export function openTask({ mode, store, items, start = [], people = [], userName, typeOf, isDated, note, onSubmit }, { icon, h, renderIcons, toast, thumb, loadImages }) {
  const { title, icon: titleIcon, pick, verb, confirm, reasons } = MODES[mode]; const receiving = mode === 'receive';
  const lines = new Map(start.map(item => [String(item.id), { quantity: 1, expires_on: '' }]));
  const find = id => items.find(item => String(item.id) === id);
  let step = start.length ? 2 : 1; let type = ''; let shown = PAGE; const form = { person: userName || '', reason: '', reference: '', date: today() };
  const { modal, close } = dialog(`<section class="asset-modal materials-modal af mi-modal me-modal" role="dialog" aria-modal="true" aria-labelledby="me-title"><header class="af-head"><div class="af-head-icon">${icon(titleIcon, 22)}</div><div class="af-head-text"><h2 id="me-title">${title}</h2><p>คลัง${h(store)}</p></div><ol class="me-steps"><li>เลือกวัสดุ</li><li>ตรวจและยืนยัน</li></ol><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header><form class="af-form" novalidate><div class="af-body"></div><div class="modal-actions af-foot"><span class="mi-sum" aria-live="polite"></span><button type="button" class="button secondary" data-back></button><button type="submit" class="button primary"></button></div></form></section>`);
  const $ = selector => modal.querySelector(selector); const body = $('.af-body');

  const limit = item => (receiving ? Infinity : Number(item.quantity));
  const problem = (item, quantity) => (!(quantity > 0) ? 'ใส่จำนวนมากกว่าศูนย์' : quantity > limit(item) ? `มีให้เบิก ${amount(item.quantity)} ${item.unit}` : '');
  const locked = item => !receiving && item.reserved_for && item.reserved_for !== store;
  const heldText = item => (Number(item.quantity) > 0 ? `คงเหลือ ${amount(item.quantity)} ${h(item.unit)}` : item.counted_at ? 'หมด' : 'ยังไม่มีในคลัง');
  const stepper = item => { const { quantity } = lines.get(String(item.id)); return `<div class="me-qty"><button type="button" data-step="-1" aria-label="ลดจำนวน ${h(item.name)}">${icon(quantity > 1 ? 'minus' : 'trash-2', 18)}</button><input type="number" min="0.001" step="any" inputmode="decimal" value="${quantity}" aria-label="จำนวน ${h(item.name)}" /><button type="button" data-step="1" aria-label="เพิ่มจำนวน ${h(item.name)}" ${quantity + 1 > limit(item) ? 'disabled' : ''}>${icon('plus', 18)}</button></div>`; };

  function setQuantity(id, quantity) { if (quantity > 0) lines.set(id, { expires_on: '', ...lines.get(id), quantity: round(quantity) }); else lines.delete(id); }
  function footer() {
    const wrong = [...lines].filter(([id, line]) => problem(find(id), line.quantity)).length;
    $('.mi-sum').innerHTML = !lines.size ? 'ยังไม่ได้เลือกวัสดุ' : wrong ? `<span class="bad">จำนวนไม่ถูกต้อง ${wrong} รายการ</span>` : `เลือกแล้ว <b>${lines.size}</b> รายการ`;
    $('[data-back]').innerHTML = step === 1 ? 'ยกเลิก' : `${icon('arrow-left', 17)} เลือกเพิ่ม`;
    const next = $('[type=submit]'); next.disabled = !lines.size || wrong > 0; next.innerHTML = step === 1 ? `ถัดไป ${icon('arrow-right', 17)}` : `${icon('check', 18)} ${confirm}`;
    modal.querySelectorAll('.me-steps li').forEach((li, index) => { li.classList.toggle('on', index + 1 === step); li.classList.toggle('done', index + 1 < step); if (index + 1 === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    renderIcons();
  }

  // ---------- ขั้นที่ 1 เลือกจากภาพ ----------
  const tileHtml = item => {
    const on = lines.has(String(item.id)); const stop = locked(item);
    return `<article class="me-tile ${on ? 'on' : ''}" data-tile="${h(item.id)}"><button type="button" class="me-pick" data-pick-item ${stop ? 'disabled' : ''} aria-pressed="${on}">${thumb(item)}<strong>${h(item.name)}</strong><small>${stop ? `เฉพาะ${h(item.reserved_for)}` : heldText(item)}</small></button>${on ? `${stepper(item)}<i class="me-tick">${icon('check', 16)}</i>` : ''}</article>`;
  };
  function drawGrid() {
    const word = squash($('.me-find input').value);
    const list = items.filter(item => (!type || typeOf(item) === type) && squash([item.name, item.sku, item.category, typeOf(item), item.compatible_models].join(' ')).includes(word));
    $('.me-grid').innerHTML = list.slice(0, shown).map(tileHtml).join('') || `<p class="me-none">${icon('search-x', 26)}<span>${items.length ? `ไม่พบวัสดุที่ค้นหา${receiving ? ' ถ้าไม่มีในรายการ ให้แจ้งงานพัสดุหรือไอทีเพิ่มชื่อวัสดุ' : ''}` : 'ยังไม่มีวัสดุในคลัง'}</span></p>`;
    $('.me-more').hidden = list.length <= shown; $('.me-more').textContent = `แสดงเพิ่ม (เหลืออีก ${list.length - shown} รายการ)`;
    renderIcons(); loadImages();
  }
  function drawTile(id) {
    const old = body.querySelector(`[data-tile="${CSS.escape(id)}"]`); if (!old) return;
    const holder = document.createElement('div'); holder.innerHTML = tileHtml(find(id)); const fresh = holder.firstElementChild;
    fresh.querySelector('.ms-thumb').replaceWith(old.querySelector('.ms-thumb')); old.replaceWith(fresh); renderIcons(); // ใช้ภาพเดิมเพื่อไม่ให้กะพริบ
  }
  function drawPick() {
    const types = [...new Set(items.map(typeOf))];
    body.innerHTML = `<div class="me-top"><label class="search-box me-find">${icon('search', 17)}<input type="search" placeholder="ค้นหาชื่อ รุ่น หรือรหัส" aria-label="ค้นหาวัสดุ" autocomplete="off" /></label><p>${pick} แตะซ้ำเพื่อเพิ่มจำนวน</p></div>${types.length > 1 ? `<div class="me-types" role="group" aria-label="ประเภทวัสดุ">${['', ...types].map(name => `<button type="button" data-type-name="${h(name)}" aria-pressed="${type === name}">${h(name || 'ทั้งหมด')}</button>`).join('')}</div>` : ''}<div class="me-grid"></div><button type="button" class="button secondary me-more" hidden></button>`;
    $('.me-find input').addEventListener('input', () => { shown = PAGE; drawGrid(); });
    $('.me-more').addEventListener('click', () => { shown += PAGE; drawGrid(); });
    body.querySelectorAll('[data-type-name]').forEach(button => button.addEventListener('click', () => { type = button.dataset.typeName; shown = PAGE; body.querySelectorAll('[data-type-name]').forEach(other => other.setAttribute('aria-pressed', other === button)); drawGrid(); }));
    drawGrid();
  }

  // ---------- ขั้นที่ 2 ตรวจและยืนยัน ----------
  const lineHtml = id => {
    const item = find(id); const line = lines.get(id); const wrong = problem(item, line.quantity); const left = round(Number(item.quantity) + (receiving ? line.quantity : -line.quantity));
    return `<div class="me-line ${wrong ? 'wrong' : ''}" data-line="${h(id)}">${thumb(item)}<div class="mi-name"><strong>${h(item.name)}</strong><small class="me-after">${wrong ? `<span class="bad">${h(wrong)}</span>` : `${receiving ? 'รวมในคลังจะมี' : 'เหลือในคลัง'} <b>${amount(left)}</b> ${h(item.unit)}`}</small>${receiving ? '' : note(item)}</div><div class="me-count">${stepper(item)}<span>${h(item.unit)}</span></div>${receiving && isDated(item) ? `<label class="me-exp"><span>วันหมดอายุ (ถ้ามี)</span><input type="date" data-exp value="${line.expires_on}" min="${form.date}" /></label>` : ''}</div>`;
  };
  function drawConfirm() {
    const dated = receiving && [...lines.keys()].some(id => isDated(find(id)));
    const pills = `<div class="me-pills" role="group" aria-label="เลือกข้อความสำเร็จรูป">${reasons.filter(text => text !== store).map(text => `<button type="button" data-reason="${h(text)}" aria-pressed="${form.reason === text}">${h(text)}</button>`).join('')}</div>`;
    const person = `<div class="field"><label class="field-label">ผู้เบิก <b>*</b></label><select name="person" data-soft data-find="ค้นหาหรือพิมพ์ชื่อผู้เบิก" data-add="ใช้ชื่อผู้เบิก"><option value="" data-placeholder>เลือกหรือพิมพ์ชื่อผู้เบิก</option>${[...new Set([form.person, userName, ...people].filter(Boolean))].map(name => `<option value="${h(name)}" ${name === form.person ? 'selected' : ''} data-icon="user-round">${h(name)}</option>`).join('')}</select></div>`;
    const date = label => `<div class="field"><label class="field-label">${label} <b>*</b></label><input type="date" name="date" value="${form.date}" max="${today()}" /></div>`;
    body.innerHTML = `<section class="af-section"><div class="me-lines">${[...lines.keys()].map(lineHtml).join('')}</div></section><section class="af-section"><div class="field me-reason"><label class="field-label" for="me-reason">${receiving ? 'ได้รับจาก <b>*</b>' : 'นำไปใช้งานอะไร'}</label>${pills}<input id="me-reason" name="reason" maxlength="200" value="${h(form.reason)}" placeholder="${receiving ? 'เลือกด้านบน หรือพิมพ์ชื่อร้านหรือผู้ส่งมอบ' : 'เลือกด้านบน หรือพิมพ์เอง (ถ้ามี)'}" /></div><div class="form-grid af-grid">${receiving ? `<div class="field"><label class="field-label">เลขที่เอกสาร</label><input name="reference" maxlength="100" value="${h(form.reference)}" placeholder="เช่น ใบส่งของ (ถ้ามี)" /></div>${dated ? date('วันที่รับ') : ''}` : person + date('วันที่เบิก')}</div></section>`;
    prettySelects(body); renderIcons(); loadImages();
  }
  function drawLine(id) {
    const old = body.querySelector(`[data-line="${CSS.escape(id)}"]`); const holder = document.createElement('div'); holder.innerHTML = lineHtml(id); const fresh = holder.firstElementChild;
    fresh.querySelector('.ms-thumb').replaceWith(old.querySelector('.ms-thumb')); old.replaceWith(fresh); renderIcons();
  }
  function draw() { if (step === 1) drawPick(); else drawConfirm(); footer(); body.scrollTop = 0; }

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
    if (input.matches('[data-exp]')) { lines.get(id).expires_on = input.value; return; }
    if (input.type === 'number') { lines.get(id).quantity = round(input.value); footer(); }
  });
  body.addEventListener('change', event => {
    const input = event.target; if (input.name) form[input.name] = input.value;
    if (input.name === 'date') body.querySelectorAll('[data-exp]').forEach(field => { field.min = form.date; });
    const id = input.type === 'number' && input.closest('[data-line]')?.dataset.line; if (id) { drawLine(id); footer(); }
  });
  body.addEventListener('focusin', event => { if (event.target.matches('.me-qty input')) event.target.select(); });
  $('[data-back]').addEventListener('click', () => { if (step === 1) return close(); step = 1; draw(); });
  $('form').addEventListener('submit', async event => {
    event.preventDefault(); if (event.submitter === null && document.activeElement?.type === 'search') return;
    if (step === 1) { if (lines.size) { step = 2; draw(); } return; }
    if (receiving && !form.reason.trim()) { body.querySelector('[name=reason]').focus(); return toast('เลือกหรือพิมพ์ว่าได้รับจากที่ใด', true); }
    if (!receiving && !form.person.trim()) return toast('เลือกหรือพิมพ์ชื่อผู้เบิก', true);
    if (!form.date || form.date > today()) return toast(`วันที่${verb}ไม่ถูกต้อง`, true);
    const wrong = receiving && [...lines].find(([id, line]) => isDated(find(id)) && dateError({ received_on: form.date, expires_on: line.expires_on }));
    if (wrong) return toast(`${find(wrong[0]).name}: วันหมดอายุต้องไม่ก่อนวันที่รับ (${thaiDate(form.date)})`, true);
    const submit = $('[type=submit]'); const back = $('[data-back]'); submit.disabled = back.disabled = true; submit.textContent = 'กำลังบันทึก…';
    const { error, saved = [] } = await onSubmit({ ...form, person: form.person.trim(), reason: form.reason.trim(), reference: form.reference.trim(), lines: [...lines].map(([id, line]) => ({ item: find(id), ...line })) });
    if (!error) return close();
    back.disabled = false; saved.forEach(id => lines.delete(String(id))); if (saved.length) drawConfirm(); footer(); toast(error, true);
  });
  draw(); if (step === 1 && matchMedia('(min-width: 761px)').matches) $('.me-find input').focus();
}
