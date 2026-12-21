// QR Code / พิมพ์สติ๊กเกอร์ครุภัณฑ์ + หน้าที่เปิดเมื่อสแกน QR
import QRCode from 'qrcode';
import './qr-labels.css';

const STYLES = [['a', 'ขาวคลีน'], ['b', 'แถบหัวสีเขียว'], ['c', 'พื้นเข้ม']];

const SIZES = [
  { id: 'std', label: 'มาตรฐาน 63.5 × 38.1 มม.', note: '21 ดวง/แผ่น A4', w: 63.5, h: 38.1, cols: 3 },
  { id: 'wide', label: 'ใหญ่ 99.1 × 38.1 มม.', note: '14 ดวง/แผ่น A4', w: 99.1, h: 38.1, cols: 2 },
  { id: 'small', label: 'เล็ก 45.7 × 25.4 มม.', note: '40 ดวง/แผ่น A4', w: 45.7, h: 25.4, cols: 4 },
];
const PER_PAGE = { std: 21, wide: 14, small: 40 };

export function assetScanUrl(a) { return `${location.origin}/?asset=${encodeURIComponent(a.id)}`; }

const qrCache = new Map();
async function qrSvg(text) {
  if (!qrCache.has(text)) qrCache.set(text, QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0b2f33', light: '#ffffff' } }));
  return qrCache.get(text);
}

export function renderQrLabels({ content, assets, icon, renderIcons, escapeHtml, normalizeAssetCategory }) {
  const state = {
    q: '', cat: 'ทั้งหมด', loc: 'ทั้งหมด',
    picked: new Set(assets.slice(0, 6).map(a => String(a.id))),
    size: localStorage.getItem('bcn-ckr-ql-size') || 'std',
    style: ['a', 'b', 'c'].includes(localStorage.getItem('bcn-ckr-ql-style')) ? localStorage.getItem('bcn-ckr-ql-style') : 'b',
    copies: 1, skip: 0, cut: true,
    show: { loc: true, sn: false, fy: false },
  };
  const esc = escapeHtml;
  const cats = ['ทั้งหมด', ...new Set(assets.map(a => normalizeAssetCategory(a.category)).filter(Boolean))];
  const locs = ['ทั้งหมด', ...new Set(assets.map(a => a.location).filter(Boolean))];
  const filtered = () => {
    const q = state.q.trim().toLowerCase();
    return assets.filter(a => (state.cat === 'ทั้งหมด' || normalizeAssetCategory(a.category) === state.cat)
      && (state.loc === 'ทั้งหมด' || a.location === state.loc)
      && (!q || [a.asset_code, a.name, a.location, a.serial_number, a.department].some(v => String(v || '').toLowerCase().includes(q))));
  };

  content.innerHTML = `
  <div class="page-heading ql-heading"><div><span class="section-kicker">ทะเบียนครุภัณฑ์</span><h1>QR Code / พิมพ์สติ๊กเกอร์</h1><p>เลือกครุภัณฑ์ จัดรูปแบบสติ๊กเกอร์ แล้วสั่งพิมพ์ลงกระดาษสติ๊กเกอร์ A4 · สแกนแล้วเปิดหน้าข้อมูลครุภัณฑ์ทันที</p></div></div>
  <div class="ql-work">
    <aside class="ql-pick">
      <div class="ql-card-head"><span class="ql-step">1</span><div><strong>เลือกครุภัณฑ์</strong><small id="ql-picked-count"></small></div></div>
      <label class="ql-search">${icon('search', 16)}<input id="ql-q" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ สถานที่ S/N" /></label>
      <div class="ql-filters">
        <label><span>หมวดหมู่</span><select id="ql-cat">${cats.map(c => `<option value="${esc(c)}">${esc(c === 'ทั้งหมด' ? c : 'ครุภัณฑ์' + c)}</option>`).join('')}</select></label>
        <label><span>สถานที่</span><select id="ql-loc">${locs.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
      </div>
      <div class="ql-list-tools"><label class="ql-check"><input type="checkbox" id="ql-all" /><span>เลือกทั้งหมดที่แสดง</span></label><button type="button" class="ql-clear" id="ql-clear">ล้างที่เลือก</button></div>
      <div class="ql-list" id="ql-list"></div>
    </aside>
    <section class="ql-main">
      <div class="ql-opts">
        <div class="ql-card-head"><span class="ql-step">2</span><div><strong>รูปแบบการพิมพ์</strong><small>เลือกแบบ ขนาด และข้อมูลที่จะพิมพ์</small></div></div>
        <div class="ql-opt-grid">
          <div class="ql-field"><span>แบบสติ๊กเกอร์</span><div class="ql-variant-switch ql-styles">${STYLES.map(([v, n]) => `<button type="button" data-style="${v}" class="${v === state.style ? 'on' : ''}">${n}</button>`).join('')}</div><span class="ql-sub">ขนาดสติ๊กเกอร์</span><div class="ql-sizes">${SIZES.map(s => `<button type="button" data-size="${s.id}" class="${s.id === state.size ? 'on' : ''}"><b>${esc(s.label)}</b><small>${esc(s.note)}</small></button>`).join('')}</div></div>
          <div class="ql-field"><span>ข้อมูลบนสติ๊กเกอร์</span><div class="ql-toggles">
            <label class="ql-check"><input type="checkbox" checked disabled /><span>เลขครุภัณฑ์ + ชื่อ</span></label>
            <label class="ql-check"><input type="checkbox" data-show="loc" checked /><span>สถานที่</span></label>
            <label class="ql-check"><input type="checkbox" data-show="sn" /><span>S/N</span></label>
            <label class="ql-check"><input type="checkbox" data-show="fy" /><span>ปีงบประมาณ</span></label></div></div>
          <div class="ql-field ql-nums">
            <label><span>จำนวนดวงต่อรายการ</span><input type="number" id="ql-copies" min="1" max="20" value="1" /></label>
            <label><span>เริ่มพิมพ์ที่ดวงที่</span><input type="number" id="ql-skip" min="1" value="1" title="ใช้กระดาษที่เหลือจากครั้งก่อน" /></label>
            <label class="ql-check"><input type="checkbox" id="ql-cut" checked /><span>แสดงเส้นตัด</span></label>
          </div>
        </div>
      </div>
      <div class="ql-preview-card">
        <div class="ql-card-head ql-prev-head"><span class="ql-step">3</span><div><strong>ตัวอย่างก่อนพิมพ์</strong><small id="ql-sheet-info"></small></div>
          <button type="button" class="button primary ql-print" id="ql-print">${icon('printer', 17)} พิมพ์สติ๊กเกอร์</button></div>
        <div class="ql-stage" id="ql-stage"></div>
      </div>
    </section>
  </div>`;

  const listEl = content.querySelector('#ql-list');
  const renderList = () => {
    const rows = filtered();
    listEl.innerHTML = rows.length ? rows.map(a => `<label class="ql-row ${state.picked.has(String(a.id)) ? 'on' : ''}"><input type="checkbox" data-id="${esc(a.id)}" ${state.picked.has(String(a.id)) ? 'checked' : ''} /><span class="ql-row-text"><b>${esc(a.asset_code || '— ไม่มีเลขครุภัณฑ์ —')}</b><em>${esc(a.name || '—')}</em><small>${icon('map-pin', 12)} ${esc(a.location || 'ไม่ระบุสถานที่')}</small></span></label>`).join('') : `<div class="ql-empty">ไม่พบครุภัณฑ์ที่ตรงกับการค้นหา</div>`;
    const all = content.querySelector('#ql-all');
    all.checked = rows.length > 0 && rows.every(a => state.picked.has(String(a.id)));
    content.querySelector('#ql-picked-count').textContent = `เลือกแล้ว ${state.picked.size} จาก ${assets.length} รายการ`;
    renderIcons();
  };

  const labelHtml = (a, qr) => {
    const s = state.show;
    const meta = [s.loc && a.location ? `<span>${icon('map-pin', 9)}${esc(a.location)}</span>` : '', s.sn && a.serial_number ? `<span>S/N ${esc(a.serial_number)}</span>` : '', s.fy && a.fiscal_year ? `<span>ปีงบ ${esc(a.fiscal_year)}</span>` : ''].filter(Boolean).join('');
    const brand = `<div class="qs-brand"><img src="/ckr-logo.jpg" alt="" /><span>วพบ.จักรีรัช</span></div>`;
    if (state.style === 'b') return `<div class="qs qs-b"><div class="qs-band"><img src="/ckr-logo.jpg" alt="" /><span>ครุภัณฑ์ วพบ.จักรีรัช</span></div><div class="qs-body"><div class="qs-qr">${qr}</div><div class="qs-text"><b class="qs-code">${esc(a.asset_code || '—')}</b><em class="qs-name">${esc(a.name || '')}</em><div class="qs-meta">${meta}</div></div></div><div class="qs-foot">สแกนเพื่อดูข้อมูลครุภัณฑ์</div></div>`;
    if (state.style === 'c') return `<div class="qs qs-c"><div class="qs-text">${brand}<b class="qs-code">${esc(a.asset_code || '—')}</b><em class="qs-name">${esc(a.name || '')}</em><div class="qs-meta">${meta}</div></div><div class="qs-qrwrap"><div class="qs-qr">${qr}</div><small>SCAN ME</small></div></div>`;
    return `<div class="qs qs-a"><div class="qs-qr">${qr}</div><div class="qs-text">${brand}<b class="qs-code">${esc(a.asset_code || '—')}</b><em class="qs-name">${esc(a.name || '')}</em><div class="qs-meta">${meta}</div></div></div>`;
  };

  let renderToken = 0;
  const buildSheets = async () => {
    const token = ++renderToken;
    const size = SIZES.find(s => s.id === state.size) || SIZES[0];
    const per = PER_PAGE[size.id];
    const chosen = assets.filter(a => state.picked.has(String(a.id)));
    const cells = [];
    for (let i = 0; i < state.skip; i++) cells.push('<div class="qs-cell qs-blank"></div>');
    for (const a of chosen) { const qr = await qrSvg(assetScanUrl(a)); if (token !== renderToken) return null; for (let c = 0; c < state.copies; c++) cells.push(`<div class="qs-cell">${labelHtml(a, qr)}</div>`); }
    const pages = [];
    for (let i = 0; i < Math.max(cells.length, 1); i += per) pages.push(cells.slice(i, i + per));
    const n = chosen.length * state.copies;
    return { size, n, pages, html: pages.map(p => `<div class="ql-sheet ${state.cut ? 'cut' : ''}" style="--lw:${size.w}mm;--lh:${size.h}mm;--cols:${size.cols}"><div class="ql-grid ql-${size.id}">${p.join('')}</div></div>`).join('') };
  };
  const stage = content.querySelector('#ql-stage');
  const fitStage = () => { const w = stage.clientWidth - 32; const z = Math.min(1, w / 794); stage.style.setProperty('--qz', z.toFixed(3)); };
  const renderPreview = async () => {
    const r = await buildSheets(); if (!r) return;
    stage.innerHTML = r.n ? r.html : `<div class="ql-empty big">${icon('qr-code', 30)}<span>ยังไม่ได้เลือกครุภัณฑ์ · เลือกจากรายการด้านซ้าย</span></div>`;
    content.querySelector('#ql-sheet-info').textContent = r.n ? `${r.n} ดวง · ${r.pages.length} แผ่น A4 · ${r.size.label}` : 'ยังไม่มีรายการ';
    fitStage(); renderIcons();
  };
  const refresh = () => { renderList(); renderPreview(); };

  content.querySelector('#ql-q').addEventListener('input', e => { state.q = e.target.value; renderList(); });
  content.querySelector('#ql-cat').addEventListener('change', e => { state.cat = e.target.value; renderList(); });
  content.querySelector('#ql-loc').addEventListener('change', e => { state.loc = e.target.value; renderList(); });
  listEl.addEventListener('change', e => { const id = e.target.dataset.id; if (!id) return; e.target.checked ? state.picked.add(id) : state.picked.delete(id); refresh(); });
  content.querySelector('#ql-all').addEventListener('change', e => { filtered().forEach(a => e.target.checked ? state.picked.add(String(a.id)) : state.picked.delete(String(a.id))); refresh(); });
  content.querySelector('#ql-clear').addEventListener('click', () => { state.picked.clear(); refresh(); });
  content.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => { state.size = b.dataset.size; localStorage.setItem('bcn-ckr-ql-size', state.size); content.querySelectorAll('[data-size]').forEach(x => x.classList.toggle('on', x === b)); renderPreview(); }));
  content.querySelectorAll('[data-style]').forEach(b => b.addEventListener('click', () => { state.style = b.dataset.style; localStorage.setItem('bcn-ckr-ql-style', state.style); content.querySelectorAll('[data-style]').forEach(x => x.classList.toggle('on', x === b)); renderPreview(); }));
  content.querySelectorAll('[data-show]').forEach(c => c.addEventListener('change', () => { state.show[c.dataset.show] = c.checked; renderPreview(); }));
  content.querySelector('#ql-copies').addEventListener('input', e => { state.copies = Math.min(20, Math.max(1, Number(e.target.value) || 1)); renderPreview(); });
  content.querySelector('#ql-skip').addEventListener('input', e => { state.skip = Math.max(0, (Number(e.target.value) || 1) - 1); renderPreview(); });
  content.querySelector('#ql-cut').addEventListener('change', e => { state.cut = e.target.checked; renderPreview(); });
  content.querySelector('#ql-print').addEventListener('click', async () => {
    const r = await buildSheets(); if (!r || !r.n) return;
    document.querySelector('#ql-print-root')?.remove();
    const root = document.createElement('div'); root.id = 'ql-print-root'; root.innerHTML = r.html; document.body.append(root);
    document.body.classList.add('ql-printing'); renderIcons();
    const imgs = [...root.querySelectorAll('img')]; await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(res => { i.onload = i.onerror = res; })));
    window.print();
    setTimeout(() => { root.remove(); document.body.classList.remove('ql-printing'); }, 300);
  });
  window.addEventListener('resize', fitStage);
  refresh();
}

