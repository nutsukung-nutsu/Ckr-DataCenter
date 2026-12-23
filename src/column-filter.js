// ตัวกรองที่หัวคอลัมน์ ใช้ร่วมกันทุกตาราง
// แต่ละตารางสร้างตัวกรองของตัวเองครั้งเดียว (ค่าที่เลือกจึงอยู่ครบเมื่อวาดตารางใหม่) แล้วเรียก
//   filter.rows(columns, rows)              คืนแถวที่ผ่านตัวกรอง
//   filter.mount({ table, host, onChange })  หลังวาดตาราง: ใส่ปุ่มในหัวตารางและแถบตัวกรองเหนือตาราง
// columns เรียงตรงกับ <th> ช่องที่ไม่ต้องกรองใส่ null
// { label, get: row => ข้อความหรือหลายข้อความ } หรือ { label, date: row => วันที่ } ซึ่งจัดกลุ่มเป็นเดือน
import { prettySelects } from './pretty-select.js';
import './column-filter.css';

const EMPTY = 'ไม่ระบุ';
const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const monthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit' });
const FUNNEL = '<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>';

function monthKey(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? monthFormat.format(date).slice(0, 7) : '';
}
function monthLabel(key) { const [year, month] = key.split('-').map(Number); return `${MONTHS[month - 1]} ${year + 543}`; }
const labelOf = (column, value) => (!value ? EMPTY : column.date ? monthLabel(value) : value);
function valuesOf(column, row) {
  if (column.date) return [monthKey(column.date(row))];
  const list = [column.get(row)].flat().map(value => String(value ?? '').trim()).map(value => (['—', '-', '–'].includes(value) ? '' : value));
  return list.length ? [...new Set(list)] : [''];
}

