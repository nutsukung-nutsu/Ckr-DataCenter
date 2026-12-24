// แสดง <select> เป็นรายการเลือกแบบของระบบ ค่ายังอยู่ที่ <select> เดิมและยิง change ตามปกติ
import { icons, createElement } from 'lucide';
import './pretty-select.css';

// data-icon (ชื่อไอคอน lucide) และ data-color บน <option> แสดงไอคอนหน้าชื่อ ทั้งในรายการและบนปุ่ม
function optionIcon(o) {
  if (!o?.dataset.icon) return '';
  const node = icons[o.dataset.icon.replace(/(^|-)(\w)/g, (_, _dash, c) => c.toUpperCase())];
  return node ? `<em class="ps-ic" style="--c:${escapeHtml(o.dataset.color || '#1595a2')}">${createElement(node).outerHTML}</em>` : '';
}

const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
let closeOpen = null;

function open(select, button) {
  closeOpen?.();
  const pop = document.createElement('div'); pop.className = 'ps-pop';
  const options = [...select.options]; const many = select.multiple;
  if (many) pop.classList.add('ps-many');
  const none = () => !select.selectedOptions.length;
  const addLabel = select.dataset.add; // พิมพ์ค่าที่ไม่มีในรายการแล้วใช้ได้
  pop.innerHTML = `${options.length > 8 || select.dataset.find !== undefined ? `<input type="search" class="ps-find" placeholder="${escapeHtml(select.dataset.find || 'พิมพ์เพื่อค้นหา')}" aria-label="ค้นหาในรายการ">` : ''}<div class="ps-list" role="listbox" ${many ? 'aria-multiselectable="true"' : ''}>${many ? `<button type="button" role="option" data-all aria-selected="${none()}"><i>${CHECK}</i><span>ทั้งหมด</span></button>` : ''}${options.map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${many ? o.selected : i === select.selectedIndex}" class="${o.dataset.count === '0' ? 'ps-zero' : ''}" ${o.dataset.placeholder !== undefined ? 'hidden data-ph' : ''}>${many ? `<i>${CHECK}</i>` : ''}${optionIcon(o)}<span>${escapeHtml(o.textContent)}${o.dataset.sub ? `<small>${escapeHtml(o.dataset.sub)}</small>` : ''}</span>${o.dataset.count !== undefined ? `<b>${escapeHtml(o.dataset.count)}</b>` : ''}${many ? '' : `<i>${CHECK}</i>`}</button>`).join('')}</div><p class="ps-none" hidden>ไม่พบรายการ</p>${addLabel ? '<button type="button" class="ps-add" hidden></button>' : ''}${many ? '<button type="button" class="ps-done">เสร็จ</button>' : ''}`;
  document.body.append(pop); button.setAttribute('aria-expanded', 'true');

  const place = () => {
    // หน้าจอกว้างมีการขยาย (zoom) ทั้งหน้า จึงวัดอัตราจริงก่อนกำหนดตำแหน่ง
    Object.assign(pop.style, { left: '0px', top: '0px', width: '100px' });
    const z = pop.getBoundingClientRect().width / 100 || 1;
    const r = button.getBoundingClientRect(); const vw = document.documentElement.clientWidth; const vh = window.innerHeight;
    const width = Math.min(Math.max(r.width, 220), vw - 16);
    const below = vh - r.bottom - 14; const above = r.top - 14; const up = below < 240 && above > below;
    pop.style.width = `${width / z}px`;
    pop.style.maxHeight = `${Math.max(160, Math.min(360, up ? above : below)) / z}px`;
    pop.style.left = `${Math.min(r.left, vw - width - 8) / z}px`;
    pop.style.top = `${(up ? r.top - 6 - pop.getBoundingClientRect().height : r.bottom + 6) / z}px`;
  };
  place();

  const close = (focus = false) => {
    pop.remove(); button.setAttribute('aria-expanded', 'false'); closeOpen = null;
    document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', keys, true);
    document.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', resized);
    if (focus) button.focus();
  };
  const outside = e => { if (!pop.contains(e.target) && !button.contains(e.target)) close(); };
  const scrolled = e => { if (!pop.contains(e.target)) place(); };
  const resized = () => place();
  const shown = () => [...pop.querySelectorAll('[data-i]:not([hidden])')];
  const keys = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const all = shown(); const at = all.indexOf(document.activeElement);
      all[Math.max(0, Math.min(all.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    }
  };
  document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', keys, true);
  document.addEventListener('scroll', scrolled, true); window.addEventListener('resize', resized);
  closeOpen = close;

  const emit = () => { select.dispatchEvent(new Event('input', { bubbles: true })); select.dispatchEvent(new Event('change', { bubbles: true })); };
  const mark = () => {
    pop.querySelectorAll('[data-i]').forEach(row => row.setAttribute('aria-selected', select.options[+row.dataset.i].selected));
    pop.querySelector('[data-all]').setAttribute('aria-selected', none());
    requestAnimationFrame(() => { if (pop.isConnected) { const list = pop.querySelector('.ps-list'); const at = list.scrollTop; place(); list.scrollTop = at; } });
  };
  if (many) {
    // ติ๊กได้หลายรายการ รายการยังเปิดค้างไว้จนกดเสร็จหรือแตะข้างนอก
    pop.querySelectorAll('[data-i]').forEach(row => row.addEventListener('click', () => { const o = select.options[+row.dataset.i]; o.selected = !o.selected; emit(); mark(); }));
    pop.querySelector('[data-all]').addEventListener('click', () => { [...select.options].forEach(o => { o.selected = false; }); emit(); mark(); });
    pop.querySelector('.ps-done').addEventListener('click', () => close(true));
  } else pop.querySelectorAll('[data-i]').forEach(row => row.addEventListener('click', () => {
    const changed = select.selectedIndex !== +row.dataset.i; select.selectedIndex = +row.dataset.i; close(true);
    if (changed) emit();
  }));
  pop.querySelector('.ps-find')?.addEventListener('input', e => {
    const key = e.target.value.trim().toLocaleLowerCase();
    pop.querySelectorAll('[data-i]:not([data-ph])').forEach(row => { row.hidden = !row.querySelector('span').textContent.toLocaleLowerCase().includes(key); });
    pop.querySelector('.ps-none').hidden = shown().length > 0;
    if (add) {
      const typed = e.target.value.trim();
      add.hidden = !typed || [...select.options].some(o => o.textContent.toLocaleLowerCase() === key);
      add.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span></span>`; add.lastElementChild.textContent = `${addLabel} “${typed}”`;
    }
    place();
  });
  const add = pop.querySelector('.ps-add');
  add?.addEventListener('click', () => {
    const typed = pop.querySelector('.ps-find').value.trim();
    select.add(new Option(typed, typed)); select.value = typed; close(true); emit();
  });
  pop.querySelector('.ps-find')?.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); (shown()[0] || (add && !add.hidden ? add : null))?.click();
  });
  const current = pop.querySelector('[aria-selected=true]');
  if (current) { const list = pop.querySelector('.ps-list'); list.scrollTop = current.offsetTop - list.clientHeight / 2; current.focus({ preventScroll: true }); }
}