// ---------- หน้าที่เปิดเมื่อสแกน QR ----------
export function scanTargetId() { return new URLSearchParams(location.search).get('asset'); }
export function clearScanTarget() { const u = new URL(location.href); u.searchParams.delete('asset'); history.replaceState(null, '', u.pathname + u.search + u.hash); }

function scanHeader(a, { icon, esc, statusClass }) {
  const home = `<button class="sp-x" id="sp-home" aria-label="ไปหน้าหลัก" title="ไปหน้าหลัก">${icon('house', 18)}</button>`;
  return `<header class="sp-top sh-c"><div class="sh-in"><img src="/ckr-logo.jpg" alt="" /><div class="sh-txt"><strong>ข้อมูลครุภัณฑ์</strong><small>${icon('house', 11)} ทะเบียนครุภัณฑ์ <b>›</b> ${esc(a.asset_code || '—')}</small></div><span class="status-pill ${statusClass(a.status)}"><i></i>${esc(a.status || '—')}</span>${home}</div></header>`;
}

const MOVE_BTN = (() => { const v = new URLSearchParams(location.search).get('mb'); return ['a', 'b', 'c'].includes(v) ? v : 'a'; })();
function actionsHtml(a, { icon, esc, canEdit }) {
  const ins = canEdit ? `<button class="sp-act main" id="sp-inspect">${icon('clipboard-check', 18)}<span>บันทึกการตรวจสอบ</span></button>` : '';
  const his = `<button class="sp-act" id="sp-history">${icon('history', 18)}<span>ประวัติ</span></button>`;
  const edt = canEdit ? `<button class="sp-act" id="sp-edit">${icon('pencil', 18)}<span>แก้ไข</span></button>` : '';
  const where = [a.building, a.floor ? `ชั้น ${a.floor}` : '', a.location].filter(Boolean).join(' · ') || 'ยังไม่ระบุที่ตั้ง';
  if (MOVE_BTN === 'b') {
    const tile = (id, ic, t, cls = '') => `<button class="mb-tile ${cls}" id="${id}"><span class="mb-ic">${icon(ic, 22)}</span><span>${t}</span></button>`;
    return `<nav class="sp-actions mb-b">${canEdit ? tile('sp-inspect', 'clipboard-check', 'ตรวจสอบ', 't-ins') + tile('sp-move', 'truck', 'ย้ายที่ตั้ง', 't-mov') : ''}${tile('sp-history', 'history', 'ประวัติ', 't-his')}${canEdit ? tile('sp-edit', 'pencil', 'แก้ไข', 't-edt') : ''}</nav>`;
  }
  if (MOVE_BTN === 'c') {
    const mv = canEdit ? `<button class="mb-card" id="sp-move"><span class="mb-ic">${icon('truck', 22)}</span><span class="mb-txt"><b>ย้ายที่ตั้งครุภัณฑ์</b><small>${icon('map-pin', 12)} ปัจจุบัน: ${esc(where)}</small></span>${icon('chevron-right', 20)}</button>` : '';
    return `<nav class="sp-actions mb-c">${mv}<div class="mb-row">${ins}${his}${edt}</div></nav>`;
  }
  const mv = canEdit ? `<button class="sp-act mb-mov" id="sp-move">${icon('truck', 18)}<span>ย้ายที่ตั้ง</span></button>` : '';
  return `<nav class="sp-actions mb-a">${ins}<div class="mb-row">${mv}${his}${edt}</div></nav>`;
}