export function columnFilter() {
  const picked = new Map(); // ชื่อคอลัมน์ -> Set ของค่าที่เลือก
  const parts = new Map(); // ชื่อคอลัมน์ -> { wrap, select, button }
  let columns = []; let base = []; let onChange = () => {};
  const bar = document.createElement('div'); bar.className = 'cf-bar'; bar.setAttribute('aria-label', 'ตัวกรองคอลัมน์');
  let scrolled = 0; bar.addEventListener('scroll', () => { if (bar.isConnected) scrolled = bar.scrollLeft; });
  const idOf = column => column.id ?? column.label;
  const passes = (row, skip) => columns.every(column => {
    const wanted = column && idOf(column) !== skip && picked.get(idOf(column));
    return !wanted || valuesOf(column, row).some(value => wanted.has(value));
  });

  // ตัวเลือกของคอลัมน์นับจากแถวที่ผ่านตัวกรองของคอลัมน์อื่น เหมือนใน Excel
  function fill(column) {
    const id = idOf(column); const { select } = parts.get(id); const counts = new Map();
    base.filter(row => passes(row, id)).forEach(row => valuesOf(column, row).forEach(value => counts.set(value, (counts.get(value) || 0) + 1)));
    const wanted = picked.get(id) || new Set(); wanted.forEach(value => { if (!counts.has(value)) counts.set(value, 0); });
    const order = (a, b) => (!a ? 1 : !b ? -1 : column.date ? b.localeCompare(a) : a.localeCompare(b, 'th', { numeric: true }));
    select.replaceChildren(...[...counts.keys()].sort(order).map(value => {
      const option = new Option(labelOf(column, value), value, false, wanted.has(value)); option.dataset.count = counts.get(value); return option;
    }));
  }
  function change() { mark(); onChange(); }
  function part(column) {
    const id = idOf(column); if (parts.has(id)) return parts.get(id);
    const wrap = document.createElement('span'); wrap.className = 'cf'; 
    const select = document.createElement('select'); select.multiple = true; select.dataset.find = `ค้นหา${column.label}`;
    wrap.append(select); prettySelects(wrap);
    const button = wrap.querySelector('.ps-button'); button.dataset.label = column.label; button.querySelector('svg').innerHTML = FUNNEL;
    parts.set(id, { wrap, select, button });
    wrap.addEventListener('click', event => { event.stopPropagation(); });
    wrap.addEventListener('click', () => { if (button.getAttribute('aria-expanded') !== 'true') fill(columns.find(item => item && idOf(item) === id)); }, true);
    select.addEventListener('change', event => {
      event.stopPropagation();
      const values = [...select.selectedOptions].map(option => option.value);
      if (values.length) picked.set(id, new Set(values)); else picked.delete(id);
      change();
    });
    select.addEventListener('input', event => event.stopPropagation());
    return parts.get(id);
  }
  function mark() {
    columns.filter(Boolean).forEach(column => {
      const { wrap, button } = part(column); const count = picked.get(idOf(column))?.size || 0;
      wrap.classList.toggle('on', count > 0); wrap.dataset.count = count || '';
      button.title = count ? `กรองอยู่ ${count} ค่า` : `กรอง${column.label}`;
      button.setAttribute('aria-label', count ? `กรอง${column.label} เลือกอยู่ ${count} ค่า` : `กรอง${column.label}`);
    });
    bar.querySelectorAll('.cf-chip,.cf-clear').forEach(node => node.remove());
    const active = columns.filter(column => column && picked.has(idOf(column)));
    active.forEach(column => {
      const names = [...picked.get(idOf(column))].map(value => labelOf(column, value));
      const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'cf-chip'; chip.setAttribute('aria-label', `ล้างตัวกรอง${column.label}`);
      const label = document.createElement('b'); label.textContent = `${column.label}:`;
      const text = document.createElement('span'); text.textContent = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
      const cross = document.createElement('i'); cross.textContent = '×'; chip.append(label, text, cross);
      chip.addEventListener('click', event => { event.stopPropagation(); picked.delete(idOf(column)); change(); }); bar.append(chip);
    });
    if (active.length) {
      const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'cf-clear'; clear.textContent = 'ล้างตัวกรองทั้งหมด';
      clear.addEventListener('click', event => { event.stopPropagation(); picked.clear(); change(); }); bar.append(clear);
    }
  }

  const api = {
    get active() { return columns.some(column => column && picked.has(idOf(column))); },
    clear() { picked.clear(); },
    get signature() { return JSON.stringify([...picked].map(([id, values]) => [id, ...values])); },
    rows(nextColumns, rows) { columns = nextColumns; base = rows; return api.active ? rows.filter(row => passes(row)) : rows; },
    mount({ table, host, onChange: changed }) {
      onChange = changed; const at = scrolled;
      if (table) { if (table.parentElement.previousElementSibling !== bar) table.parentElement.before(bar); } else if (host && host.firstElementChild !== bar) host.prepend(bar);
      // จอเล็กที่ซ่อนหัวตาราง ปุ่มกรองย้ายไปอยู่ในแถบเหนือตาราง
      const heads = table?.tHead && getComputedStyle(table.tHead).display !== 'none' ? table.tHead.rows[0].cells : null;
      bar.classList.toggle('cf-all', Boolean(table) && !heads);
      let last = null;
      columns.forEach((column, index) => {
        if (!column) return;
        const { wrap } = part(column); const home = heads?.[index];
        if (home) { if (wrap.parentElement !== home) home.append(wrap); } else if (table) { if (wrap.parentElement !== bar) { if (last) last.after(wrap); else bar.prepend(wrap); } last = wrap; } else wrap.remove();
      });
      mark(); bar.scrollLeft = at; api.last = { table, host, onChange: changed }; live.add(api);
    },
  };
  return api;
}

// เมื่อขนาดจอเปลี่ยนจนหัวตารางซ่อนหรือแสดง (เช่น หมุนจอ) ให้ย้ายปุ่มตาม
const live = new Set();
let resizing = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => live.forEach(filter => { if (filter.last.table?.isConnected) filter.mount(filter.last); else live.delete(filter); })); });

// ตารางสั้นที่วาดครบทุกแถวอยู่แล้ว กรองโดยซ่อนแถว อ่านค่าจากข้อความในช่อง
export function filterTable(filter, table, { skip = [], text = cell => cell.textContent } = {}) {
  const heads = [...table.tHead.rows[0].cells];
  const columns = heads.map((head, index) => { const label = head.textContent.trim(); return !label || skip.includes(index) ? null : { label, get: row => text(row.cells[index]) }; });
  const apply = () => { const all = [...table.tBodies[0].rows]; const shown = new Set(filter.rows(columns, all)); all.forEach(row => row.classList.toggle('cf-hide', !shown.has(row))); };
  apply(); filter.mount({ table, onChange: apply });
}
