// หน้าจัดสรรครุภัณฑ์: หน่วยงานขอ เจ้าหน้าที่พิจารณา แล้วจัดสรรจากทะเบียน
import { prettySelects } from './pretty-select.js';
import { columnSort } from './column-sort.js';
import './allocation.css';
import * as S from './allocation-store.js';

const state = { tab: 'pool', show: 'open', q: '', dept: '', role: 'staff', as: '', owner: '', poolQ: '', picked: new Set(), logQ: '', logDept: '', logYear: '', logState: '', logMore: 50 };
const sorts = { pool: columnSort(), log: columnSort(), stock: columnSort(), depts: columnSort() }; // เรียงลำดับที่หัวคอลัมน์ของแต่ละแท็บ
const STEPS = ['ส่งคำขอ', 'พิจารณา', 'จัดสรร'];
const LEDGER = { grant: ['จัดสรร', 'arrow-right-left'], return: ['รับคืน', 'package-check'], offer: ['กำหนดให้จัดสรรได้', 'list-checks'], withdraw: ['ถอนออกจากรายการจัดสรร', 'undo-2'] };
const EVENT_ICONS = { request: 'send', approve: 'circle-check', reject: 'x', hand: 'handshake', cancel: 'x' };
const SHOW = [['open', 'กำลังดำเนินการ', k => ['request', 'approved'].includes(k)], ['request', 'รอพิจารณา', k => k === 'request'], ['approved', 'รอจัดสรร', k => k === 'approved'], ['closed', 'ปิดแล้ว', k => ['done', 'rejected', 'cancelled'].includes(k)]];

// เปิดหน้าจัดสรรที่แท็บคำขอ (กดจากกราฟสถานะในแดชบอร์ด)
export const openAllocationRequests = show => Object.assign(state, { tab: 'requests', show });

