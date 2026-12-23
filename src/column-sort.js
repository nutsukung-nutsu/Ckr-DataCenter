// เรียงลำดับที่หัวคอลัมน์ ใช้ร่วมกันทุกตาราง กดหัวคอลัมน์: น้อยไปมาก > มากไปน้อย > ลำดับเดิม
// แต่ละตารางสร้างตัวเรียงของตัวเองครั้งเดียว (ลำดับที่เลือกจึงอยู่ครบเมื่อวาดตารางใหม่) แล้วเรียก
//   sorter.rows(columns, rows)              คืนแถวตามลำดับที่เลือก
//   sorter.mount({ table, onChange })        หลังวาดตาราง: ใส่ปุ่มในหัวตาราง
// columns เรียงตรงกับ <th> ช่องที่ไม่ต้องเรียงใส่ null
// { label, get: row => ข้อความ ตัวเลข หรือวันที่แบบ ISO }
import { prettySelects } from './pretty-select.js';
import './column-sort.css';

// ภาษาไทยข้ามเครื่องหมายวรรคตอนโดยปริยาย เลขครุภัณฑ์ต้องเทียบ - และ / ด้วย ส่วน numeric ทำให้ /9 มาก่อน /10
const collator = new Intl.Collator('th', { numeric: true, ignorePunctuation: false });
const isEmpty = value => value === null || value === undefined || ['', '-', '–', '—'].includes(String(value).trim());
const compare = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a).trim(), String(b).trim()));
const idOf = column => String(column.id ?? column.label);
const ARROWS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="cs-up" d="m7 9 5-5 5 5"/><path class="cs-down" d="m7 15 5 5 5-5"/></svg>';
const NEXT = { '': 'เรียงจากน้อยไปมาก', asc: 'เรียงจากมากไปน้อย', desc: 'กลับไปลำดับเดิม' };

const live = new Set();

export function columnSort() {
  let columns = []; let by = null; let dir = ''; let last = {}; let bar = null;
  const buttons = new Map(); // ชื่อคอลัมน์ -> ปุ่มในหัวตาราง

  function set(id, next) {
    by = next ? id : null; dir = next;
    const focused = document.activeElement === buttons.get(id); const left = last.table?.parentElement?.scrollLeft || 0;
    last.onChange();
    if (last.table?.isConnected) { mark(); last.table.parentElement.scrollLeft = left; }
    if (focused) buttons.get(id).focus({ preventScroll: true });
  }
  const toggle = id => set(id, by !== id ? 'asc' : dir === 'asc' ? 'desc' : '');

  function button(column) {
    const id = idOf(column); if (buttons.has(id)) return buttons.get(id);
    const node = document.createElement('button'); node.type = 'button'; node.className = 'cs'; node.innerHTML = ARROWS;
    buttons.set(id, node); return node;
  }
  function mark() {
    columns.forEach(column => {
      if (!column) return;
      const state = by === idOf(column) ? dir : ''; const node = button(column); const head = node.closest('th');
      node.dataset.dir = state; node.title = NEXT[state]; node.setAttribute('aria-label', `${column.label}: ${NEXT[state]}`);
      if (!head) return;
      head.title = NEXT[state]; head.classList.toggle('cs-on', Boolean(state));
      if (state) head.setAttribute('aria-sort', state === 'asc' ? 'ascending' : 'descending'); else head.removeAttribute('aria-sort');
    });
  }
  // จอเล็กที่ซ่อนหัวตาราง: เลือกคอลัมน์จากรายการเหนือตารางแทน
  function mountBar(table) {
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'cs-bar'; bar.innerHTML = '<span>เรียงตาม</span><div><select aria-label="เรียงตาม"></select></div><button type="button"></button>';
      prettySelects(bar);
      bar.addEventListener('change', event => { event.stopPropagation(); set(event.target.value, event.target.value ? 'asc' : ''); });
      bar.lastElementChild.addEventListener('click', event => { event.stopPropagation(); set(by, dir === 'asc' ? 'desc' : 'asc'); });
    }
    bar.querySelector('select').replaceChildren(new Option('ลำดับเดิม', '', false, !by), ...columns.filter(Boolean).map(column => new Option(column.label, idOf(column), false, by === idOf(column))));
    const flip = bar.lastElementChild; flip.hidden = !by; flip.textContent = dir === 'desc' ? '↓ มากไปน้อย' : '↑ น้อยไปมาก';
    if (table.parentElement.previousElementSibling !== bar) table.parentElement.before(bar);
  }

  const api = {
    get signature() { return `${by ?? ''}:${dir}`; },
    rows(nextColumns, rows) {
      columns = nextColumns;
      const column = by !== null && columns.find(item => item && idOf(item) === by); if (!column) return rows;
      const sign = dir === 'desc' ? -1 : 1;
      return rows.map(row => [column.get(row), row]).sort(([a], [b]) => {
        if (isEmpty(a) || isEmpty(b)) return isEmpty(a) - isEmpty(b); // ช่องว่างอยู่ท้ายเสมอ
        return sign * compare(a, b);
      }).map(([, row]) => row);
    },
    mount({ table, onChange }) {
      last = { table, onChange }; if (!table) { bar?.remove(); return; }
      live.add(api); api.last = last;
      if (getComputedStyle(table.tHead).display === 'none') { mountBar(table); return; }
      bar?.remove();
      const heads = table.tHead.rows[0].cells;
      columns.forEach((column, index) => {
        const head = heads[index]; if (!column || !head) return;
        const node = button(column); if (node.parentElement !== head) head.append(node);
        if (head.dataset.cs) return; head.dataset.cs = '1'; const id = idOf(column);
        head.addEventListener('click', event => { event.stopPropagation(); toggle(id); });
      });
      mark();
    },
  };
  return api;
}

// เมื่อขนาดจอเปลี่ยนจนหัวตารางซ่อนหรือแสดง (เช่น หมุนจอ) ให้สลับแบบตาม
let resizing = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => live.forEach(sorter => { if (sorter.last.table.isConnected) sorter.mount(sorter.last); else live.delete(sorter); })); });

// ตารางสั้นที่วาดครบทุกแถวอยู่แล้ว เรียงโดยสลับแถว อ่านค่าจากข้อความในช่อง
export function sortTable(sorter, table, { skip = [], text = cell => cell.textContent } = {}) {
  const original = [...table.tBodies[0].rows];
  const columns = [...table.tHead.rows[0].cells].map((head, index) => { const label = head.textContent.trim(); return !label || skip.includes(index) ? null : { label, get: row => text(row.cells[index]) }; });
  const apply = () => table.tBodies[0].append(...sorter.rows(columns, original));
  apply(); sorter.mount({ table, onChange: apply });
}
