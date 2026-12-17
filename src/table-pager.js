// Pagination for the asset table (register page + dashboard): rows-per-page picker,
// numbered pages and "แสดง X–Y จาก N รายการ". Page size is remembered per browser.
export const PAGE_SIZES = [10, 15, 50, 100];
const KEY = 'bcn-ckr-table-page-size';
let pageSize = PAGE_SIZES.includes(Number(localStorage.getItem(KEY))) ? Number(localStorage.getItem(KEY)) : 10;
let page = 1;
let lastSignature = '';

// Slice the filtered list for the current page. A new filter/search/view signature resets to page 1.
export function pageSlice(list, signature) {
  if (signature !== lastSignature) { page = 1; lastSignature = signature; }
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  if (page > pages) page = pages;
  const start = (page - 1) * pageSize;
  return list.slice(start, start + pageSize);
}

function pageNumbers(pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach(n => set.add(n));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach(n => set.add(n));
  const nums = [...set].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) out.push('…'); out.push(n); });
  return out;
}

export function footerHtml(total, icon) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  const btns = pageNumbers(pages).map(n => n === '…' ? '<span>…</span>' : `<button type="button" class="${n === page ? 'current-page' : ''}" data-page="${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  return `<span class="pager-info">แสดง <strong>${from.toLocaleString('th-TH')}–${to.toLocaleString('th-TH')}</strong> จาก <strong id="row-count">${total}</strong> รายการ<span id="row-total" hidden></span></span>`
    + `<div class="pager-right"><label class="page-size">แถวต่อหน้า <select id="page-size" aria-label="จำนวนแถวต่อหน้า">${PAGE_SIZES.map(s => `<option value="${s}" ${s === pageSize ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`
    + `<div class="pagination"><button type="button" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="หน้าก่อนหน้า">${icon('chevron-left', 15)}</button>${btns}<button type="button" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''} aria-label="หน้าถัดไป">${icon('chevron-right', 15)}</button></div></div>`;
}

// Render the footer into the asset panel and wire its controls. onChange re-renders the rows.
export function mountFooter(total, icon, onChange) {
  const foot = document.querySelector('.asset-panel .table-bottom');
  if (!foot) return;
  foot.classList.add('has-pager');
  foot.innerHTML = footerHtml(total, icon);
  foot.querySelector('#page-size').addEventListener('change', e => { pageSize = Number(e.target.value); localStorage.setItem(KEY, String(pageSize)); page = 1; onChange(); });
  foot.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => { if (b.disabled) return; page = Number(b.dataset.page); onChange(); foot.closest('.asset-panel')?.querySelector('.table-scroll')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }));
}