export function renderAllocation(ctx) {
  const { content, icon, renderIcons, escapeHtml: h, toast } = ctx;
  if (ctx.supabase && !S.remote.loadedAt) {
    content.innerHTML = '<div class="al-plain">กำลังโหลดข้อมูลจัดสรร…</div>';
    const mark = content.firstElementChild;
    S.load(ctx.supabase).then(() => { if (mark.isConnected) renderAllocation(ctx); }, error => { if (mark.isConnected) mark.textContent = error.message; });
    return;
  }
  if (S.remote.missing) {
    content.innerHTML = '<div class="page-heading"><div><h1>ระบบบริหารจัดการและจัดสรรครุภัณฑ์ วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</h1></div></div><div class="al-plain">ยังใช้งานไม่ได้ ต้องรันไฟล์ SQL 202612230004_allocation.sql ใน Supabase ก่อน แล้วโหลดหน้านี้ใหม่</div>';
    return;
  }
  const real = Boolean(S.remote.client);
  if (real) Object.assign(state, { role: 'staff', as: '' });
  // คนอื่นอาจบันทึกจากเครื่องอื่น เปิดหน้าอีกครั้งหลังผ่านไปหนึ่งนาทีจะโหลดใหม่
  if (real && Date.now() - S.remote.loadedAt > 60000) {
    S.remote.loadedAt = Date.now();
    S.load(ctx.supabase).then(() => { if (content.querySelector('.al-panel') && !document.querySelector('.al-dialog')) renderAllocation(ctx); }, error => toast(error.message, true));
  }
  S.open(ctx.assets, ctx.departments, ctx.types);
  const staff = ctx.isStaff && state.role === 'staff';
  // เจ้าหน้าที่ลองดูในฐานะหน่วยงานใดก็ได้ ส่วนบัญชีหน่วยงานเห็นเฉพาะของตัวเอง
  const own = ctx.isStaff ? [state.as || S.requests.find(r => S.status(r).key === 'request')?.dept || ctx.departments[0]].filter(Boolean) : ctx.ownDepartments;
  const offerDepts = !ctx.canOffer ? [] : staff ? ctx.departments : own; const canOffer = offerDepts.length > 0;
  const canRequest = ctx.canRequest; // ผู้ใช้งานทั่วไปขออุปกรณ์ไม่ได้
  const canGrant = staff; // จัดสรรได้เฉพาะงานไอที งานพัสดุ และผู้ดูแลระบบ หน่วยงานอื่นกำหนดครุภัณฑ์และส่งคำขอได้
  const visible = () => S.requests.filter(r => staff || own.includes(r.dept));
  const again = () => renderAllocation(ctx);
  const tabs = [['pool', 'ครุภัณฑ์สำหรับจัดสรร', 'package-check'], ['requests', 'คำขอจัดสรร', 'clipboard-list'], ['log', 'ประวัติการจัดสรร', 'history'], ...(staff ? [['stock', 'เทียบกับคำขอ', 'scale'], ['depts', 'แยกตามหน่วยงาน', 'building-2']] : [])];
  if (!tabs.some(([key]) => key === state.tab)) state.tab = 'pool';
  const pill = r => { const s = S.status(r); return `<span class="al-pill s-${s.key}">${s.label}</span>`; };
  const urgent = r => (r.urgent ? `<span class="al-urgent">${icon('zap', 13)} ด่วน</span>` : '');
  const options = (list, value) => list.map(o => `<option ${o === value ? 'selected' : ''}>${h(o)}</option>`).join('');
  const byId = new Map(ctx.assets.map(a => [String(a.id), a]));
  const nameOf = id => byId.get(String(id))?.name || '';
  const thumb = id => { const a = byId.get(String(id)); return a ? `<button type="button" class="al-th" data-open="${h(id)}" data-th="${h(id)}" title="ดูภาพและข้อมูลครุภัณฑ์" aria-label="ดูภาพและข้อมูล ${h(a.name || a.asset_code)}">${icon(ctx.iconOf(a), 20)}</button>` : ''; };
  const viewButton = id => `<button type="button" class="al-view" data-open="${h(id)}" aria-label="ดูข้อมูล ${h(nameOf(id))}">${icon('eye', 15)}<span>ดูข้อมูล</span></button>`;

  // ครุภัณฑ์ที่รับคืนเข้างานเทคโนโลยีสารสนเทศเสมอ
  const itDept = () => ctx.departments.find(x => x.includes('เทคโนโลยีสารสนเทศ')) || 'งานเทคโนโลยีสารสนเทศ';
  const placeFields = (building = '', floor = '') => [['building', 'อาคาร', ctx.buildings, building], ['floor', 'ชั้น', ctx.floors, floor]].map(([name, label, list, value]) => `<label>${label}<select name="${name}"><option value="">เลือก${label}</option>${options([...new Set([...list, value].filter(Boolean))], value)}</select></label>`).join('');
  const noPlace = v => (ctx.buildings.length && !v('building') ? 'เลือกอาคาร' : ctx.floors.length && !v('floor') ? 'เลือกชั้น' : '');
  const placeText = x => [x.location, x.floor && (/^ชั้น/.test(x.floor) ? x.floor : `ชั้น ${x.floor}`), x.building].filter(Boolean).join(' · ');

  // ---------- รายละเอียดรายหน่วยงาน ----------
  const deptData = name => {
    const assets = S.stock().filter(a => a.department === name).sort((a, b) => a.type.localeCompare(b.type, 'th') || a.code.localeCompare(b.code, 'th', { numeric: true }));
    const grants = S.ledger.filter(e => e.act === 'grant');
    return { assets, got: grants.filter(e => e.to === name && !S.after(e)) };
  };
  const tone = status => (status === 'พร้อมใช้งาน' ? 's-done' : /ซ่อม|จำหน่าย/.test(status) ? 's-rejected' : 's-approved');
  const assetRows = list => (list.length ? `<div class="al-dgrid">${list.map(a => `<article class="al-dcard">${thumb(a.id)}<div><strong>${h(a.name)}</strong><small>${h(a.code)}</small><small>${icon('user-round', 13)} ${h(a.person || 'ใช้ร่วมกันในหน่วยงาน')}</small><small>${icon('map-pin', 13)} ${h(placeText(a) || 'ยังไม่ระบุสถานที่')}</small></div><span class="al-pill ${tone(a.status)}">${h(a.status || '-')}</span></article>`).join('')}</div>` : '<p class="al-dnone">ยังไม่มีครุภัณฑ์</p>');
  const moveRows = list => (list.length ? `<ul class="al-moves">${list.map(e => { const next = S.after(e); return `<li>${thumb(e.id)}<div><strong>${h(e.name)}</strong><small>${h(e.code)} · ${h(e.no)} · ${S.thDate(e.date)}</small></div><span>${e.from === e.to ? 'ภายในหน่วยงาน' : `จาก ${h(e.from || '-')}`}${e.person ? `<small>${h(e.person)}</small>` : ''}</span><em class="al-pill ${next?.act === 'return' ? 's-cancelled' : 's-done'}">${next?.act === 'return' ? 'รับคืนแล้ว' : next ? 'จัดสรรต่อแล้ว' : 'ใช้งานอยู่'}</em></li>`; }).join('')}</ul>` : '<p class="al-dnone">ยังไม่มีรายการ</p>');
  content.innerHTML = `<div class="page-heading"><div><h1>ระบบบริหารจัดการและจัดสรรครุภัณฑ์ วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</h1><p>งานเทคโนโลยีสารสนเทศและงานพัสดุจัดสรรจากทะเบียนครุภัณฑ์ ${canRequest ? 'หน่วยงานอื่นส่งคำขอได้' : 'ผู้ใช้งานทั่วไปดูรายการได้อย่างเดียว'}</p></div><div class="heading-actions">${canOffer ? `<button class="button secondary" id="al-offer">${icon('list-checks', 17)} กำหนดครุภัณฑ์</button>` : ''}${canRequest ? `<button class="button ${canGrant ? 'secondary' : 'primary'}" id="al-new">${icon('plus', 17)} ขออุปกรณ์</button>` : ''}${canGrant ? `<button class="button primary" id="al-grant">${icon('arrow-right-left', 17)} จัดสรรครุภัณฑ์</button>` : ''}</div></div>
    ${real ? '' : `<div class="al-preview">${icon('flask-conical', 17)}<span><b>โหมดตัวอย่าง</b> คำขอและการจัดสรรเป็นข้อมูลสมมติ เก็บในเบราว์เซอร์นี้เท่านั้น</span>
      ${ctx.isStaff ? `<div class="al-seg" role="group" aria-label="มุมมอง"><button data-role="staff" aria-pressed="${staff}">มุมมองงานไอที / พัสดุ</button><button data-role="dept" aria-pressed="${!staff}">มุมมองหน่วยงานอื่น</button></div>` : ''}<button class="al-reset" id="al-reset">เริ่มข้อมูลใหม่</button></div>`}
    ${!real && ctx.isStaff && !staff ? `<label class="al-as">ดูในฐานะ<select id="al-as">${options(ctx.departments, own[0])}</select></label>` : ''}
    <div class="al-kpis" id="al-kpis"></div>
    <section class="panel al-panel">${tabs.length > 1 ? `<div class="al-tabs" role="tablist">${tabs.map(([key, label, ic]) => `<button role="tab" aria-selected="${state.tab === key}" data-tab="${key}">${icon(ic, 17)}<span>${label}</span></button>`).join('')}</div>` : ''}<div id="al-body"></div></section>`;
  prettySelects(content);
  const $ = selector => content.querySelector(selector);
  $('#al-new')?.addEventListener('click', openRequest); $('#al-offer')?.addEventListener('click', () => openOffer()); $('#al-grant')?.addEventListener('click', () => openGrant());
  $('#al-reset')?.addEventListener('click', () => { S.reset(ctx.departments, ctx.types); again(); toast('สร้างข้อมูลตัวอย่างใหม่แล้ว'); });
  $('#al-as')?.addEventListener('change', e => { state.as = e.target.value; again(); });
  content.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => { state.role = b.dataset.role; again(); }));
  content.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; again(); }));

  const bar = $('.al-tabs'); const on = bar?.querySelector('[aria-selected=true]'); if (on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 12; // แท็บที่เปิดอยู่ไม่หลุดขอบจอมือถือ
  const list = visible(); const count = key => list.filter(r => S.status(r).key === key).length;
  const grants = S.ledger.filter(e => e.act === 'grant' && (staff || own.includes(e.from) || own.includes(e.to)));
  const kpis = [['pool', 'พร้อมจัดสรร', 'package-check', S.stock().filter(a => a.ready).length, 'เครื่อง'], ['request', 'รอพิจารณา', 'inbox', count('request'), 'คำขอ'], ['approved', 'รอจัดสรร', 'search-check', count('approved'), 'คำขอ'], ['given', 'จัดสรรแล้ว', 'circle-check', grants.filter(e => !S.after(e)).length, 'เครื่อง']];
  $('#al-kpis').innerHTML = kpis.map(([key, label, ic, n, unit]) => `<button class="al-kpi k-${key}" data-kpi="${key}"><i>${icon(ic, 22)}</i><span>${label}<b>${n}<small>${unit}</small></b></span></button>`).join('');
  content.querySelectorAll('[data-kpi]').forEach(b => b.addEventListener('click', () => { if (b.dataset.kpi === 'pool') Object.assign(state, { tab: 'pool', owner: '', poolQ: '' }); else if (b.dataset.kpi === 'given') Object.assign(state, { tab: 'log', logQ: '', logDept: '', logYear: '', logState: 'out' }); else { state.tab = 'requests'; state.show = b.dataset.kpi; } again(); }));
  const body = $('#al-body');
  ({ requests: drawRequests, pool: drawPool, log: drawLog, stock: drawStock, depts: drawDepts })[state.tab]();
  renderIcons();

  // ---------- คำขอ ----------
  function drawRequests() {
    body.innerHTML = `<div class="al-bar"><div class="al-chips">${SHOW.map(([key, label, test]) => `<button data-show="${key}" aria-pressed="${state.show === key}">${label} <b>${list.filter(r => test(S.status(r).key)).length}</b></button>`).join('')}</div>
      <div class="al-find"><input id="al-q" type="search" placeholder="ค้นหาเลขคำขอ อุปกรณ์ ผู้ขอ" aria-label="ค้นหาคำขอ" value="${h(state.q)}">${staff ? `<select id="al-dept" aria-label="หน่วยงาน"><option value="">ทุกหน่วยงาน</option>${options(ctx.departments, state.dept)}</select>` : ''}</div></div><div class="al-list" id="al-list"></div>`;
    body.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => { state.show = b.dataset.show; again(); }));
    body.querySelector('#al-q').addEventListener('input', e => { state.q = e.target.value; cards(); });
    body.querySelector('#al-dept')?.addEventListener('change', e => { state.dept = e.target.value; cards(); });
    cards();
  }
  function cards() {
    const test = SHOW.find(([key]) => key === state.show)[2]; const q = state.q.trim().toLocaleLowerCase();
    const rows = list.filter(r => test(S.status(r).key) && (!staff || !state.dept || r.dept === state.dept) && (!q || [r.no, r.dept, r.who, r.reason, ...r.lines.flatMap(l => [l.type, ...l.picks.map(p => p.code)])].join(' ').toLocaleLowerCase().includes(q)))
      .sort((a, b) => (state.show === 'closed' ? 0 : Number(b.urgent) - Number(a.urgent) || a.needBy.localeCompare(b.needBy)) || b.no.localeCompare(a.no));
    const box = body.querySelector('#al-list');
    box.innerHTML = rows.map(card).join('') || `<div class="al-empty">${icon('inbox', 34)}<strong>ไม่มีคำขอในกลุ่มนี้</strong><span>ลองเลือกกลุ่มอื่น หรือกด “ขอจัดสรรครุภัณฑ์”</span></div>`;
    box.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => ({ detail: openDetail, decide: openDecide, fulfil: openFulfil, stop: openStop })[b.dataset.act](S.requests.find(r => r.no === b.dataset.no))));
    renderIcons();
  }
  function lineText(r, l) {
    if (!r.approvedOn || r.closed) return `ขอ ${l.qty} เครื่อง`;
    return l.approved < l.qty ? `อนุมัติ ${l.approved} จาก ${l.qty} เครื่อง` : `อนุมัติ ${l.approved} เครื่อง`;
  }
  function card(r) {
    const s = S.status(r); const dates = [r.createdOn, r.approvedOn, r.givenOn];
    const act = (name, ic, label, kind = 'secondary') => `<button class="button ${kind}" data-act="${name}" data-no="${r.no}">${ic ? icon(ic, 16) : ''} ${label}</button>`;
    const stop = s.step < 3 && !r.closed ? act('stop', 'ban', staff ? 'ไม่อนุมัติ / ยกเลิก' : 'ยกเลิกคำขอ', 'secondary al-stop') : '';
    const buttons = !staff ? '' : s.key === 'request' ? act('decide', 'clipboard-check', 'พิจารณาคำขอ', 'primary')
      : s.key === 'approved' ? act('fulfil', 'arrow-right-left', 'จัดสรร', 'primary') : '';
    const left = Math.round((new Date(r.needBy) - new Date(S.today())) / 864e5); const open = s.step < 3 && !r.closed;
    return `<article class="al-card"><header><b>${r.no}</b>${urgent(r)}${pill(r)}</header>
      <div class="al-who"><h4>${h(r.dept)}</h4><p>${h(r.who)}</p><ul>${r.lines.map(l => `<li><span>${h(l.type)}</span><em>${lineText(r, l)}</em></li>`).join('')}</ul></div>
      <ol class="al-steps">${STEPS.map((label, i) => { const cls = r.closed && i === s.step ? 'stop' : i < s.step ? 'done' : i === s.step ? 'now' : ''; return `<li class="${cls}"><i>${cls === 'done' ? '✓' : cls === 'stop' ? '×' : i + 1}</i><strong>${label}</strong><small>${i === 2 && r.approvedOn ? `${S.picked(r)}/${S.approved(r)} เครื่อง` : dates[i] ? S.thDate(dates[i]) : ''}</small></li>`; }).join('')}</ol>
      <aside><small>ต้องการใช้ภายใน</small><strong>${S.thDate(r.needBy)}</strong>${open ? `<span class="${left < 0 ? 'late' : left <= 3 ? 'soon' : ''}">${left < 0 ? `เลยมา ${-left} วัน` : left === 0 ? 'วันนี้' : `อีก ${left} วัน`}</span>` : ''}</aside>
      ${r.note && (r.closed || S.approved(r) < S.asked(r)) ? `<p class="al-why ${r.closed ? 'no' : ''}">${icon('info', 16)}<span><b>${r.closed === 'cancelled' ? 'เหตุผลที่ยกเลิก' : r.closed ? 'เหตุผลที่ไม่อนุมัติ' : 'หมายเหตุ'}:</b> ${h(r.note)}</span></p>` : ''}
      <footer><p>${icon('message-square-text', 15)} ${h(r.reason)}</p>${stop}${act('detail', '', 'ดูรายละเอียด')}${buttons}</footer></article>`;
  }

  // ---------- ครุภัณฑ์ที่แต่ละหน่วยงานกำหนดให้จัดสรรได้ ----------
  function drawPool() {
    const all = S.stock().filter(a => a.offer); const owners = [...new Set(all.map(a => a.department).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
    if (!owners.includes(state.owner)) state.owner = '';
    body.innerHTML = `<div class="al-bar"><div class="al-chips"><button data-owner="" aria-pressed="${!state.owner}">ทุกหน่วยงาน <b>${all.length}</b></button>${owners.map(o => `<button data-owner="${h(o)}" aria-pressed="${state.owner === o}">${h(o)} <b>${all.filter(a => a.department === o).length}</b></button>`).join('')}</div>
      <div class="al-find"><input id="al-pq" type="search" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ ประเภท" aria-label="ค้นหาครุภัณฑ์" value="${h(state.poolQ)}"></div></div><div class="al-pad" id="al-pool"></div>`;
    // เครื่องที่ติ๊กไว้จัดสรรพร้อมกัน จำไว้ข้ามการกรองและค้นหา
    const can = new Set(all.filter(a => canGrant && a.ready).map(a => a.id)); state.picked = new Set([...state.picked].filter(id => can.has(id)));
    let shown = [];
    const marks = () => {
      const bar = body.querySelector('#al-sel'); if (!bar) return;
      const n = state.picked.size; const on = shown.filter(id => state.picked.has(id)).length;
      const every = bar.querySelector('#al-selall'); every.checked = shown.length > 0 && on === shown.length; every.indeterminate = on > 0 && on < shown.length;
      bar.querySelector('#al-selall + span').textContent = `เลือกทั้งหมดที่แสดง (${shown.length})`;
      bar.querySelector('b').textContent = n ? `เลือกแล้ว ${n} เครื่อง` : 'ติ๊กเลือกเครื่องเพื่อจัดสรรพร้อมกัน';
      bar.querySelector('#al-selclear').hidden = !n; bar.querySelector('#al-selgo').disabled = !n; bar.classList.toggle('on', n > 0);
      body.querySelectorAll('[data-pick]').forEach(x => { x.checked = state.picked.has(x.dataset.pick); x.closest('tr').classList.toggle('on', x.checked); });
    };
    body.querySelectorAll('[data-owner]').forEach(b => b.addEventListener('click', () => { state.owner = b.dataset.owner; again(); }));
    const rows = () => {
      const q = state.poolQ.trim().toLocaleLowerCase(); const box = body.querySelector('#al-pool');
      const columns = [...(can.size ? [null] : []), { label: 'เลขครุภัณฑ์', get: a => a.code }, { label: 'ประเภท', get: a => a.type }, { label: 'หน่วยงานเจ้าของ', get: a => a.department }, { label: 'สถานะในทะเบียน', get: a => a.status }, { label: 'กำหนดโดย', get: a => a.offer.by }, null];
      const list = sorts.pool.rows(columns, all.filter(a => (!state.owner || a.department === state.owner) && (!q || `${a.code} ${a.name} ${a.type}`.toLocaleLowerCase().includes(q))).sort((a, b) => a.department.localeCompare(b.department, 'th') || a.code.localeCompare(b.code)));
      box.innerHTML = list.length ? `<div class="al-scroll"><table class="al-table"><thead><tr>${can.size ? '<th>เลือก</th>' : ''}<th>ครุภัณฑ์</th><th>ประเภท</th><th>หน่วยงานเจ้าของ</th><th>สถานะในทะเบียน</th><th>กำหนดโดย</th><th>จัดการ</th></tr></thead><tbody>${list.map(a => `<tr>${can.size ? `<td class="n" data-l="เลือก">${can.has(a.id) ? `<input type="checkbox" class="al-tick" data-pick="${h(a.id)}" aria-label="เลือก ${h(a.name)} ${h(a.code)}">` : '-'}</td>` : ''}<td data-l="ครุภัณฑ์"><div class="al-cell">${thumb(a.id)}<button class="al-name" data-open="${h(a.id)}"><strong>${h(a.name)}</strong><small>${h(a.code)}</small></button></div></td><td data-l="ประเภท">${h(a.type)}</td><td data-l="หน่วยงานเจ้าของ">${h(a.department || '-')}</td><td class="n" data-l="สถานะในทะเบียน">${h(a.status || '-')}</td><td data-l="กำหนดโดย"><div>${h(a.offer.by || '-')}<small class="al-sub">${S.thDate(a.offer.on)}${a.ready ? '' : ' · ตอนนี้จัดสรรไม่ได้'}</small></div></td><td class="n"><div class="al-acts">${canGrant && a.ready ? `<button class="al-view go" data-grant="${h(a.id)}">${icon('arrow-right-left', 15)} จัดสรร</button>` : ''}${a.offer && offerDepts.includes(a.department) ? `<button class="al-link red" data-drop="${h(a.id)}">ยกเลิกกำหนด</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="al-empty">${icon('package-open', 34)}<strong>${all.length ? 'ไม่พบครุภัณฑ์ที่ค้นหา' : 'ยังไม่มีครุภัณฑ์พร้อมจัดสรร'}</strong><span>${canOffer ? 'กด “กำหนดครุภัณฑ์” เพื่อเลือกจากทะเบียน' : 'ผู้ดูแลของหน่วยงานเป็นผู้กำหนด'}</span></div>`;
      shown = list.filter(a => can.has(a.id)).map(a => a.id);
      if (can.size && list.length) box.insertAdjacentHTML('beforeend', `<div class="al-sel" id="al-sel"><label class="al-check"><input type="checkbox" id="al-selall"> <span></span></label><b></b><button type="button" class="al-link" id="al-selclear">ล้างที่เลือก</button><button type="button" class="button primary" id="al-selgo">${icon('arrow-right-left', 16)} จัดสรรที่เลือก</button></div>`);
      sorts.pool.mount({ table: box.querySelector('table'), onChange: rows });
      bindOpen(box); renderIcons(); marks();
      box.querySelector('#al-selall')?.addEventListener('change', e => { shown.forEach(id => state.picked[e.target.checked ? 'add' : 'delete'](id)); marks(); });
      box.querySelector('#al-selclear')?.addEventListener('click', () => { state.picked.clear(); marks(); });
      box.querySelector('#al-selgo')?.addEventListener('click', () => openGrant([...state.picked]));
      box.querySelectorAll('[data-pick]').forEach(x => x.addEventListener('change', () => { state.picked[x.checked ? 'add' : 'delete'](x.dataset.pick); marks(); }));
      box.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; try { await S.actions.withdraw(b.dataset.drop, ctx.userName); } catch (error) { again(); toast(error.message, true); return; } again(); toast('ยกเลิกการกำหนดแล้ว ข้อมูลในทะเบียนยังอยู่เหมือนเดิม'); }));
    };
    body.querySelector('#al-pool').addEventListener('click', e => { const b = e.target.closest('[data-grant]'); if (b) openGrant(b.dataset.grant); });
    body.querySelector('#al-pq').addEventListener('input', e => { state.poolQ = e.target.value; rows(); }); rows();
  }

  // ---------- ประวัติการจัดสรร ----------
  function drawLog() {
    const mine = grants; const years = [...new Set(mine.map(e => S.fiscal(e.date)))].sort((a, b) => b - a);
    const names = [...new Set(mine.flatMap(e => [e.from, e.to]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
    if (!names.includes(state.logDept)) state.logDept = ''; if (!years.includes(+state.logYear)) state.logYear = '';
    body.innerHTML = `<div class="al-bar al-logbar"><label>ค้นหา<input id="lg-q" type="search" placeholder="เลขที่ ครุภัณฑ์ ผู้รับ ผู้จัดสรร" value="${h(state.logQ)}"></label><label>หน่วยงาน<select id="lg-dept"><option value="">ทุกหน่วยงาน</option>${options(names, state.logDept)}</select></label><label>ปีงบประมาณ<select id="lg-year"><option value="">ทุกปี</option>${options(years, +state.logYear)}</select></label><label>สถานะ<select id="lg-state">${[['', 'ทุกสถานะ'], ['out', 'ยังไม่คืน'], ['back', 'รับคืนแล้ว']].map(([v, t]) => `<option value="${v}" ${v === (state.logState || '') ? 'selected' : ''}>${t}</option>`).join('')}</select></label><button class="button secondary" id="lg-csv">${icon('download', 16)} ส่งออก CSV</button></div><div class="al-pad" id="lg-body"></div>`;
    const columns = [{ label: 'เลขที่', get: e => e.no }, { label: 'เลขครุภัณฑ์', get: e => e.code }, { label: 'หน่วยงานที่จัดสรร', get: e => e.from }, { label: 'จัดสรรให้', get: e => e.person || e.to }, { label: 'ผู้จัดสรร', get: e => e.by }, { label: 'วันที่รับคืน', get: e => { const next = S.after(e); return next?.act === 'return' ? next.date : ''; } }, null];
    const rows = () => { const q = state.logQ.trim().toLocaleLowerCase(); return sorts.log.rows(columns, mine.filter(e => (!state.logState || (state.logState === 'out' ? !S.after(e) : S.after(e)?.act === 'return')) && (!state.logDept || [e.from, e.to].includes(state.logDept)) && (!state.logYear || S.fiscal(e.date) === +state.logYear) && (!q || [e.no, e.code, e.name, e.type, e.from, e.to, e.person, e.by, e.location, e.note].join(' ').toLocaleLowerCase().includes(q))).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))); };
    const returned = e => {
      const next = S.after(e); if (next?.act === 'return') return `<div><strong>${S.thDate(next.date)}</strong><small class="al-sub">รับคืนโดย ${h(next.by)}</small></div>`;
      if (next) return '<span class="al-pill s-cancelled">จัดสรรต่อแล้ว</span>';
      return canGrant ? `<button class="al-view go" data-return="${S.ledger.indexOf(e)}">${icon('undo-2', 15)}<span>รับคืน</span></button>` : 'ยังไม่คืน';
    };
    const draw = () => {
      const list = rows(); const box = body.querySelector('#lg-body'); body.querySelector('#lg-csv').disabled = !list.length;
      box.innerHTML = list.length ? `<p class="al-count">พบ <b>${list.length}</b> รายการ</p><div class="al-scroll"><table class="al-table al-log"><thead><tr><th>เลขที่</th><th>ครุภัณฑ์</th><th>หน่วยงานที่จัดสรร</th><th>จัดสรรให้</th><th>ผู้จัดสรร</th><th>วันที่รับคืน</th><th>ประวัติ</th></tr></thead><tbody>${list.slice(0, state.logMore).map(e => `<tr><td class="al-nb" data-l="เลขที่"><div><strong>${e.no}</strong><small class="al-sub">จัดสรร ${S.thDate(e.date)}</small></div></td><td data-l="ครุภัณฑ์"><div class="al-cell">${thumb(e.id)}<button class="al-name" data-trail="${h(e.id)}"><strong>${h(e.name)}</strong><small>${h(e.code)}</small></button></div></td><td data-l="หน่วยงานที่จัดสรร">${h(e.from || '-')}</td><td data-l="จัดสรรให้"><div><strong>${h(e.person || e.to)}</strong>${e.person ? `<small class="al-sub">${h(e.to)}</small>` : ''}<small class="al-sub">${h(placeText(e))}</small>${e.note ? `<small class="al-sub al-remark">หมายเหตุ: ${h(e.note)}</small>` : ''}</div></td><td data-l="ผู้จัดสรร">${h(e.by)}</td><td class="n al-nb" data-l="วันที่รับคืน">${returned(e)}</td><td class="n al-nb"><button class="al-view" data-trail="${h(e.id)}">${icon('history', 15)}<span>ดูประวัติ</span></button>${canGrant ? ` <button class="al-view" data-edit="${S.ledger.indexOf(e)}">${icon('pencil', 15)}<span>แก้ไข</span></button>` : ''}</td></tr>`).join('')}</tbody></table></div>${list.length > state.logMore ? '<button class="button secondary al-more" id="lg-more">แสดงเพิ่ม</button>' : ''}`
        : `<div class="al-empty">${icon('history', 34)}<strong>${mine.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีประวัติการจัดสรร'}</strong></div>`;
      sorts.log.mount({ table: box.querySelector('table'), onChange: draw });
      bindOpen(box); renderIcons(); box.querySelectorAll('[data-trail]').forEach(b => b.addEventListener('click', () => openTrail(b.dataset.trail))); box.querySelectorAll('[data-return]').forEach(b => b.addEventListener('click', () => openReturn(S.ledger[+b.dataset.return]))); box.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openEdit(S.ledger[+b.dataset.edit]))); box.querySelector('#lg-more')?.addEventListener('click', () => { state.logMore += 50; draw(); });
    };
    body.querySelector('#lg-q').addEventListener('input', e => { state.logQ = e.target.value; draw(); }); body.querySelector('#lg-dept').addEventListener('change', e => { state.logDept = e.target.value; draw(); }); body.querySelector('#lg-year').addEventListener('change', e => { state.logYear = e.target.value; draw(); }); body.querySelector('#lg-state').addEventListener('change', e => { state.logState = e.target.value; draw(); });
    body.querySelector('#lg-csv').addEventListener('click', () => {
      const cell = value => `"${String(value ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const csv = [['เลขที่', 'วันที่จัดสรร', 'เลขครุภัณฑ์', 'ชื่อครุภัณฑ์', 'ประเภท', 'หน่วยงานที่จัดสรร', 'ผู้รับผิดชอบเดิม', 'จัดสรรให้ (ผู้ใช้งาน)', 'จัดสรรให้ (หน่วยงาน)', 'สถานที่ใช้งาน', 'อาคาร', 'ชั้น', 'หมายเหตุ', 'ผู้จัดสรร', 'วันที่รับคืน', 'ผู้รับคืน', 'บันทึกเมื่อ'], ...rows().map(e => { const next = S.after(e); return [e, next?.act === 'return' ? next : null]; }).map(([e, back]) => [e.no, S.thDate(e.date), e.code, e.name, e.type, e.from, e.fromPerson, e.person || 'ใช้ร่วมกันในหน่วยงาน', e.to, e.location, e.building, e.floor, e.note, e.by, back ? S.thDate(back.date) : '', back?.by, `${S.thDate(e.at)} เวลา ${S.thTime(e.at)} น.`])].map(row => row.map(cell).join(',')).join('\r\n');
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' })), download: `ประวัติการจัดสรร-${S.today()}.csv` }); link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    draw();
  }
  // รับเครื่องคืนจากผู้รับ เครื่องกลับไปหน่วยงานเดิมหรือหน่วยงานที่เลือก แล้วจัดสรรใหม่ได้ถ้าใช้งานได้
  function openReturn(e) {
    const choice = (value, ic, title, text) => `<label class="al-choice ok"><input type="radio" name="status" value="${value}" ${value === 'พร้อมใช้งาน' ? 'checked' : ''}><i>${icon(ic, 19)}</i><span><strong>${title}</strong><small>${text}</small></span></label>`;
    const d = dialog({ title: `รับคืน ${e.code}`, sub: `${e.name} · ${e.no}`, ic: 'undo-2', submit: 'บันทึกรับคืน', html: `<section class="af-section al-now">${thumb(e.id)}<div><small>รับคืนจาก</small><strong>${h(e.person || e.to)}</strong><span>${h([e.person && e.to, placeText(e), `จัดสรรเมื่อ ${S.thDate(e.date)}`].filter(Boolean).join(' · '))}</span></div>${viewButton(e.id)}</section>
      <section class="af-section"><h3 class="al-h3">สภาพเครื่อง</h3><div class="al-choices">${choice('พร้อมใช้งาน', 'circle-check', 'ใช้งานได้', 'กลับไปพร้อมจัดสรร')}${choice('ซ่อมบำรุง', 'wrench', 'ชำรุด', 'เปลี่ยนสถานะเป็นซ่อมบำรุง')}</div>
      <div class="al-grid al-to"><label>วันที่รับคืน<input type="date" name="date" value="${S.today()}" min="${e.date}" max="${S.today()}"></label><label>คืนเข้าหน่วยงาน<input name="to" value="${h(itDept())}" readonly></label>${placeFields(e.fromBuilding, e.fromFloor)}<label class="wide">สถานที่เก็บ<input name="location" list="rt-loc" maxlength="160" value="${h(e.fromLocation || '')}" placeholder="เลือกหรือพิมพ์สถานที่"><datalist id="rt-loc">${ctx.locations.map(x => `<option value="${h(x)}"></option>`).join('')}</datalist></label><label class="wide">หมายเหตุ<input name="note" maxlength="500" placeholder="ไม่บังคับ"></label></div></section>` });
    bindOpen(d.modal);
    d.onSubmit(async f => {
      const v = key => String(f.get(key) || '').trim();
      if (!v('date') || v('date') > S.today() || v('date') < e.date) return `เลือกวันที่รับคืนตั้งแต่ ${S.thDate(e.date)} ถึงวันนี้`; if (!v('to')) return 'เลือกหน่วยงานที่รับเครื่องคืน'; if (noPlace(v)) return noPlace(v); if (!v('location')) return 'กรอกสถานที่เก็บ';
      await S.actions.takeBack(e, ctx.userName, { building: v('building'), floor: v('floor'), to: v('to'), location: v('location'), status: v('status'), date: v('date'), note: v('note') });
      await reload(); finish(d, `รับคืน ${e.code} แล้ว`);
    });
  }
  // แก้รายการจัดสรรที่กรอกผิด ระบบบันทึกว่าใครแก้เมื่อไร
  function openEdit(e) {
    const select = (name, label, value) => `<label>${label}<select name="${name}"><option value="">เลือกหน่วยงาน</option>${options([...new Set([...ctx.departments, value].filter(Boolean))], value)}</select></label>`;
    const people = dept => (ctx.peopleOf?.(dept) || []).map(x => `<option value="${h(x)}"></option>`).join('');
    const d = dialog({ title: `แก้ไขการจัดสรร ${e.no}`, sub: `${e.name} · ${e.code}`, ic: 'pencil', submit: 'บันทึกการแก้ไข', html: `<section class="af-section"><div class="al-grid al-to">${select('from', 'หน่วยงานที่จัดสรร', e.from)}${select('to', 'หน่วยงานที่รับ', e.to)}<label class="wide">ผู้ใช้งาน<input name="person" list="ed-people" maxlength="160" value="${h(e.person || '')}" placeholder="เว้นว่าง = ใช้ร่วมกันในหน่วยงาน"><datalist id="ed-people">${people(e.to)}</datalist></label>${placeFields(e.building, e.floor)}<label class="wide">สถานที่ตั้ง<input name="location" list="ed-loc" maxlength="160" value="${h(e.location || '')}"><datalist id="ed-loc">${ctx.locations.map(x => `<option value="${h(x)}"></option>`).join('')}</datalist></label><label class="wide">หมายเหตุการจัดสรร<input name="note" maxlength="500" value="${h(e.note || '')}" placeholder="ไม่บังคับ"></label></div></section>` });
    d.modal.querySelector('[name=to]').addEventListener('change', ev => { d.modal.querySelector('#ed-people').innerHTML = people(ev.target.value); });
    d.onSubmit(async f => {
      const v = key => String(f.get(key) || '').trim();
      if (!v('to')) return 'เลือกหน่วยงานที่รับ'; if (!v('location')) return 'กรอกสถานที่ตั้ง';
      if (['from', 'to', 'person', 'location', 'building', 'floor', 'note'].every(k => v(k) === String(e[k] || ''))) return 'ยังไม่ได้แก้ไขข้อมูล';
      await S.actions.editGrant(e, ctx.userName, { from: v('from'), to: v('to'), person: v('person'), location: v('location'), building: v('building'), floor: v('floor'), note: v('note') });
      await reload(); finish(d, `แก้ไข ${e.no} แล้ว`);
    });
  }
  // ทุกเหตุการณ์ของเครื่องหนึ่ง ตั้งแต่กำหนดให้จัดสรรจนถึงผู้ใช้ปัจจุบัน
  function openTrail(id) {
    const events = S.trail(id); const now = S.stock().find(a => a.id === id); const last = events[0];
    const d = dialog({ title: `ประวัติการจัดสรร ${last.code}`, sub: last.name, ic: 'history', html: `${now ? `<section class="af-section al-now">${thumb(id)}<div><small>อยู่ที่ตอนนี้</small><strong>${h(now.department || '-')}</strong><span>${h([now.person || 'ใช้ร่วมกันในหน่วยงาน', placeText(now)].filter(Boolean).join(' · '))}</span></div>${viewButton(id)}</section>` : ''}
      <section class="af-section"><ol class="al-events">${events.map(e => `<li class="e-${e.act === 'grant' ? 'hand' : e.act}"><i>${icon(LEDGER[e.act][1], 15)}</i><div><strong>${e.act === 'grant' ? `${h(e.from || '-')} จัดสรรให้ ${h(e.to)}` : e.act === 'return' ? `รับคืนจาก ${h(e.fromPerson || e.from)}` : `${h(e.from)} ${LEDGER[e.act][0]}`}</strong>${e.act === 'grant' ? `<p>${h([e.person ? `ผู้ใช้งาน ${e.person}` : 'ใช้ร่วมกันในหน่วยงาน', placeText(e), `วันที่ ${S.thDate(e.date)}`, e.no, e.editedBy && `แก้ไขโดย ${e.editedBy} ${S.thDate(e.editedAt)} เวลา ${S.thTime(e.editedAt)} น.`].join(' · '))}</p>${e.note ? `<p>${h(e.note)}</p>` : ''}` : ''}${e.act === 'return' ? `<p>${h([`คืนเข้า ${e.to}`, placeText(e), `สถานะ ${e.status}`, `วันที่ ${S.thDate(e.date)}`, e.no].join(' · '))}</p>${e.note ? `<p>${h(e.note)}</p>` : ''}` : ''}<small>${h(e.by)} · บันทึก ${S.thDate(e.at)} เวลา ${S.thTime(e.at)} น.</small></div></li>`).join('')}</ol></section>` });
    bindOpen(d.modal);
  }

  // ---------- ของพร้อมจัดสรรเทียบกับความต้องการ ----------
  function drawStock() {
    const all = S.stock(); const rows = new Map(); const row = t => rows.get(t) || rows.set(t, { type: t, ready: 0, asking: 0, waiting: 0 }).get(t);
    all.forEach(a => { if (a.ready) row(a.type).ready += 1; });
    S.requests.filter(r => !r.closed).forEach(r => r.lines.forEach(l => { if (r.approvedOn) row(l.type).waiting += Math.max(0, l.approved - l.picks.length); else row(l.type).asking += l.qty; }));
    const data = [...rows.values()].map(x => ({ ...x, short: Math.max(0, x.waiting + x.asking - x.ready) })).sort((a, b) => b.short - a.short || b.ready - a.ready);
    const lack = data.filter(x => x.short);
    const list = sorts.stock.rows([{ label: 'ประเภทอุปกรณ์', get: x => x.type }, { label: 'พร้อมจัดสรร', get: x => x.ready }, { label: 'อนุมัติแล้วรอเครื่อง', get: x => x.waiting }, { label: 'รอพิจารณา', get: x => x.asking }, { label: 'ผลเทียบ', get: x => x.short }, null], data);
    body.innerHTML = `<div class="al-pad">${lack.length ? `<p class="al-note warn">${icon('triangle-alert', 17)}<span>ถ้าให้ครบทุกคำขอ จะขาด ${lack.map(x => `<b>${h(x.type)} ${x.short} เครื่อง</b>`).join(', ')}</span></p>` : ''}
      <div class="al-scroll"><table class="al-table"><thead><tr><th>ประเภทอุปกรณ์</th><th>พร้อมจัดสรร</th><th>อนุมัติแล้วรอเครื่อง</th><th>รอพิจารณา</th><th>ผลเทียบ</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td data-l="ประเภท"><strong>${h(x.type)}</strong></td><td class="n" data-l="พร้อมจัดสรร"><b class="big">${x.ready}</b></td><td class="n" data-l="อนุมัติแล้วรอเครื่อง">${x.waiting}</td><td class="n" data-l="รอพิจารณา">${x.asking}</td><td class="n" data-l="ผลเทียบ">${x.short ? `<span class="al-pill s-rejected">ขาด ${x.short}</span>` : '<span class="al-pill s-done">เพียงพอ</span>'}</td><td class="n">${x.ready ? `<button class="al-link" data-type="${h(x.type)}">ดูเครื่อง</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">ยังไม่มีครุภัณฑ์พร้อมจัดสรรและคำขอ</td></tr>'}</tbody></table></div>
      <p class="al-hint">พร้อมจัดสรร นับเฉพาะเครื่องที่กำหนดครุภัณฑ์สำหรับจัดสรรไว้แล้วและยังใช้งานได้</p></div>`;
    sorts.stock.mount({ table: body.querySelector('table'), onChange: () => { drawStock(); renderIcons(); } });
    body.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => {
      const d = dialog({ title: b.dataset.type, sub: 'เครื่องที่พร้อมจัดสรร', ic: 'package-check', html: `<section class="af-section"><ul class="al-assets">${all.filter(a => a.ready && a.type === b.dataset.type).map(a => `<li>${thumb(a.id)}${assetText(a)}${viewButton(a.id)}</li>`).join('')}</ul></section>` });
      bindOpen(d.modal);
    }));
  }

  // ---------- แต่ละหน่วยงานมีอะไรอยู่ ----------
  function drawDepts() {
    const all = S.stock().filter(a => a.department);
    const data = ctx.departments.map(name => {
      const mine = all.filter(a => a.department === name); const types = new Map(); mine.forEach(a => types.set(a.type, (types.get(a.type) || 0) + 1));
      const reqs = S.requests.filter(r => r.dept === name); const grants = S.ledger.filter(e => e.act === 'grant');
      return { name, total: mine.length, types: [...types].sort((a, b) => b[1] - a[1]), old: mine.filter(a => a.age > 5).length, got: grants.filter(e => e.to === name && !S.after(e)).length, open: reqs.filter(r => !r.closed && S.status(r).key !== 'done').length };
    }).sort((a, b) => b.open - a.open || b.total - a.total);
    const list = sorts.depts.rows([{ label: 'หน่วยงาน', get: x => x.name }, { label: 'มีอยู่', get: x => x.total }, { label: 'ประเภทที่มี', get: x => x.types[0]?.[0] }, { label: 'อายุเกิน 5 ปี', get: x => x.old }, { label: 'ได้รับจัดสรร', get: x => x.got }, { label: 'คำขอค้าง', get: x => x.open }], data);
    const tb = ['a', 'b', 'c'].find(k => k === new URLSearchParams(location.search).get('tb')) || 'a';
    const HUES = ['#12857c', '#3f7fd1', '#d98a24', '#8a5cc2', '#d1567a', '#7a9a2e', '#8b9aa0'];
    const ranked = [...all.reduce((m, a) => m.set(a.type, (m.get(a.type) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const hue = type => HUES[Math.min(ranked.indexOf(type), HUES.length - 1)];
    const stack = (x, width = 100) => `<div class="al-stack" style="width:${width}%">${x.types.map(([t, n]) => `<i style="flex:${n};background:${hue(t)}" title="${h(t)} ${n}"></i>`).join('')}</div>`;
    const legend = (x, n = 3) => `<ul class="al-legend">${x.types.slice(0, n).map(([t, q]) => `<li><i style="background:${hue(t)}"></i>${h(t)} <b>${q}</b></li>`).join('')}${x.types.length > n ? `<li>อีก ${x.types.length - n} ประเภท</li>` : ''}</ul>`;
    const empty = data.filter(x => !x.total && !x.open && !x.got); const shown = state.deptZero ? data : data.filter(x => !empty.includes(x));
    const more = x => `<button class="al-more-btn" data-more="${h(x.name)}">ดูรายละเอียด ${icon('chevron-right', 15)}</button>`;
    const asks = x => (x.open ? `<button class="al-link" data-dept="${h(x.name)}">${x.open} คำขอ</button>` : '0');
    const zero = empty.length ? `<button type="button" class="al-zero" data-zero>${icon(state.deptZero ? 'chevron-up' : 'chevron-down', 15)} ${state.deptZero ? 'ซ่อน' : 'แสดง'}หน่วยงานที่ยังไม่มีครุภัณฑ์ (${empty.length})</button>` : '';
    if (tb === 'a') {
      body.innerHTML = `<div class="al-pad"><div class="al-cards">${shown.map(x => `<article class="al-ucard"><header><h4>${h(x.name)}</h4><p><b>${x.total}</b> รายการ</p></header>${x.total ? `${stack(x)}${legend(x)}` : '<p class="al-dnone">ยังไม่มีครุภัณฑ์</p>'}<dl><div><dt>อายุเกิน 5 ปี</dt><dd class="${x.old ? 'warn' : ''}">${x.old}</dd></div><div><dt>ได้รับจัดสรร</dt><dd>${x.got}</dd></div><div><dt>คำขอค้าง</dt><dd>${asks(x)}</dd></div></dl>${more(x)}</article>`).join('')}</div>${zero}</div>`;
    } else if (tb === 'b') {
      const max = Math.max(1, ...data.map(x => x.total));
      const list = sorts.depts.rows([{ label: 'หน่วยงาน', get: x => x.name }, { label: 'ครุภัณฑ์ที่มี', get: x => x.total }, { label: 'อายุเกิน 5 ปี', get: x => x.old }, { label: 'ได้รับจัดสรร', get: x => x.got }, { label: 'คำขอค้าง', get: x => x.open }], shown);
      body.innerHTML = `<div class="al-pad"><ul class="al-legend al-toplegend">${ranked.slice(0, 6).map(t => `<li><i style="background:${hue(t)}"></i>${h(t)}</li>`).join('')}${ranked.length > 6 ? `<li><i style="background:${HUES[6]}"></i>อื่น ๆ</li>` : ''}</ul><div class="al-scroll"><table class="al-table al-barstable"><thead><tr><th>หน่วยงาน</th><th>ครุภัณฑ์ที่มี</th><th>อายุเกิน 5 ปี</th><th>ได้รับจัดสรร</th><th>คำขอค้าง</th><th>รายละเอียด</th></tr></thead><tbody>${list.map(x => `<tr><td data-l="หน่วยงาน"><strong>${h(x.name)}</strong></td><td data-l="ครุภัณฑ์ที่มี" class="al-barcell"><div class="al-barline"><div>${x.total ? stack(x, Math.max(6, x.total / max * 100)) : ''}</div><b>${x.total}</b></div></td><td class="n" data-l="อายุเกิน 5 ปี">${x.old ? `<span class="al-pill s-request">${x.old}</span>` : '0'}</td><td class="n" data-l="ได้รับจัดสรร">${x.got}</td><td class="n" data-l="คำขอค้าง">${asks(x)}</td><td class="n al-nb">${more(x)}</td></tr>`).join('')}</tbody></table></div>${zero}</div>`;
      sorts.depts.mount({ table: body.querySelector('table'), onChange: () => { drawDepts(); renderIcons(); } });
    } else {
      const pick = shown.find(x => x.name === state.deptOpen) || shown[0];
      body.innerHTML = `<div class="al-pad"><div class="al-two"><nav class="al-dlist">${shown.map(x => `<button type="button" data-pickdept="${h(x.name)}" aria-pressed="${x === pick}"><span>${h(x.name)}</span><b>${x.total}</b></button>`).join('')}${zero}</nav><div class="al-dpane">${pick ? `<h4>${h(pick.name)}${pick.open ? ` ${asks(pick)}` : ''}</h4>${deptHtml(pick)}` : ''}</div></div></div>`;
      body.querySelectorAll('[data-pickdept]').forEach(b => b.addEventListener('click', () => { state.deptOpen = b.dataset.pickdept; drawDepts(); renderIcons(); }));
      bindOpen(body);
    }
    body.querySelector('[data-zero]')?.addEventListener('click', () => { state.deptZero = !state.deptZero; drawDepts(); renderIcons(); });
    body.querySelectorAll('[data-more]').forEach(b => b.addEventListener('click', () => openDept(data.find(d => d.name === b.dataset.more))));
    body.querySelectorAll('[data-dept]').forEach(b => b.addEventListener('click', () => { Object.assign(state, { tab: 'requests', show: 'open', dept: b.dataset.dept, q: '' }); again(); }));
  }

  function deptHtml(x) {
    const d = deptData(x.name); const max = Math.max(1, ...x.types.map(([, n]) => n));
    const stats = [['มีอยู่', d.assets.length, 'package'], ['อายุเกิน 5 ปี', x.old, 'clock-3'], ['ได้รับจัดสรร', d.got.length, 'package-check']];
    return `<div class="al-dstats">${stats.map(([label, n, ic]) => `<div>${icon(ic, 19)}<span>${label}<b>${n} <small>รายการ</small></b></span></div>`).join('')}</div>
      <section class="af-section"><h3 class="al-h3">แยกตามประเภท</h3>${x.types.length ? `<ul class="al-bars">${x.types.map(([t, n]) => `<li><span>${h(t)}</span><i><u style="width:${n / max * 100}%"></u></i><b>${n} รายการ</b></li>`).join('')}</ul>` : '<p class="al-dnone">ยังไม่มีครุภัณฑ์</p>'}</section>
      <section class="af-section"><h3 class="al-h3">ครุภัณฑ์ที่มี</h3>${assetRows(d.assets)}</section>
      <section class="af-section"><h3 class="al-h3">ได้รับจัดสรร</h3>${moveRows(d.got)}</section>`;
  }
  function openDept(x) {
    const box = dialog({ title: x.name, sub: 'ครุภัณฑ์และการจัดสรรของหน่วยงาน', ic: 'building-2', html: deptHtml(x) });
    bindOpen(box.modal);
  }

  // ---------- หน้าต่าง ----------
  function assetText(a, extra = a.department || 'ยังไม่มีหน่วยงาน') { return `<div class="al-asset"><strong>${h(a.name)}</strong><small>${h(a.code)} · ${h(extra)} · ${h(a.status || '-')}${a.age != null ? ` · อายุ ${a.age < 1 ? 'ไม่ถึง 1' : Math.floor(a.age)} ปี` : ''}</small></div>`; }
  // เปิดหน้าต่างข้อมูลครุภัณฑ์ได้จากภาพและปุ่ม ภาพโหลดเมื่อเลื่อนมาถึงเท่านั้น
  function bindOpen(root) {
    root.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => ctx.openAsset(b.dataset.open)));
    const seen = new IntersectionObserver(entries => entries.filter(e => e.isIntersecting).forEach(async ({ target }) => {
      seen.unobserve(target); const url = await ctx.getThumb(byId.get(target.dataset.th)).catch(() => null);
      if (!url || !target.isConnected) return;
      const img = Object.assign(new Image(), { alt: '', src: url }); img.addEventListener('load', () => target.replaceChildren(img));
    }), { rootMargin: '150px' });
    root.querySelectorAll('[data-th]').forEach(slot => seen.observe(slot));
  }
  function dialog({ title, sub = '', ic, html, submit, foot = '' }) {
    const modal = document.createElement('div'); modal.className = 'modal-backdrop';
    modal.innerHTML = `<section class="asset-modal af al-dialog" role="dialog" aria-modal="true" aria-label="${h(title)}"><header class="af-head"><div class="af-head-icon">${icon(ic, 22)}</div><div class="af-head-text"><h2>${h(title)}</h2><p>${h(sub)}</p></div><button type="button" class="af-close" data-close aria-label="ปิด">×</button></header><form class="af-form" novalidate><div class="af-body">${html}</div><p class="al-error" role="alert" hidden></p><div class="modal-actions af-foot">${foot}<button type="button" class="button secondary" data-close>${submit ? 'ยกเลิก' : 'ปิด'}</button>${submit ? `<button class="button primary" type="submit">${submit}</button>` : ''}</div></form></section>`;
    document.body.append(modal); prettySelects(modal); renderIcons();
    const onKey = e => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal-backdrop')].at(-1) === modal) close(); };
    const close = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
    document.addEventListener('keydown', onKey); modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    const error = text => { const p = modal.querySelector('.al-error'); p.textContent = text; p.hidden = !text; };
    modal.querySelector('form').addEventListener('input', () => error(''));
    // fn คืนข้อความเมื่อข้อมูลยังไม่ครบ
    let busy = false; // กันกดบันทึกซ้ำระหว่างรอฐานข้อมูล
    const onSubmit = fn => modal.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return; busy = true; const button = e.target.querySelector('[type=submit]'); button.disabled = true;
      try { error(await fn(new FormData(e.target)) || ''); } catch (problem) { error(problem.message); } finally { busy = false; button.disabled = false; }
    });
    return { modal, close, onSubmit };
  }
  // จัดสรรและรับคืนแก้ทะเบียนจริง จึงโหลดทะเบียนใหม่ก่อนวาดหน้า
  async function reload() { if (S.remote.client) ctx.assets = await ctx.reloadAssets(); }
  const finish = (d, text) => { d.close(); again(); toast(text); };
  const stepper = (name, value, min, max, label) => `<div class="al-qty"><button type="button" data-step="-1" aria-label="ลด${label}">−</button><input name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}" aria-label="จำนวน${label}"><button type="button" data-step="1" aria-label="เพิ่ม${label}">+</button></div>`;
  function bindSteppers(root) {
    root.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (!b) return; const input = b.parentElement.querySelector('input'); input.value = Math.min(+input.max, Math.max(+input.min, (+input.value || 0) + +b.dataset.step)); input.dispatchEvent(new Event('input', { bubbles: true })); });
  }
  const amount = input => Math.min(+input.max, Math.max(+input.min, Math.round(+input.value) || +input.min));

  // หน่วยงานเลือกจากทะเบียนว่าครุภัณฑ์ใดของตัวเองให้จัดสรรได้
  function openOffer() {
    const pool = S.stock().filter(a => a.department && offerDepts.includes(a.department)); const groupOf = a => ctx.categoryOf(a.category) || 'ไม่ระบุหมวดหมู่';
    const first = new Set(pool.filter(a => a.offer).map(a => a.id)); const ticks = new Set(first);
    const sorted = list => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'th'));
    const groups = sorted(pool.map(groupOf)).sort((a, b) => ((ctx.categories.indexOf(a) + 1) || 999) - ((ctx.categories.indexOf(b) + 1) || 999));
    let group = ''; let type = ''; let q = ''; let shown = [];
    const d = dialog({ title: 'กำหนดครุภัณฑ์สำหรับจัดสรร', sub: 'เลือกจากทะเบียนครุภัณฑ์ตามหมวดหมู่และประเภท', ic: 'list-checks', submit: 'บันทึก', html: `<section class="af-section"><div class="al-grid"><label>หมวดหมู่<select id="of-cat"><option value="">ทุกหมวดหมู่</option>${options(groups)}</select></label><label>ประเภทอุปกรณ์<select id="of-type"></select></label><label class="wide">ค้นหา<input type="search" id="of-q" placeholder="เลขครุภัณฑ์ ชื่อ หรือหน่วยงาน"></label></div></section><section class="af-section"><header class="al-pickhead"><label class="al-check"><input type="checkbox" id="of-all"> <span></span></label><span class="al-pill s-done" id="of-n"></span></header><ul class="al-assets pick tall" id="of-list"></ul><p class="al-hint" id="of-hint"></p></section>` });
    const $d = selector => d.modal.querySelector(selector);
    const count = () => { const on = shown.filter(a => ticks.has(a.id)).length; $d('#of-n').textContent = `กำหนดไว้ ${ticks.size} เครื่อง`; const box = $d('#of-all'); box.checked = shown.length > 0 && on === shown.length; box.indeterminate = on > 0 && on < shown.length; box.disabled = !shown.length; box.nextElementSibling.textContent = `เลือกทั้งหมดที่แสดง (${shown.length})`; };
    const draw = () => {
      const inGroup = pool.filter(a => (!group || groupOf(a) === group) && (!type || a.type === type)); const can = inGroup.filter(a => a.usable || a.offer); const skipped = inGroup.length - can.length;
      shown = can.filter(a => match(a, q)).sort((a, b) => Number(Boolean(b.offer)) - Number(Boolean(a.offer)) || a.code.localeCompare(b.code));
      $d('#of-list').innerHTML = shown.map(a => `<li class="${ticks.has(a.id) ? 'on' : ''}"><input type="checkbox" id="of-${h(a.id)}" value="${h(a.id)}" ${ticks.has(a.id) ? 'checked' : ''}>${thumb(a.id)}<label for="of-${h(a.id)}">${assetText(a, `${a.type} · ${a.department}`)}</label>${viewButton(a.id)}</li>`).join('') || `<li class="none">${pool.length ? 'ไม่พบครุภัณฑ์ตามที่เลือก' : 'ยังไม่มีครุภัณฑ์ในทะเบียน'}</li>`;
      $d('#of-hint').textContent = skipped ? `ไม่แสดง ${skipped} เครื่องที่ซ่อมอยู่ รอจำหน่าย หรืออยู่ระหว่างยืม` : ''; count(); bindOpen($d('#of-list')); renderIcons();
    };
    const types = () => { type = ''; $d('#of-type').innerHTML = `<option value="">ทุกประเภท</option>${options(sorted(pool.filter(a => !group || groupOf(a) === group).map(a => a.type)))}`; };
    types(); draw();
    $d('#of-cat').addEventListener('change', e => { group = e.target.value; types(); draw(); }); $d('#of-type').addEventListener('change', e => { type = e.target.value; draw(); }); $d('#of-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); draw(); });
    $d('#of-list').addEventListener('change', e => { ticks[e.target.checked ? 'add' : 'delete'](e.target.value); e.target.closest('li').classList.toggle('on', e.target.checked); count(); });
    $d('#of-all').addEventListener('change', e => { shown.forEach(a => ticks[e.target.checked ? 'add' : 'delete'](a.id)); draw(); });
    d.onSubmit(async () => {
      // ฐานข้อมูลบันทึกทีละหน่วยงานเจ้าของ จึงส่งเฉพาะหน่วยงานที่มีการเปลี่ยนแปลง
      const depts = new Set(pool.filter(a => ticks.has(a.id) !== first.has(a.id)).map(a => a.department));
      if (!depts.size) return 'ยังไม่มีการเปลี่ยนแปลง ติ๊กเพื่อเพิ่ม หรือเอาติ๊กออกเพื่อถอนรายการ';
      const sum = { added: 0, removed: 0 };
      for (const name of depts) { const r = await S.actions.offer(name, new Set(pool.filter(a => a.department === name && ticks.has(a.id)).map(a => a.id)), ctx.userName); sum.added += r.added; sum.removed += r.removed; }
      Object.assign(state, { tab: 'pool', owner: '', poolQ: '' }); finish(d, [sum.added && `เพิ่ม ${sum.added} เครื่อง`, sum.removed && `เอาออก ${sum.removed} เครื่อง`].filter(Boolean).join(' '));
    });
  }

  const match = (a, q) => !q || `${a.code} ${a.name} ${a.type} ${a.department}`.toLocaleLowerCase().includes(q);
  const readyPill = a => (a.ready ? '<span class="al-pill s-done">พร้อมจัดสรร</span>' : '');
  const more = n => (n > 100 ? `<p class="al-hint">แสดง 100 จาก ${n} เครื่อง พิมพ์ค้นหาเพื่อดูเครื่องอื่น</p>` : '');

  // งานไอทีหรืองานพัสดุเลือกครุภัณฑ์จากทะเบียนของทุกหน่วยงาน แล้วจัดสรรให้หน่วยงานหรือผู้ใช้งานคนใดคนหนึ่ง
  function openGrant(first) {
    if (!canGrant) return;
    const pool = S.stock().filter(a => a.ready); const owners = ctx.departments;
    if (!pool.length) { toast('ยังไม่มีครุภัณฑ์ที่กำหนดไว้ กด “กำหนดครุภัณฑ์” ก่อน', true); return; }
    const preset = [].concat(first || []); let owner = preset.length ? '' : owners.includes(state.owner) ? state.owner : ''; let type = ''; let kind = 'dept'; let q = ''; const chosen = new Set(preset);
    const choice = (value, ic, title, text) => `<label class="al-choice ok"><input type="radio" name="kind" value="${value}" ${kind === value ? 'checked' : ''}><i>${icon(ic, 19)}</i><span><strong>${title}</strong><small>${text}</small></span></label>`;
    const d = dialog({ title: 'จัดสรรครุภัณฑ์', sub: 'โดยงานเทคโนโลยีสารสนเทศและงานพัสดุ', ic: 'arrow-right-left', submit: 'ยืนยันจัดสรร', html: `<section class="af-section"><header class="al-pickhead"><h3 class="al-h3">ครุภัณฑ์ที่จะจัดสรร</h3><span class="al-pill s-done" id="gr-n"></span></header><div class="al-grid"><label>หน่วยงานเจ้าของ<select id="gr-owner"><option value="">ทุกหน่วยงาน</option>${options(owners, owner)}</select></label><label>ประเภทอุปกรณ์<select id="gr-type"><option value="">ทุกประเภท</option>${options([...new Set(pool.map(a => a.type))].sort((a, b) => a.localeCompare(b, 'th')))}</select></label><label class="wide">ค้นหา<input type="search" id="gr-q" placeholder="เลขครุภัณฑ์ ชื่อ ประเภท หรือหน่วยงาน"></label></div><ul class="al-assets pick" id="gr-list"></ul><div id="gr-more"></div><p class="al-hint">แสดงเฉพาะเครื่องที่กำหนดครุภัณฑ์สำหรับจัดสรรไว้แล้ว</p></section>
      <section class="af-section"><h3 class="al-h3">จัดสรรให้</h3><div class="al-choices">${choice('dept', 'building-2', 'หน่วยงาน', 'ใช้ร่วมกันในหน่วยงาน')}${choice('person', 'user-round', 'ผู้ใช้งาน', 'ระบุชื่อผู้รับผิดชอบเครื่อง')}</div>
      <div class="al-grid al-to"><label>หน่วยงานที่รับ<select name="to"></select></label><label id="gr-who">ผู้ใช้งาน<select name="person"></select></label><label id="gr-new" class="wide">ชื่อผู้ใช้งาน<input name="newPerson" maxlength="120" placeholder="ชื่อและนามสกุล"></label>${placeFields()}<label>สถานที่ตั้ง<input name="location" list="gr-loc" maxlength="160" placeholder="เลือกหรือพิมพ์สถานที่"><datalist id="gr-loc">${ctx.locations.map(x => `<option value="${h(x)}"></option>`).join('')}</datalist></label><label>วันที่จัดสรร<input type="date" name="date" value="${S.today()}" max="${S.today()}"></label><label class="wide">หมายเหตุ<input name="note" maxlength="500" placeholder="ไม่บังคับ"></label></div></section>` });
    const $d = selector => d.modal.querySelector(selector); const to = $d('[name=to]'); const person = $d('[name=person]');
    const list = () => {
      const rows = pool.filter(a => (!owner || a.department === owner) && (!type || a.type === type) && match(a, q)).sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)) || Number(b.ready) - Number(a.ready) || a.code.localeCompare(b.code));
      $d('#gr-more').innerHTML = more(rows.length); $d('#gr-list').innerHTML = rows.slice(0, 100).map(a => `<li class="${chosen.has(a.id) ? 'on' : ''}"><input type="checkbox" id="gr-${h(a.id)}" value="${h(a.id)}" ${chosen.has(a.id) ? 'checked' : ''}>${thumb(a.id)}<label for="gr-${h(a.id)}">${assetText(a, `${a.type} · ${a.department || 'ยังไม่มีหน่วยงาน'}`)}</label>${readyPill(a)}${viewButton(a.id)}</li>`).join('') || `<li class="none">${owner && !pool.some(a => a.department === owner) ? `${h(owner)}ยังไม่มีครุภัณฑ์ที่กำหนดให้จัดสรร` : 'ไม่พบครุภัณฑ์ที่ตรงกับตัวกรอง'}</li>`; bindOpen($d('#gr-list')); renderIcons();
    };
    // จำนวนเครื่องที่เลือกได้ของแต่ละหน่วยงาน ตามประเภทที่กรองอยู่
    const tally = () => { const found = pool.filter(a => !type || a.type === type); [...$d('#gr-owner').options].forEach(o => { o.dataset.count = o.value ? found.filter(a => a.department === o.value).length : found.length; }); };
    const count = () => { $d('#gr-n').textContent = `เลือกแล้ว ${chosen.size} เครื่อง`; };
    const people = () => { const names = ctx.peopleOf(to.value); person.innerHTML = `<option value="">เลือกผู้ใช้งาน</option>${options(names)}<option value="+">พิมพ์ชื่ออื่น</option>`; if (!names.length) person.value = '+'; person.dispatchEvent(new Event('change')); };
    const targets = () => { const keep = to.value; to.innerHTML = `<option value="">เลือกหน่วยงาน</option>${options(ctx.departments, keep)}`; to.dispatchEvent(new Event('change')); };
    const fields = () => { $d('#gr-who').hidden = kind !== 'person'; $d('#gr-new').hidden = kind !== 'person' || person.value !== '+'; };
    to.addEventListener('change', people); person.addEventListener('change', fields); targets(); tally(); list(); count();
    $d('#gr-owner').addEventListener('change', e => { owner = e.target.value; list(); }); $d('#gr-type').addEventListener('change', e => { type = e.target.value; tally(); list(); }); $d('#gr-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); list(); });
    d.modal.querySelectorAll('[name=kind]').forEach(x => x.addEventListener('change', () => { kind = x.value; fields(); }));
    $d('#gr-list').addEventListener('change', e => { chosen[e.target.checked ? 'add' : 'delete'](e.target.value); e.target.closest('li').classList.toggle('on', e.target.checked); count(); });
    d.onSubmit(async f => {
      const v = key => String(f.get(key) || '').trim(); const who = kind !== 'person' ? '' : v('person') === '+' ? v('newPerson') : v('person');
      if (!chosen.size) return 'เลือกครุภัณฑ์อย่างน้อย 1 เครื่อง'; if (!v('to')) return 'เลือกหน่วยงานที่รับ'; if (kind === 'person' && !who) return 'ระบุผู้ใช้งานที่รับเครื่อง'; if (noPlace(v)) return noPlace(v); if (!v('location')) return 'กรอกสถานที่ตั้ง'; if (!v('date') || v('date') > S.today()) return 'เลือกวันที่จัดสรรไม่เกินวันนี้';
      const same = kind === 'dept' ? pool.filter(a => chosen.has(a.id) && a.department === v('to')) : []; if (same.length) return `${same.map(a => a.code).join(', ')} อยู่ที่${v('to')}อยู่แล้ว เอาออก หรือเลือกให้ผู้ใช้งานแทน`; // ให้คนในหน่วยงานเดิมได้
      const no = await S.actions.grant(chosen, ctx.userName, { building: v('building'), floor: v('floor'), to: v('to'), person: who, location: v('location'), date: v('date'), note: v('note') });
      await reload();
      state.picked.clear(); Object.assign(state, { tab: 'log', logQ: '', logDept: '', logYear: '', logState: '' }); finish(d, `จัดสรร ${chosen.size} เครื่องให้${who || v('to')}แล้ว เลขที่ ${no}`);
    });
  }

  function openRequest() {
    const depts = staff ? ctx.departments : own; const pool = S.stock(); const types = [...new Set([...ctx.types, ...pool.map(a => a.type)])].filter(t => t !== S.NO_TYPE);
    if (!depts.length) { toast('บัญชีนี้ยังไม่ได้กำหนดหน่วยงาน ติดต่อผู้ดูแลระบบ', true); return; }
    const line = () => `<div class="al-line"><label class="t">ประเภทอุปกรณ์<select name="type"><option value="">เลือกประเภท</option>${options(types)}</select></label><div class="q"><span>จำนวน</span>${stepper('qty', 1, 1, 99, 'อุปกรณ์')}</div><label class="s">คุณสมบัติที่ต้องการ<input name="spec" maxlength="200" placeholder="ไม่บังคับ"></label><button type="button" class="al-del" aria-label="ลบรายการนี้">${icon('trash-2', 16)}</button><p class="al-have"></p></div>`;
    const d = dialog({ title: 'ขอจัดสรรครุภัณฑ์', sub: 'ขอได้หลายรายการในใบเดียว', ic: 'package-plus', submit: 'ส่งคำขอ', html: `<section class="af-section"><div class="al-grid"><label>หน่วยงานที่ขอ<select name="dept">${options(depts, staff ? '' : own[0])}</select></label><label>ต้องการใช้ภายใน<input type="date" name="needBy" min="${S.today()}" value="${S.addDays(7)}"></label></div></section>
      <section class="af-section"><h3 class="al-h3">อุปกรณ์ที่ขอ</h3><div id="al-lines">${line()}</div><button type="button" class="button secondary" id="al-add">${icon('plus', 15)} เพิ่มรายการ</button></section>
      <section class="af-section"><label class="al-block">เหตุผลที่ขอ<textarea name="reason" rows="2" maxlength="500" placeholder="เช่น เครื่องเดิมชำรุด หรือมีเจ้าหน้าที่ใหม่"></textarea></label><label class="al-check"><input type="checkbox" name="urgent"> ด่วน กระทบงานประจำวัน</label></section>` });
    const lines = d.modal.querySelector('#al-lines'); bindSteppers(d.modal);
    const have = () => { const dept = d.modal.querySelector('[name=dept]').value; lines.querySelectorAll('.al-line').forEach(el => { const type = el.querySelector('[name=type]').value; el.querySelector('.al-have').textContent = type ? `หน่วยงานนี้มีอยู่แล้ว ${pool.filter(a => a.type === type && a.department === dept).length} เครื่อง · พร้อมจัดสรรตอนนี้ ${pool.filter(a => a.type === type && a.ready && a.department !== dept).length} เครื่อง` : ''; }); lines.classList.toggle('one', lines.children.length === 1); };
    d.modal.querySelector('#al-add').addEventListener('click', () => { lines.insertAdjacentHTML('beforeend', line()); have(); renderIcons(); });
    lines.addEventListener('click', e => { if (e.target.closest('.al-del') && lines.children.length > 1) { e.target.closest('.al-line').remove(); have(); } });
    d.modal.addEventListener('change', have); have();
    d.onSubmit(async f => {
      const rows = [...lines.children].map(el => ({ type: el.querySelector('[name=type]').value, qty: amount(el.querySelector('[name=qty]')), spec: el.querySelector('[name=spec]').value.trim() }));
      if (rows.some(r => !r.type)) return 'เลือกประเภทอุปกรณ์ให้ครบทุกรายการ';
      if (new Set(rows.map(r => r.type)).size < rows.length) return 'มีประเภทซ้ำกัน ให้รวมเป็นรายการเดียว';
      if (!f.get('needBy') || f.get('needBy') < S.today()) return 'เลือกวันที่ต้องการใช้ตั้งแต่วันนี้เป็นต้นไป';
      if (!f.get('reason').trim()) return 'กรอกเหตุผลที่ขอ';
      const no = await S.actions.create({ dept: f.get('dept'), who: ctx.userName, needBy: f.get('needBy'), urgent: f.has('urgent'), reason: f.get('reason').trim(), lines: rows });
      Object.assign(state, { tab: 'requests', show: 'open', q: '', dept: '' }); finish(d, `ส่งคำขอ ${no} แล้ว`);
    });
  }

  const summary = r => `<section class="af-section al-sum"><div><small>หน่วยงาน</small><strong>${h(r.dept)}</strong></div><div><small>ผู้ขอ</small><strong>${h(r.who)}</strong></div><div><small>ต้องการใช้ภายใน</small><strong>${S.thDate(r.needBy)}</strong></div><p>${icon('message-square-text', 15)} ${h(r.reason)}</p></section>`;

  function openDecide(r) {
    const pool = S.stock();
    const d = dialog({ title: `พิจารณาคำขอ ${r.no}`, sub: r.urgent ? 'คำขอด่วน' : 'ปรับจำนวนที่อนุมัติได้ทีละรายการ', ic: 'clipboard-check', submit: 'บันทึกผล', html: `${summary(r)}<section class="af-section"><h3 class="al-h3">จำนวนที่อนุมัติ</h3>${r.lines.map((l, i) => { const mine = pool.filter(a => a.type === l.type && a.department === r.dept); const ready = pool.filter(a => a.type === l.type && a.ready && a.department !== r.dept).length; return `<div class="al-decide"><div><strong>${h(l.type)}</strong>${l.spec ? `<small>${h(l.spec)}</small>` : ''}<ul><li>ขอ <b>${l.qty}</b></li><li>มีอยู่แล้ว <b>${mine.length}</b></li><li>อายุเกิน 5 ปี <b>${mine.filter(a => a.age > 5).length}</b></li><li class="${ready < l.qty ? 'low' : 'ok'}">พร้อมจัดสรร <b>${ready}</b></li></ul></div>${stepper(`a${i}`, l.qty, 0, l.qty, l.type)}</div>`; }).join('')}</section>
      <section class="af-section"><label class="al-block">หมายเหตุถึงผู้ขอ<textarea name="note" rows="2" maxlength="500" placeholder="ต้องกรอกเมื่ออนุมัติไม่ครบหรือไม่อนุมัติ"></textarea></label><p class="al-result"></p></section>` });
    bindSteppers(d.modal); const get = () => r.lines.map((l, i) => amount(d.modal.querySelector(`[name=a${i}]`)));
    const show = () => { const n = get().reduce((a, b) => a + b, 0); const box = d.modal.querySelector('.al-result'); box.className = `al-result ${n ? '' : 'no'}`; box.textContent = n ? `อนุมัติ ${n} จาก ${S.asked(r)} เครื่อง` : 'ไม่อนุมัติคำขอนี้'; };
    d.modal.addEventListener('input', show); show();
    d.onSubmit(async f => { const n = get(); const note = f.get('note').trim(); if (n.some((x, i) => x < r.lines[i].qty) && !note) return 'กรอกหมายเหตุ เพื่อให้ผู้ขอทราบเหตุผลที่ได้ไม่ครบ'; await S.actions.decide(r, ctx.userName, n, note); const some = n.some(x => x > 0); if (some) state.show = 'open'; finish(d, !some ? `บันทึกว่าไม่อนุมัติ ${r.no}` : `อนุมัติ ${r.no} แล้ว ขั้นต่อไปคือจัดสรร`); });
  }

  // จัดสรรตามคำขอ: เลือกเครื่องจากทะเบียนแล้วส่งมอบในขั้นเดียว
  function openFulfil(r) {
    const chosen = r.lines.map(() => []); const need = l => l.approved - l.picks.length; const pool = S.stock().filter(a => a.ready && a.department !== r.dept); let q = '';
    const d = dialog({ title: `จัดสรรตามคำขอ ${r.no}`, sub: r.dept, ic: 'arrow-right-left', submit: 'ยืนยันจัดสรร', html: `<div class="al-pickbar"><input type="search" id="pk-q" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ หรือหน่วยงานในทะเบียน" aria-label="ค้นหาครุภัณฑ์"></div><div id="pk-lines"></div>
      <section class="af-section"><h3 class="al-h3">ผู้รับและสถานที่</h3><div class="al-grid"><label>ผู้รับมอบ<input name="receiver" maxlength="120" placeholder="ชื่อผู้รับผิดชอบเครื่อง"></label><label>วันที่จัดสรร<input type="date" name="date" value="${S.today()}" max="${S.today()}"></label>${placeFields()}<label class="wide">สถานที่ตั้ง<input name="location" list="al-loc" maxlength="160" placeholder="เลือกหรือพิมพ์สถานที่"><datalist id="al-loc">${ctx.locations.map(x => `<option value="${h(x)}"></option>`).join('')}</datalist></label></div></section>` });
    const box = d.modal.querySelector('#pk-lines');
    const draw = () => {
      box.innerHTML = r.lines.map((l, i) => {
        if (need(l) < 1) return '';
        // เครื่องที่ทะเบียนยังไม่ระบุประเภท แสดงต่อท้ายให้เจ้าหน้าที่ตัดสินใจเอง
        const other = new Set(chosen.flatMap((ids, k) => (k === i ? [] : ids))); const full = chosen[i].length >= need(l);
        const rows = pool.filter(a => [l.type, S.NO_TYPE].includes(a.type) && !other.has(a.id) && match(a, q)).sort((a, b) => Number(chosen[i].includes(b.id)) - Number(chosen[i].includes(a.id)) || Number(b.type === l.type) - Number(a.type === l.type) || Number(b.ready) - Number(a.ready) || (a.age ?? 99) - (b.age ?? 99));
        return `<section class="af-section"><header class="al-pickhead"><div><h3 class="al-h3">${h(l.type)}</h3>${l.spec ? `<small>${h(l.spec)}</small>` : ''}</div><span class="al-pill ${full ? 's-done' : 's-approved'}">เลือกแล้ว ${chosen[i].length}/${need(l)}</span></header><ul class="al-assets pick">${rows.slice(0, 100).map(a => { const on = chosen[i].includes(a.id); return `<li class="${on ? 'on' : ''}"><input type="checkbox" id="pk-${i}-${h(a.id)}" data-line="${i}" value="${h(a.id)}" ${on ? 'checked' : full ? 'disabled' : ''}>${thumb(a.id)}<label for="pk-${i}-${h(a.id)}">${assetText(a)}</label>${a.type === l.type ? readyPill(a) : `<span class="al-pill s-cancelled">${S.NO_TYPE}</span>`}${viewButton(a.id)}</li>`; }).join('') || `<li class="none">${q ? 'ไม่พบครุภัณฑ์ที่ค้นหา' : 'ยังไม่มีครุภัณฑ์ประเภทนี้ที่กำหนดไว้จากหน่วยงานอื่น'}</li>`}</ul>${more(rows.length)}</section>`;
      }).join('');
      bindOpen(box); renderIcons();
    };
    draw(); d.modal.querySelector('#pk-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); draw(); });
    box.addEventListener('change', e => { const i = +e.target.dataset.line; const id = e.target.value; chosen[i] = e.target.checked ? [...chosen[i], id] : chosen[i].filter(x => x !== id); const top = [...box.querySelectorAll('.al-assets')].map(x => x.scrollTop); draw(); box.querySelectorAll('.al-assets').forEach((x, k) => { x.scrollTop = top[k]; }); [...box.querySelectorAll('[data-line]')].find(x => x.value === id)?.focus({ preventScroll: true }); });
    d.onSubmit(async f => {
      const v = key => String(f.get(key) || '').trim(); const n = chosen.flat().length;
      if (!n) return 'เลือกครุภัณฑ์อย่างน้อย 1 เครื่อง'; if (!v('receiver')) return 'กรอกชื่อผู้รับมอบ'; if (noPlace(v)) return noPlace(v); if (!v('location')) return 'กรอกสถานที่ตั้ง'; if (!v('date') || v('date') > S.today()) return 'เลือกวันที่จัดสรรไม่เกินวันนี้';
      await S.actions.fulfil(r, ctx.userName, chosen, { receiver: v('receiver'), building: v('building'), floor: v('floor'), location: v('location'), date: v('date') });
      await reload(); const short = S.waiting(S.requests.find(x => x.no === r.no) || r); finish(d, `จัดสรร ${n} เครื่องแล้ว${short ? ` ยังขาดอีก ${short} เครื่อง` : ''}`);
    });
  }

  // เจ้าหน้าที่เลือกได้ว่าไม่อนุมัติ หรือยกเลิกตามที่ผู้ขอแจ้ง ส่วนหน่วยงานยกเลิกคำขอของตัวเองได้
  function openStop(r) {
    const given = S.picked(r); const rest = S.approved(r) - given; let kind = staff ? 'rejected' : 'cancelled';
    const part = given ? 'ส่วนที่ค้าง' : '';
    const choice = (value, ic, title, text) => `<label class="al-choice"><input type="radio" name="kind" value="${value}" ${kind === value ? 'checked' : ''}><i>${icon(ic, 19)}</i><span><strong>${title}</strong><small>${text}</small></span></label>`;
    const d = dialog({ title: staff ? `ไม่อนุมัติหรือยกเลิก ${r.no}` : `ยกเลิกคำขอ ${r.no}`, sub: r.dept, ic: 'ban', submit: 'ยืนยัน', html: `${summary(r)}
      ${staff ? `<section class="af-section"><div class="al-choices">${choice('rejected', 'circle-x', `ไม่อนุมัติ${part || 'การจัดสรร'}`, 'เจ้าหน้าที่พิจารณาแล้วไม่จัดสรรให้')}${choice('cancelled', 'undo-2', part ? `ยกเลิก${part}` : 'ยกเลิกคำขอ', 'ผู้ขอแจ้งว่าไม่ต้องการแล้ว หรือส่งผิด')}</div></section>` : ''}
      <section class="af-section"><label class="al-block">เหตุผล<textarea name="reason" rows="2" maxlength="500" placeholder="ผู้ขอและเจ้าหน้าที่จะเห็นข้อความนี้"></textarea></label>
      ${given ? `<p class="al-note">${icon('info', 16)}<span>จัดสรรไปแล้ว ${given} เครื่อง ส่วนนั้นยังอยู่กับหน่วยงาน จะปิดเฉพาะอีก ${rest} เครื่องที่ค้าง</span></p>` : ''}</section>` });
    const button = d.modal.querySelector('[type=submit]'); button.classList.add('al-danger');
    const show = () => { button.textContent = kind === 'rejected' ? `ยืนยันไม่อนุมัติ${part}` : `ยืนยันยกเลิก${part || 'คำขอ'}`; }; show();
    d.modal.querySelector('[data-close].button').textContent = 'กลับ';
    d.modal.querySelectorAll('[name=kind]').forEach(x => x.addEventListener('change', () => { kind = x.value; show(); }));
    d.onSubmit(async f => { const reason = f.get('reason').trim(); if (!reason) return 'กรอกเหตุผลก่อนยืนยัน'; await S.actions.stop(r, ctx.userName, kind, reason); finish(d, `${kind === 'rejected' ? 'บันทึกว่าไม่อนุมัติ' : 'ยกเลิก'}${part} ${r.no} แล้ว`); });
  }

  function openDetail(r) {
    const canCancel = !r.closed && S.status(r).step < 3;
    const d = dialog({ title: `คำขอ ${r.no}`, sub: S.status(r).label, ic: 'clipboard-list', foot: canCancel ? `<button type="button" class="button secondary al-cancel" id="al-cancel">${staff ? 'ไม่อนุมัติ / ยกเลิก' : 'ยกเลิกคำขอ'}</button>` : '', html: `${summary(r)}
      <section class="af-section"><h3 class="al-h3">อุปกรณ์</h3>${r.lines.map(l => `<div class="al-dline"><header><strong>${h(l.type)}</strong><span>${lineText(r, l)}</span></header>${l.spec ? `<small>${h(l.spec)}</small>` : ''}${l.picks.length ? `<ul class="al-assets">${l.picks.map(p => `<li>${thumb(p.id)}<div class="al-asset"><strong>${h(p.name)}</strong><small>${h(p.code)} · เดิม ${h(p.from || 'ยังไม่มีหน่วยงาน')}</small></div><span class="al-pill s-done">จัดสรรแล้ว</span></li>`).join('')}</ul>` : ''}</div>`).join('')}${r.note ? `<p class="al-note">${icon('info', 16)}<span>${h(r.note)}</span></p>` : ''}</section>
      <section class="af-section"><h3 class="al-h3">ประวัติ</h3><ol class="al-events">${r.events.map(e => `<li class="e-${e.kind}"><i>${icon(EVENT_ICONS[e.kind], 15)}</i><div><strong>${h(e.text)}</strong><small>${h(e.who)} · ${S.thDate(e.at)} เวลา ${S.thTime(e.at)} น.</small></div></li>`).join('')}</ol></section>` });
    bindOpen(d.modal);
    d.modal.querySelector('#al-cancel')?.addEventListener('click', () => { d.close(); openStop(r); });
  }
}