function enhance(select) {
  if (select.dataset.ps) return; select.dataset.ps = '1';
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'ps-button'; button.setAttribute('aria-haspopup', 'listbox'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  select.classList.add('ps-native'); select.tabIndex = -1; select.after(button);
  const sync = () => {
    const picked = [...select.selectedOptions].map(o => o.textContent);
    const label = button.querySelector('span'); button.querySelector('.ps-ic')?.remove();
    if (!select.multiple) label.insertAdjacentHTML('beforebegin', optionIcon(select.selectedOptions[0]));
    button.classList.toggle('ps-empty', !select.multiple && !select.value && select.dataset.soft !== undefined);
    label.textContent = !select.multiple ? picked[0] || '' : !picked.length ? 'ทั้งหมด' : picked.length === 1 ? picked[0] : `${picked[0]} +${picked.length - 1}`;
    button.classList.toggle('ps-active', select.multiple && picked.length > 0); button.disabled = select.disabled;
  };
  select.addEventListener('change', sync); new MutationObserver(sync).observe(select, { childList: true }); sync();
  button.addEventListener('click', () => (button.getAttribute('aria-expanded') === 'true' ? closeOpen?.() : open(select, button)));
}

// ครอบคลุม <select> ที่มีอยู่ และที่ถูกวาดเพิ่มภายหลังใน root
export function prettySelects(root) {
  const scan = () => root.querySelectorAll('select:not([data-ps])').forEach(enhance);
  scan();
  if (!root.dataset.psWatch) { root.dataset.psWatch = '1'; new MutationObserver(scan).observe(root, { childList: true, subtree: true }); }
}