export function renderScanPage({ root, asset, infoHtml, icon, renderIcons, escapeHtml, normalizeAssetCategory, statusClass, thaiDateTime, canEdit, onInspect, onMove, onHistory, onEdit, onHome, loadImages }) {
  const esc = escapeHtml;
  if (!asset) {
    root.innerHTML = `<div class="sp"><header class="sp-top"><img src="/ckr-logo.jpg" alt="" /><div><strong>ข้อมูลครุภัณฑ์</strong><small>วพบ.จักรีรัช · CKR DATA CENTER</small></div></header><div class="sp-missing">${icon('search-x', 34)}<strong>ไม่พบครุภัณฑ์ตาม QR Code นี้</strong><span>รายการอาจถูกลบออกจากทะเบียนแล้ว หรือ QR Code ไม่ถูกต้อง</span><button class="button primary" id="sp-home">${icon('house', 16)} ไปหน้าหลัก</button></div></div>`;
    renderIcons(); root.querySelector('#sp-home').onclick = onHome; return;
  }
  const a = asset;
  const updated = thaiDateTime(a.updated_at || a.created_at);
  root.innerHTML = `<div class="sp">
    ${scanHeader(a, { icon, esc, statusClass, normalizeAssetCategory })}
    <div class="sp-body"><div class="sp-main"><section class="sp-hero">
      <div class="sp-photo" id="sp-photo"><div class="sp-noimg">${icon('image', 30)}<span>ไม่มีภาพ</span></div></div>
    </section>
    </div>

<div class="sp-side"><section class="sp-card"><h2>ข้อมูลครุภัณฑ์</h2>${infoHtml}
    </section>
    ${updated ? `<p class="sp-upd">${icon('clock-3', 13)} อัปเดตล่าสุด ${esc(updated.date)} ${esc(updated.time)}</p>` : ''}
    ${actionsHtml(a, { icon, esc, canEdit })}

  </div>`;
  renderIcons();
  root.querySelector('#sp-home').onclick = onHome;
  root.querySelector('#sp-inspect')?.addEventListener('click', onInspect);
  root.querySelector('#sp-move')?.addEventListener('click', onMove);
  root.querySelector('#sp-history')?.addEventListener('click', onHistory);
  root.querySelector('#sp-edit')?.addEventListener('click', onEdit);
  loadImages?.(root.querySelector('#sp-photo'));
}
