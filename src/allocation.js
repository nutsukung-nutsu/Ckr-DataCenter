// หน้าจัดสรรอุปกรณ์ (รุ่นตัวอย่าง): หน่วยงานขอ เจ้าหน้าที่พิจารณา เลือกเครื่อง แล้วส่งมอบ
import { prettySelects } from './pretty-select.js';
import './allocation.css';
import * as S from './allocation-store.js';

const state = { tab: 'requests', show: 'open', q: '', dept: '', role: 'staff', as: '', owner: '', poolQ: '', logQ: '', logDept: '', logYear: '', logMore: 50 };
const STEPS = ['ส่งคำขอ', 'พิจารณา', 'จัดสรรเครื่อง', 'ส่งมอบ'];
const LEDGER = { grant: ['จัดสรร', 'arrow-right-left'], offer: ['กำหนดให้จัดสรรได้', 'list-checks'], withdraw: ['ถอนออกจากรายการจัดสรร', 'undo-2'] };
const EVENT_ICONS = { request: 'send', approve: 'circle-check', reject: 'x', pick: 'monitor-check', hand: 'handshake', cancel: 'x' };
const SHOW = [['open', 'กำลังดำเนินการ', k => ['request', 'approved', 'ready'].includes(k)], ['request', 'รอพิจารณา', k => k === 'request'], ['approved', 'รอจัดสรร', k => k === 'approved'], ['ready', 'รอส่งมอบ', k => k === 'ready'], ['closed', 'ปิดแล้ว', k => ['done', 'rejected', 'cancelled'].includes(k)]];

export function renderAllocation(ctx) {
  const { content, icon, renderIcons, escapeHtml: h, toast } = ctx;
  S.open(ctx.assets, ctx.departments, ctx.types);
  const staff = ctx.isStaff && state.role === 'staff';
  // เจ้าหน้าที่ลองดูในฐานะหน่วยงานใดก็ได้ ส่วนบัญชีหน่วยงานเห็นเฉพาะของตัวเอง
  const own = ctx.isStaff ? [state.as || S.requests.find(r => S.status(r).key === 'request')?.dept || ctx.departments[0]].filter(Boolean) : ctx.ownDepartments;
  const offerDepts = !ctx.canOffer ? [] : staff ? ctx.departments : own; const canOffer = offerDepts.length > 0;
  const canGrant = staff; // จัดสรรได้เฉพาะงานไอที งานพัสดุ และผู้ดูแลระบบ หน่วยงานอื่นกำหนดครุภัณฑ์และส่งคำขอได้
  const visible = () => S.requests.filter(r => staff || own.includes(r.dept));
  const again = () => renderAllocation(ctx);
  const tabs = [['requests', 'คำขอจัดสรร', 'clipboard-list'], ['pool', 'ครุภัณฑ์สำหรับจัดสรร', 'package-check'], ['log', 'ประวัติการจัดสรร', 'history'], ...(staff ? [['stock', 'เทียบกับคำขอ', 'scale'], ['depts', 'แยกตามหน่วยงาน', 'building-2']] : [])];
  if (!tabs.some(([key]) => key === state.tab)) state.tab = 'requests';
  const pill = r => { const s = S.status(r); return `<span class="al-pill s-${s.key}">${s.label}</span>`; };
  const urgent = r => (r.urgent ? `<span class="al-urgent">${icon('zap', 13)} ด่วน</span>` : '');
  const options = (list, value) => list.map(o => `<option ${o === value ? 'selected' : ''}>${h(o)}</option>`).join('');
  const byId = new Map(ctx.assets.map(a => [String(a.id), a]));
  const nameOf = id => byId.get(String(id))?.name || '';
  const thumb = id => { const a = byId.get(String(id)); return a ? `<button type="button" class="al-th" data-open="${h(id)}" data-th="${h(id)}" title="ดูภาพและข้อมูลครุภัณฑ์" aria-label="ดูภาพและข้อมูล ${h(a.name || a.asset_code)}">${icon(ctx.iconOf(a), 20)}</button>` : ''; };
  const viewButton = id => `<button type="button" class="al-view" data-open="${h(id)}" aria-label="ดูข้อมูล ${h(nameOf(id))}">${icon('eye', 15)}<span>ดูข้อมูล</span></button>`;

  content.innerHTML = `<div class="page-heading"><div><h1>ระบบจัดสรรอุปกรณ์</h1><p>หน่วยงานกำหนดครุภัณฑ์และส่งคำขอ งานเทคโนโลยีสารสนเทศและงานพัสดุเป็นผู้จัดสรร</p></div><div class="heading-actions">${canOffer ? `<button class="button secondary" id="al-offer">${icon('list-checks', 17)} กำหนดครุภัณฑ์</button>` : ''}<button class="button ${canGrant ? 'secondary' : 'primary'}" id="al-new">${icon('plus', 17)} ขออุปกรณ์</button>${canGrant ? `<button class="button primary" id="al-grant">${icon('arrow-right-left', 17)} จัดสรรครุภัณฑ์</button>` : ''}</div></div>
    <div class="al-preview">${icon('flask-conical', 17)}<span><b>หน้าตัวอย่าง</b> คำขอและครุภัณฑ์ที่กำหนดไว้เป็นข้อมูลสมมติ เก็บในเบราว์เซอร์นี้เท่านั้น ไม่แก้ทะเบียนครุภัณฑ์</span>
      ${ctx.isStaff ? `<div class="al-seg" role="group" aria-label="มุมมอง"><button data-role="staff" aria-pressed="${staff}">มุมมองงานไอที / พัสดุ</button><button data-role="dept" aria-pressed="${!staff}">มุมมองหน่วยงานอื่น</button></div>` : ''}<button class="al-reset" id="al-reset">เริ่มข้อมูลใหม่</button></div>
    ${ctx.isStaff && !staff ? `<label class="al-as">ดูในฐานะ<select id="al-as">${options(ctx.departments, own[0])}</select></label>` : ''}
    <div class="al-kpis" id="al-kpis"></div>
    <section class="panel al-panel">${tabs.length > 1 ? `<div class="al-tabs" role="tablist">${tabs.map(([key, label, ic]) => `<button role="tab" aria-selected="${state.tab === key}" data-tab="${key}">${icon(ic, 17)}<span>${label}</span></button>`).join('')}</div>` : ''}<div id="al-body"></div></section>`;
  prettySelects(content);
  const $ = selector => content.querySelector(selector);
  $('#al-new').addEventListener('click', openRequest); $('#al-offer')?.addEventListener('click', () => openOffer()); $('#al-grant')?.addEventListener('click', () => openGrant());
  $('#al-reset').addEventListener('click', () => { S.reset(ctx.departments, ctx.types); again(); toast('สร้างข้อมูลตัวอย่างใหม่แล้ว'); });
  $('#al-as')?.addEventListener('change', e => { state.as = e.target.value; again(); });
  content.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => { state.role = b.dataset.role; again(); }));
  content.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; again(); }));

  const bar = $('.al-tabs'); const on = bar?.querySelector('[aria-selected=true]'); if (on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 12; // แท็บที่เปิดอยู่ไม่หลุดขอบจอมือถือ
  const list = visible(); const count = key => list.filter(r => S.status(r).key === key).length;
  const kpis = [['request', 'รอพิจารณา', 'inbox', count('request'), 'คำขอ'], ['approved', 'รอจัดสรร', 'search-check', count('approved'), 'คำขอ'], ['ready', 'รอส่งมอบ', 'handshake', count('ready'), 'คำขอ'],
    staff ? ['pool', 'พร้อมจัดสรร', 'package-check', S.stock().filter(a => a.ready).length, 'เครื่อง'] : ['closed', 'ปิดแล้ว', 'circle-check', list.filter(r => S.status(r).step === 4 || r.closed).length, 'คำขอ']];
  $('#al-kpis').innerHTML = kpis.map(([key, label, ic, n, unit], i) => `<button class="al-kpi k${i + 1}" data-kpi="${key}"><i>${icon(ic, 22)}</i><span>${label}<b>${n}<small>${unit}</small></b></span></button>`).join('');
  content.querySelectorAll('[data-kpi]').forEach(b => b.addEventListener('click', () => { if (b.dataset.kpi === 'pool') state.tab = 'pool'; else { state.tab = 'requests'; state.show = b.dataset.kpi; } again(); }));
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
    box.innerHTML = rows.map(card).join('') || `<div class="al-empty">${icon('inbox', 34)}<strong>ไม่มีคำขอในกลุ่มนี้</strong><span>ลองเลือกกลุ่มอื่น หรือกด “ขอจัดสรรอุปกรณ์”</span></div>`;
    box.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => ({ detail: openDetail, decide: openDecide, pick: openPick, hand: openHand, stop: openStop })[b.dataset.act](S.requests.find(r => r.no === b.dataset.no))));
    renderIcons();
  }
  function lineText(r, l) {
    if (!r.approvedOn || r.closed) return `ขอ ${l.qty} เครื่อง`;
    return l.approved < l.qty ? `อนุมัติ ${l.approved} จาก ${l.qty} เครื่อง` : `อนุมัติ ${l.approved} เครื่อง`;
  }
  function card(r) {
    const s = S.status(r); const dates = [r.createdOn, r.approvedOn, '', r.handover?.date];
    const act = (name, ic, label, kind = 'secondary') => `<button class="button ${kind}" data-act="${name}" data-no="${r.no}">${ic ? icon(ic, 16) : ''} ${label}</button>`;
    const stop = s.step < 4 && !r.closed ? act('stop', 'ban', staff ? 'ไม่อนุมัติ / ยกเลิก' : 'ยกเลิกคำขอ', 'secondary al-stop') : '';
    const buttons = !staff ? '' : s.key === 'request' ? act('decide', 'clipboard-check', 'พิจารณาคำขอ', 'primary')
      : s.key === 'approved' ? act('pick', 'search-check', 'เลือกเครื่อง', 'primary')
      : s.key === 'ready' ? act('pick', 'pencil', 'แก้เครื่องที่เลือก') + act('hand', 'handshake', 'บันทึกส่งมอบ', 'primary') : '';
    const left = Math.round((new Date(r.needBy) - new Date(S.today())) / 864e5); const open = s.step < 4 && !r.closed;
    return `<article class="al-card"><header><b>${r.no}</b>${urgent(r)}${pill(r)}</header>
      <div class="al-who"><h4>${h(r.dept)}</h4><p>${h(r.who)}</p><ul>${r.lines.map(l => `<li><span>${h(l.type)}</span><em>${lineText(r, l)}</em></li>`).join('')}</ul></div>
      <ol class="al-steps">${STEPS.map((label, i) => { const cls = r.closed && i === s.step ? 'stop' : i < s.step ? 'done' : i === s.step ? 'now' : ''; return `<li class="${cls}"><i>${cls === 'done' ? '✓' : cls === 'stop' ? '×' : i + 1}</i><strong>${label}</strong><small>${i === 2 && r.approvedOn ? `${S.picked(r)}/${S.approved(r)} เครื่อง` : dates[i] ? S.thDate(dates[i]) : ''}</small></li>`; }).join('')}</ol>
      <aside><small>ต้องการใช้ภายใน</small><strong>${S.thDate(r.needBy)}</strong>${open ? `<span class="${left < 0 ? 'late' : left <= 3 ? 'soon' : ''}">${left < 0 ? `เลยมา ${-left} วัน` : left === 0 ? 'วันนี้' : `อีก ${left} วัน`}</span>` : ''}</aside>
      ${r.note && (r.closed || S.approved(r) < S.asked(r)) ? `<p class="al-why ${r.closed ? 'no' : ''}">${icon('info', 16)}<span><b>${r.closed === 'cancelled' ? 'เหตุผลที่ยกเลิก' : r.closed ? 'เหตุผลที่ไม่อนุมัติ' : 'หมายเหตุ'}:</b> ${h(r.note)}</span></p>` : ''}
      <footer><p>${icon('message-square-text', 15)} ${h(r.reason)}</p>${stop}${act('detail', '', 'ดูรายละเอียด')}${buttons}</footer></article>`;
  }

  // ---------- ครุภัณฑ์ที่แต่ละหน่วยงานกำหนดให้จัดสรรได้ ----------
  function drawPool() {
    const all = S.stock().filter(a => a.offer); const owners = [...new Set(all.map(a => a.department))].sort((a, b) => a.localeCompare(b, 'th'));
    if (!owners.includes(state.owner)) state.owner = '';
    body.innerHTML = `<div class="al-bar"><div class="al-chips"><button data-owner="" aria-pressed="${!state.owner}">ทุกหน่วยงาน <b>${all.length}</b></button>${owners.map(o => `<button data-owner="${h(o)}" aria-pressed="${state.owner === o}">${h(o)} <b>${all.filter(a => a.department === o).length}</b></button>`).join('')}</div>
      <div class="al-find"><input id="al-pq" type="search" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ ประเภท" aria-label="ค้นหาครุภัณฑ์" value="${h(state.poolQ)}"></div></div><div class="al-pad" id="al-pool"></div>`;
    body.querySelectorAll('[data-owner]').forEach(b => b.addEventListener('click', () => { state.owner = b.dataset.owner; again(); }));
    const rows = () => {
      const q = state.poolQ.trim().toLocaleLowerCase(); const box = body.querySelector('#al-pool');
      const list = all.filter(a => (!state.owner || a.department === state.owner) && (!q || `${a.code} ${a.name} ${a.type}`.toLocaleLowerCase().includes(q))).sort((a, b) => a.department.localeCompare(b.department, 'th') || a.code.localeCompare(b.code));
      box.innerHTML = list.length ? `<div class="al-scroll"><table class="al-table"><thead><tr><th>ครุภัณฑ์</th><th>ประเภท</th><th>หน่วยงานเจ้าของ</th><th>สถานะในทะเบียน</th><th>การจัดสรร</th><th>จัดการ</th></tr></thead><tbody>${list.map(a => `<tr><td data-l="ครุภัณฑ์"><div class="al-cell">${thumb(a.id)}<button class="al-name" data-open="${h(a.id)}"><strong>${h(a.name)}</strong><small>${h(a.code)}</small></button></div></td><td data-l="ประเภท">${h(a.type)}</td><td data-l="หน่วยงานเจ้าของ">${h(a.department)}</td><td class="n" data-l="สถานะในทะเบียน">${h(a.status || '-')}</td><td class="n" data-l="การจัดสรร">${a.heldBy ? `<span class="al-pill s-ready">จองให้ ${a.heldBy.no}</span>` : a.ready ? '<span class="al-pill s-done">พร้อมจัดสรร</span>' : '<span class="al-pill s-rejected">ใช้ไม่ได้ตอนนี้</span>'}</td><td class="n">${!a.heldBy && offerDepts.includes(a.department) ? `<div class="al-acts">${canGrant && a.ready ? `<button class="al-view go" data-grant="${h(a.id)}">${icon('arrow-right-left', 15)} จัดสรร</button>` : ''}<button class="al-link red" data-drop="${h(a.id)}">เอาออก</button></div>` : ''}</td></tr>`).join('')}</tbody></table></div>`
        : `<div class="al-empty">${icon('package-open', 34)}<strong>${all.length ? 'ไม่พบครุภัณฑ์ที่ค้นหา' : 'ยังไม่มีหน่วยงานกำหนดครุภัณฑ์'}</strong><span>${canOffer ? 'กด “กำหนดครุภัณฑ์” เพื่อเลือกจากทะเบียน' : 'ผู้ดูแลของหน่วยงานเป็นผู้กำหนด'}</span></div>`;
      bindOpen(box); renderIcons();
      box.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', () => { S.withdraw(b.dataset.drop, ctx.userName); again(); toast('เอาออกจากรายการจัดสรรแล้ว ข้อมูลในทะเบียนยังอยู่เหมือนเดิม'); }));
    };
    body.querySelector('#al-pool').addEventListener('click', e => { const b = e.target.closest('[data-grant]'); if (b) openGrant(b.dataset.grant); });
    body.querySelector('#al-pq').addEventListener('input', e => { state.poolQ = e.target.value; rows(); }); rows();
  }

  // ---------- ประวัติการจัดสรร ----------
  function drawLog() {
    const mine = S.ledger.filter(e => e.act === 'grant' && (staff || own.includes(e.from) || own.includes(e.to))); const years = [...new Set(mine.map(e => S.fiscal(e.date)))].sort((a, b) => b - a);
    const names = [...new Set(mine.flatMap(e => [e.from, e.to]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
    if (!names.includes(state.logDept)) state.logDept = ''; if (!years.includes(+state.logYear)) state.logYear = '';
    body.innerHTML = `<div class="al-bar al-logbar"><label>ค้นหา<input id="lg-q" type="search" placeholder="เลขที่ ครุภัณฑ์ ผู้รับ ผู้จัดสรร" value="${h(state.logQ)}"></label><label>หน่วยงาน<select id="lg-dept"><option value="">ทุกหน่วยงาน</option>${options(names, state.logDept)}</select></label><label>ปีงบประมาณ<select id="lg-year"><option value="">ทุกปี</option>${options(years, +state.logYear)}</select></label><button class="button secondary" id="lg-csv">${icon('download', 16)} ส่งออก CSV</button></div><div class="al-pad" id="lg-body"></div>`;
    const rows = () => { const q = state.logQ.trim().toLocaleLowerCase(); return mine.filter(e => (!state.logDept || [e.from, e.to].includes(state.logDept)) && (!state.logYear || S.fiscal(e.date) === +state.logYear) && (!q || [e.no, e.code, e.name, e.type, e.from, e.to, e.person, e.by, e.location, e.note].join(' ').toLocaleLowerCase().includes(q))).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)); };
    const draw = () => {
      const list = rows(); const box = body.querySelector('#lg-body'); body.querySelector('#lg-csv').disabled = !list.length;
      box.innerHTML = list.length ? `<p class="al-count">พบ <b>${list.length}</b> รายการ</p><div class="al-scroll"><table class="al-table"><thead><tr><th>วันที่</th><th>ครุภัณฑ์</th><th>จาก</th><th>จัดสรรให้</th><th>สถานที่</th><th>ผู้จัดสรร</th><th>ประวัติ</th></tr></thead><tbody>${list.slice(0, state.logMore).map(e => `<tr><td data-l="วันที่"><div>${S.thDate(e.date)}<small class="al-sub">${e.no}</small></div></td><td data-l="ครุภัณฑ์"><div class="al-cell">${thumb(e.id)}<button class="al-name" data-trail="${h(e.id)}"><strong>${h(e.name)}</strong><small>${h(e.code)}</small></button></div></td><td data-l="จาก">${h(e.from || '-')}</td><td data-l="จัดสรรให้"><div><strong>${h(e.to)}</strong><small class="al-sub">${e.person ? h(e.person) : 'ใช้ร่วมกันในหน่วยงาน'}</small></div></td><td data-l="สถานที่">${h(e.location)}</td><td data-l="ผู้จัดสรร">${h(e.by)}</td><td class="n"><button class="al-view" data-trail="${h(e.id)}">${icon('history', 15)}<span>ดูประวัติ</span></button></td></tr>`).join('')}</tbody></table></div>${list.length > state.logMore ? '<button class="button secondary al-more" id="lg-more">แสดงเพิ่ม</button>' : ''}`
        : `<div class="al-empty">${icon('history', 34)}<strong>${mine.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีประวัติการจัดสรร'}</strong></div>`;
      bindOpen(box); renderIcons(); box.querySelectorAll('[data-trail]').forEach(b => b.addEventListener('click', () => openTrail(b.dataset.trail))); box.querySelector('#lg-more')?.addEventListener('click', () => { state.logMore += 50; draw(); });
    };
    body.querySelector('#lg-q').addEventListener('input', e => { state.logQ = e.target.value; draw(); }); body.querySelector('#lg-dept').addEventListener('change', e => { state.logDept = e.target.value; draw(); }); body.querySelector('#lg-year').addEventListener('change', e => { state.logYear = e.target.value; draw(); });
    body.querySelector('#lg-csv').addEventListener('click', () => {
      const cell = value => `"${String(value ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const csv = [['วันที่จัดสรร', 'เลขที่', 'เลขครุภัณฑ์', 'ชื่อครุภัณฑ์', 'ประเภท', 'จากหน่วยงาน', 'ผู้รับผิดชอบเดิม', 'จัดสรรให้หน่วยงาน', 'ผู้ใช้งาน', 'สถานที่', 'หมายเหตุ', 'ผู้จัดสรร', 'บันทึกเมื่อ'], ...rows().map(e => [S.thDate(e.date), e.no, e.code, e.name, e.type, e.from, e.fromPerson, e.to, e.person || 'ใช้ร่วมกันในหน่วยงาน', e.location, e.note, e.by, `${S.thDate(e.at)} เวลา ${S.thTime(e.at)} น.`])].map(row => row.map(cell).join(',')).join('\r\n');
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' })), download: `ประวัติการจัดสรร-${S.today()}.csv` }); link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    draw();
  }
  // ทุกเหตุการณ์ของเครื่องหนึ่ง ตั้งแต่กำหนดให้จัดสรรจนถึงผู้ใช้ปัจจุบัน
  function openTrail(id) {
    const events = S.trail(id); const now = S.stock().find(a => a.id === id); const last = events[0];
    const d = dialog({ title: `ประวัติการจัดสรร ${last.code}`, sub: last.name, ic: 'history', html: `${now ? `<section class="af-section al-now">${thumb(id)}<div><small>อยู่ที่ตอนนี้</small><strong>${h(now.department || '-')}</strong><span>${h([now.person || 'ใช้ร่วมกันในหน่วยงาน', now.location].filter(Boolean).join(' · '))}</span></div>${viewButton(id)}</section>` : ''}
      <section class="af-section"><ol class="al-events">${events.map(e => `<li class="e-${e.act === 'grant' ? 'hand' : e.act}"><i>${icon(LEDGER[e.act][1], 15)}</i><div><strong>${e.act === 'grant' ? `${h(e.from || '-')} จัดสรรให้ ${h(e.to)}` : `${h(e.from)} ${LEDGER[e.act][0]}`}</strong>${e.act === 'grant' ? `<p>${h([e.person ? `ผู้ใช้งาน ${e.person}` : 'ใช้ร่วมกันในหน่วยงาน', e.location, `วันที่ ${S.thDate(e.date)}`, e.no].join(' · '))}</p>${e.note ? `<p>${h(e.note)}</p>` : ''}` : ''}<small>${h(e.by)} · บันทึก ${S.thDate(e.at)} เวลา ${S.thTime(e.at)} น.</small></div></li>`).join('')}</ol></section>` });
    bindOpen(d.modal);
  }

  // ---------- ของพร้อมจัดสรรเทียบกับความต้องการ ----------
  function drawStock() {
    const all = S.stock(); const rows = new Map(); const row = t => rows.get(t) || rows.set(t, { type: t, ready: 0, held: 0, asking: 0, waiting: 0 }).get(t);
    all.forEach(a => { if (a.ready) row(a.type).ready += 1; if (a.heldBy) row(a.type).held += 1; });
    S.requests.filter(r => !r.closed).forEach(r => r.lines.forEach(l => { if (r.approvedOn) row(l.type).waiting += Math.max(0, l.approved - l.picks.length); else row(l.type).asking += l.qty; }));
    const data = [...rows.values()].map(x => ({ ...x, short: Math.max(0, x.waiting + x.asking - x.ready) })).sort((a, b) => b.short - a.short || b.ready - a.ready);
    const lack = data.filter(x => x.short);
    body.innerHTML = `<div class="al-pad">${lack.length ? `<p class="al-note warn">${icon('triangle-alert', 17)}<span>ถ้าให้ครบทุกคำขอ จะขาด ${lack.map(x => `<b>${h(x.type)} ${x.short} เครื่อง</b>`).join(', ')}</span></p>` : ''}
      <div class="al-scroll"><table class="al-table"><thead><tr><th>ประเภทอุปกรณ์</th><th>พร้อมจัดสรร</th><th>จองให้คำขอแล้ว</th><th>อนุมัติแล้วรอเครื่อง</th><th>รอพิจารณา</th><th>ผลเทียบ</th><th></th></tr></thead><tbody>${data.map(x => `<tr><td data-l="ประเภท"><strong>${h(x.type)}</strong></td><td class="n" data-l="พร้อมจัดสรร"><b class="big">${x.ready}</b></td><td class="n" data-l="จองให้คำขอแล้ว">${x.held}</td><td class="n" data-l="อนุมัติแล้วรอเครื่อง">${x.waiting}</td><td class="n" data-l="รอพิจารณา">${x.asking}</td><td class="n" data-l="ผลเทียบ">${x.short ? `<span class="al-pill s-rejected">ขาด ${x.short}</span>` : '<span class="al-pill s-done">เพียงพอ</span>'}</td><td class="n">${x.ready ? `<button class="al-link" data-type="${h(x.type)}">ดูเครื่อง</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7">ยังไม่มีหน่วยงานกำหนดครุภัณฑ์สำหรับจัดสรร</td></tr>'}</tbody></table></div>
      <p class="al-hint">นับเฉพาะครุภัณฑ์ที่หน่วยงานเจ้าของกำหนดให้จัดสรรได้ และยังไม่ถูกจอง</p></div>`;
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
      return { name, total: mine.length, types: [...types].sort((a, b) => b[1] - a[1]), old: mine.filter(a => a.age > 5).length, got: grants.filter(e => e.to === name && e.from !== name).length, gave: grants.filter(e => e.from === name && e.to !== name).length, open: reqs.filter(r => !r.closed && S.status(r).key !== 'done').length };
    }).sort((a, b) => b.open - a.open || b.total - a.total);
    body.innerHTML = `<div class="al-pad"><div class="al-scroll"><table class="al-table"><thead><tr><th>หน่วยงาน</th><th>มีอยู่</th><th>ประเภทที่มี</th><th>อายุเกิน 5 ปี</th><th>ได้รับจัดสรร</th><th>จัดสรรให้ที่อื่น</th><th>คำขอค้าง</th></tr></thead><tbody>${data.map(x => `<tr><td data-l="หน่วยงาน"><strong>${h(x.name)}</strong></td><td class="n" data-l="มีอยู่"><b class="big">${x.total}</b></td><td data-l="ประเภทที่มี"><div class="al-types">${x.types.slice(0, 3).map(([t, n]) => `<span>${h(t)} <b>${n}</b></span>`).join('')}${x.types.length > 3 ? `<span>อีก ${x.types.length - 3} ประเภท</span>` : ''}${x.types.length ? '' : '-'}</div></td><td class="n" data-l="อายุเกิน 5 ปี">${x.old}</td><td class="n" data-l="ได้รับจัดสรร">${x.got}</td><td class="n" data-l="จัดสรรให้ที่อื่น">${x.gave}</td><td class="n" data-l="คำขอค้าง">${x.open ? `<button class="al-link" data-dept="${h(x.name)}">${x.open} คำขอ</button>` : '0'}</td></tr>`).join('')}</tbody></table></div>
      <p class="al-hint">ใช้ดูว่าหน่วยงานใดมีน้อยหรือเครื่องเก่ามาก ก่อนพิจารณาคำขอ</p></div>`;
    body.querySelectorAll('[data-dept]').forEach(b => b.addEventListener('click', () => { Object.assign(state, { tab: 'requests', show: 'open', dept: b.dataset.dept, q: '' }); again(); }));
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
    const onSubmit = fn => modal.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const problem = fn(new FormData(e.target)); error(problem || ''); });
    return { modal, close, onSubmit };
  }
  const finish = (d, text) => { d.close(); again(); toast(text); };
  const stepper = (name, value, min, max, label) => `<div class="al-qty"><button type="button" data-step="-1" aria-label="ลด${label}">−</button><input name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}" aria-label="จำนวน${label}"><button type="button" data-step="1" aria-label="เพิ่ม${label}">+</button></div>`;
  function bindSteppers(root) {
    root.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (!b) return; const input = b.parentElement.querySelector('input'); input.value = Math.min(+input.max, Math.max(+input.min, (+input.value || 0) + +b.dataset.step)); input.dispatchEvent(new Event('input', { bubbles: true })); });
  }
  const amount = input => Math.min(+input.max, Math.max(+input.min, Math.round(+input.value) || +input.min));

  // หน่วยงานเลือกจากทะเบียนว่าครุภัณฑ์ใดของตัวเองให้จัดสรรได้
  function openOffer() {
    let dept = offerDepts.includes(state.owner) ? state.owner : offerDepts[0]; let type = ''; let q = ''; const chosen = new Map(); // หน่วยงาน -> id ที่ติ๊ก
    const pool = S.stock(); const mine = () => pool.filter(a => a.department === dept);
    const ticks = () => chosen.get(dept) || chosen.set(dept, new Set(mine().filter(a => a.offer).map(a => a.id))).get(dept);
    const d = dialog({ title: 'กำหนดครุภัณฑ์สำหรับจัดสรร', sub: 'เลือกจากทะเบียนครุภัณฑ์ของหน่วยงาน', ic: 'list-checks', submit: 'บันทึก', html: `<section class="af-section"><div class="al-grid"><label>หน่วยงานเจ้าของ<select id="of-dept">${options(offerDepts, dept)}</select></label><label>ประเภทอุปกรณ์<select id="of-type"></select></label><label class="wide">ค้นหา<input type="search" id="of-q" placeholder="เลขครุภัณฑ์หรือชื่อ"></label></div></section><section class="af-section"><header class="al-pickhead"><label class="al-check"><input type="checkbox" id="of-all"> <span></span></label><span class="al-pill s-done" id="of-n"></span></header><ul class="al-assets pick tall" id="of-list"></ul><p class="al-hint" id="of-hint"></p></section>` });
    const $d = selector => d.modal.querySelector(selector); let shown = [];
    const count = () => { const on = shown.filter(a => ticks().has(a.id)).length; $d('#of-n').textContent = `กำหนดไว้ ${ticks().size} เครื่อง`; const box = $d('#of-all'); box.checked = shown.length > 0 && on === shown.length; box.indeterminate = on > 0 && on < shown.length; box.disabled = !shown.length; box.nextElementSibling.textContent = `เลือกทั้งหมดที่แสดง (${shown.length})`; };
    const draw = () => {
      const can = mine().filter(a => a.usable || a.offer); const skipped = mine().length - can.length;
      shown = can.filter(a => (!type || a.type === type) && (!q || `${a.code} ${a.name}`.toLocaleLowerCase().includes(q))).sort((a, b) => Number(Boolean(b.offer)) - Number(Boolean(a.offer)) || a.code.localeCompare(b.code));
      $d('#of-list').innerHTML = shown.map(a => `<li class="${ticks().has(a.id) ? 'on' : ''}"><input type="checkbox" id="of-${h(a.id)}" value="${h(a.id)}" ${ticks().has(a.id) ? 'checked' : ''} ${a.heldBy ? 'disabled' : ''}>${thumb(a.id)}<label for="of-${h(a.id)}">${assetText(a, a.type)}</label>${a.heldBy ? `<span class="al-pill s-ready">จองให้ ${a.heldBy.no}</span>` : ''}${viewButton(a.id)}</li>`).join('') || `<li class="none">${mine().length ? 'ไม่พบครุภัณฑ์ตามที่เลือก' : 'หน่วยงานนี้ยังไม่มีครุภัณฑ์ในทะเบียน'}</li>`;
      $d('#of-hint').textContent = skipped ? `ไม่แสดง ${skipped} เครื่องที่ซ่อมอยู่ รอจำหน่าย หรืออยู่ระหว่างยืม` : ''; count(); bindOpen($d('#of-list')); renderIcons();
    };
    const types = () => { type = ''; $d('#of-type').innerHTML = `<option value="">ทุกประเภท</option>${options([...new Set(mine().map(a => a.type))].sort((a, b) => a.localeCompare(b, 'th')))}`; };
    types(); draw();
    $d('#of-dept').addEventListener('change', e => { dept = e.target.value; types(); draw(); }); $d('#of-type').addEventListener('change', e => { type = e.target.value; draw(); }); $d('#of-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); draw(); });
    $d('#of-list').addEventListener('change', e => { ticks()[e.target.checked ? 'add' : 'delete'](e.target.value); e.target.closest('li').classList.toggle('on', e.target.checked); count(); });
    $d('#of-all').addEventListener('change', e => { shown.filter(a => !a.heldBy).forEach(a => ticks()[e.target.checked ? 'add' : 'delete'](a.id)); draw(); });
    d.onSubmit(() => {
      const sum = { added: 0, removed: 0 }; chosen.forEach((ids, name) => { const r = S.offer(name, ids, ctx.userName); sum.added += r.added; sum.removed += r.removed; });
      if (!sum.added && !sum.removed) return 'ยังไม่มีการเปลี่ยนแปลง ติ๊กเพื่อเพิ่ม หรือเอาติ๊กออกเพื่อถอนรายการ';
      Object.assign(state, { tab: 'pool', owner: chosen.size === 1 && chosen.get(dept).size ? dept : '', poolQ: '' }); finish(d, [sum.added && `เพิ่ม ${sum.added} เครื่อง`, sum.removed && `เอาออก ${sum.removed} เครื่อง`].filter(Boolean).join(' '));
    });
  }

  // งานไอทีหรืองานพัสดุจัดสรรเครื่องที่กำหนดไว้ ให้หน่วยงานหรือผู้ใช้งานคนใดคนหนึ่ง
  function openGrant(first) {
    if (!canGrant) return;
    const pool = S.stock().filter(a => a.ready && offerDepts.includes(a.department)); const owners = offerDepts.filter(name => pool.some(a => a.department === name));
    if (!pool.length) { toast('ยังไม่มีครุภัณฑ์พร้อมจัดสรร กด “กำหนดครุภัณฑ์” ก่อน', true); return; }
    let owner = pool.find(a => a.id === first)?.department || (owners.includes(state.owner) ? state.owner : owners[0]); let kind = 'dept'; let q = ''; const chosen = new Set(first ? [first] : []);
    const choice = (value, ic, title, text) => `<label class="al-choice ok"><input type="radio" name="kind" value="${value}" ${kind === value ? 'checked' : ''}><i>${icon(ic, 19)}</i><span><strong>${title}</strong><small>${text}</small></span></label>`;
    const d = dialog({ title: 'จัดสรรครุภัณฑ์', sub: 'โดยงานเทคโนโลยีสารสนเทศและงานพัสดุ', ic: 'arrow-right-left', submit: 'ยืนยันจัดสรร', html: `<section class="af-section"><header class="al-pickhead"><h3 class="al-h3">ครุภัณฑ์ที่จะจัดสรร</h3><span class="al-pill s-done" id="gr-n"></span></header><div class="al-grid"><label>หน่วยงานเจ้าของ<select id="gr-owner">${options(owners, owner)}</select></label><label>ค้นหา<input type="search" id="gr-q" placeholder="เลขครุภัณฑ์ ชื่อ หรือประเภท"></label></div><ul class="al-assets pick" id="gr-list"></ul></section>
      <section class="af-section"><h3 class="al-h3">จัดสรรให้</h3><div class="al-choices">${choice('dept', 'building-2', 'หน่วยงาน', 'ใช้ร่วมกันในหน่วยงาน')}${choice('person', 'user-round', 'ผู้ใช้งาน', 'ระบุชื่อผู้รับผิดชอบเครื่อง')}</div>
      <div class="al-grid al-to"><label>หน่วยงานที่รับ<select name="to"></select></label><label id="gr-who">ผู้ใช้งาน<select name="person"></select></label><label id="gr-new" class="wide">ชื่อผู้ใช้งาน<input name="newPerson" maxlength="120" placeholder="ชื่อและนามสกุล"></label><label>สถานที่ตั้ง<input name="location" list="gr-loc" maxlength="160" placeholder="เลือกหรือพิมพ์สถานที่"><datalist id="gr-loc">${ctx.locations.map(x => `<option value="${h(x)}"></option>`).join('')}</datalist></label><label>วันที่จัดสรร<input type="date" name="date" value="${S.today()}" max="${S.today()}"></label><label class="wide">หมายเหตุ<input name="note" maxlength="500" placeholder="ไม่บังคับ"></label></div></section>` });
    const $d = selector => d.modal.querySelector(selector); const to = $d('[name=to]'); const person = $d('[name=person]');
    const list = () => {
      const rows = pool.filter(a => a.department === owner && (!q || `${a.code} ${a.name} ${a.type}`.toLocaleLowerCase().includes(q))).sort((a, b) => Number(b.id === first) - Number(a.id === first) || a.code.localeCompare(b.code));
      $d('#gr-list').innerHTML = rows.map(a => `<li class="${chosen.has(a.id) ? 'on' : ''}"><input type="checkbox" id="gr-${h(a.id)}" value="${h(a.id)}" ${chosen.has(a.id) ? 'checked' : ''}>${thumb(a.id)}<label for="gr-${h(a.id)}">${assetText(a, a.type)}</label>${viewButton(a.id)}</li>`).join('') || '<li class="none">ไม่พบครุภัณฑ์ที่ค้นหา</li>'; bindOpen($d('#gr-list')); renderIcons();
    };
    const count = () => { $d('#gr-n').textContent = `เลือกแล้ว ${chosen.size} เครื่อง`; };
    const people = () => { const names = ctx.peopleOf(to.value); person.innerHTML = `<option value="">เลือกผู้ใช้งาน</option>${options(names)}<option value="+">พิมพ์ชื่ออื่น</option>`; if (!names.length) person.value = '+'; person.dispatchEvent(new Event('change')); };
    // ให้คนในหน่วยงานเดียวกันได้ แต่ให้หน่วยงานตัวเองทั้งหน่วยไม่ได้
    const targets = () => { const keep = to.value; to.innerHTML = `<option value="">เลือกหน่วยงาน</option>${options(ctx.departments.filter(name => kind === 'person' || name !== owner), keep)}`; to.dispatchEvent(new Event('change')); };
    const fields = () => { $d('#gr-who').hidden = kind !== 'person'; $d('#gr-new').hidden = kind !== 'person' || person.value !== '+'; };
    to.addEventListener('change', people); person.addEventListener('change', fields); targets(); list(); count();
    $d('#gr-owner').addEventListener('change', e => { owner = e.target.value; chosen.clear(); list(); count(); targets(); }); $d('#gr-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); list(); });
    d.modal.querySelectorAll('[name=kind]').forEach(x => x.addEventListener('change', () => { kind = x.value; targets(); }));
    $d('#gr-list').addEventListener('change', e => { chosen[e.target.checked ? 'add' : 'delete'](e.target.value); e.target.closest('li').classList.toggle('on', e.target.checked); count(); });
    d.onSubmit(f => {
      const v = key => String(f.get(key) || '').trim(); const who = kind !== 'person' ? '' : v('person') === '+' ? v('newPerson') : v('person');
      if (!chosen.size) return 'เลือกครุภัณฑ์อย่างน้อย 1 เครื่อง'; if (!v('to')) return 'เลือกหน่วยงานที่รับ'; if (kind === 'person' && !who) return 'ระบุผู้ใช้งานที่รับเครื่อง'; if (!v('location')) return 'กรอกสถานที่ตั้ง'; if (!v('date') || v('date') > S.today()) return 'เลือกวันที่จัดสรรไม่เกินวันนี้';
      const no = S.grant(chosen, ctx.userName, { to: v('to'), person: who, location: v('location'), date: v('date'), note: v('note') }); if (!no) return 'มีเครื่องที่ถูกจองหรือจัดสรรไปแล้ว ปิดหน้าต่างแล้วลองใหม่';
      Object.assign(state, { tab: 'log', logQ: '', logDept: '', logYear: '' }); finish(d, `จัดสรร ${chosen.size} เครื่องให้${who || v('to')}แล้ว เลขที่ ${no}`);
    });
  }

  function openRequest() {
    const depts = staff ? ctx.departments : own; const pool = S.stock(); const types = [...new Set([...ctx.types, ...pool.map(a => a.type)])].filter(t => t !== S.NO_TYPE);
    if (!depts.length) { toast('บัญชีนี้ยังไม่ได้กำหนดหน่วยงาน ติดต่อผู้ดูแลระบบ', true); return; }
    const line = () => `<div class="al-line"><label class="t">ประเภทอุปกรณ์<select name="type"><option value="">เลือกประเภท</option>${options(types)}</select></label><div class="q"><span>จำนวน</span>${stepper('qty', 1, 1, 99, 'อุปกรณ์')}</div><label class="s">คุณสมบัติที่ต้องการ<input name="spec" maxlength="200" placeholder="ไม่บังคับ"></label><button type="button" class="al-del" aria-label="ลบรายการนี้">${icon('trash-2', 16)}</button><p class="al-have"></p></div>`;
    const d = dialog({ title: 'ขอจัดสรรอุปกรณ์', sub: 'ขอได้หลายรายการในใบเดียว', ic: 'package-plus', submit: 'ส่งคำขอ', html: `<section class="af-section"><div class="al-grid"><label>หน่วยงานที่ขอ<select name="dept">${options(depts, staff ? '' : own[0])}</select></label><label>ต้องการใช้ภายใน<input type="date" name="needBy" min="${S.today()}" value="${S.addDays(7)}"></label></div></section>
      <section class="af-section"><h3 class="al-h3">อุปกรณ์ที่ขอ</h3><div id="al-lines">${line()}</div><button type="button" class="button secondary" id="al-add">${icon('plus', 15)} เพิ่มรายการ</button></section>
      <section class="af-section"><label class="al-block">เหตุผลที่ขอ<textarea name="reason" rows="2" maxlength="500" placeholder="เช่น เครื่องเดิมชำรุด หรือมีเจ้าหน้าที่ใหม่"></textarea></label><label class="al-check"><input type="checkbox" name="urgent"> ด่วน กระทบงานประจำวัน</label></section>` });
    const lines = d.modal.querySelector('#al-lines'); bindSteppers(d.modal);
    const have = () => { const dept = d.modal.querySelector('[name=dept]').value; lines.querySelectorAll('.al-line').forEach(el => { const type = el.querySelector('[name=type]').value; el.querySelector('.al-have').textContent = type ? `หน่วยงานนี้มีอยู่แล้ว ${pool.filter(a => a.type === type && a.department === dept).length} เครื่อง · พร้อมจัดสรรตอนนี้ ${pool.filter(a => a.type === type && a.ready && a.department !== dept).length} เครื่อง` : ''; }); lines.classList.toggle('one', lines.children.length === 1); };
    d.modal.querySelector('#al-add').addEventListener('click', () => { lines.insertAdjacentHTML('beforeend', line()); have(); renderIcons(); });
    lines.addEventListener('click', e => { if (e.target.closest('.al-del') && lines.children.length > 1) { e.target.closest('.al-line').remove(); have(); } });
    d.modal.addEventListener('change', have); have();
    d.onSubmit(f => {
      const rows = [...lines.children].map(el => ({ type: el.querySelector('[name=type]').value, qty: amount(el.querySelector('[name=qty]')), spec: el.querySelector('[name=spec]').value.trim() }));
      if (rows.some(r => !r.type)) return 'เลือกประเภทอุปกรณ์ให้ครบทุกรายการ';
      if (new Set(rows.map(r => r.type)).size < rows.length) return 'มีประเภทซ้ำกัน ให้รวมเป็นรายการเดียว';
      if (!f.get('needBy') || f.get('needBy') < S.today()) return 'เลือกวันที่ต้องการใช้ตั้งแต่วันนี้เป็นต้นไป';
      if (!f.get('reason').trim()) return 'กรอกเหตุผลที่ขอ';
      const r = S.create({ dept: f.get('dept'), who: ctx.userName, needBy: f.get('needBy'), urgent: f.has('urgent'), reason: f.get('reason').trim(), lines: rows });
      Object.assign(state, { tab: 'requests', show: 'open', q: '', dept: '' }); finish(d, `ส่งคำขอ ${r.no} แล้ว`);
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
    d.onSubmit(f => { const n = get(); const note = f.get('note').trim(); if (n.some((x, i) => x < r.lines[i].qty) && !note) return 'กรอกหมายเหตุ เพื่อให้ผู้ขอทราบเหตุผลที่ได้ไม่ครบ'; S.decide(r, ctx.userName, n, note); if (r.approvedOn) state.show = 'open'; finish(d, r.closed ? `บันทึกว่าไม่อนุมัติ ${r.no}` : `อนุมัติ ${r.no} แล้ว ขั้นต่อไปคือเลือกเครื่อง`); });
  }

  function openPick(r) {
    const chosen = r.lines.map(l => l.picks.filter(p => !p.handed)); const need = l => l.approved - l.picks.filter(p => p.handed).length;
    const mineIds = new Set(chosen.flat().map(p => p.id)); const pool = S.stock().map(a => (mineIds.has(a.id) ? { ...a, ready: true } : a)); let q = '';
    const d = dialog({ title: `เลือกเครื่องให้ ${r.no}`, sub: r.dept, ic: 'search-check', submit: 'บันทึกเครื่องที่เลือก', html: `<div class="al-pickbar"><input type="search" id="pk-q" placeholder="ค้นหาเลขครุภัณฑ์หรือชื่อ" aria-label="ค้นหาเครื่อง"></div><div id="pk-lines"></div>` });
    const draw = () => {
      d.modal.querySelector('#pk-lines').innerHTML = r.lines.map((l, i) => {
        if (need(l) < 1) return '';
        // เครื่องที่ทะเบียนยังไม่ระบุประเภท แสดงต่อท้ายให้เจ้าหน้าที่ตัดสินใจเอง
        const other = new Set(chosen.flatMap((list, k) => (k === i ? [] : list.map(p => p.id))));
        const rows = pool.filter(a => [l.type, S.NO_TYPE].includes(a.type) && a.ready && !other.has(a.id) && a.department !== r.dept && (!q || `${a.code} ${a.name}`.toLocaleLowerCase().includes(q))).sort((a, b) => Number(b.type === l.type) - Number(a.type === l.type) || (a.age ?? 99) - (b.age ?? 99));
        const full = chosen[i].length >= need(l);
        return `<section class="af-section"><header class="al-pickhead"><div><h3 class="al-h3">${h(l.type)}</h3>${l.spec ? `<small>${h(l.spec)}</small>` : ''}</div><span class="al-pill ${full ? 's-done' : 's-approved'}">เลือกแล้ว ${chosen[i].length}/${need(l)}</span></header><ul class="al-assets pick">${rows.slice(0, 50).map(a => { const on = chosen[i].some(p => p.id === a.id); return `<li class="${on ? 'on' : ''}"><input type="checkbox" id="pk-${i}-${h(a.id)}" data-line="${i}" value="${h(a.id)}" ${on ? 'checked' : full ? 'disabled' : ''}>${thumb(a.id)}<label for="pk-${i}-${h(a.id)}">${assetText(a)}</label>${a.type === l.type ? '' : `<span class="al-pill s-cancelled">${S.NO_TYPE}</span>`}${viewButton(a.id)}</li>`; }).join('') || `<li class="none">ยังไม่มีหน่วยงานกำหนดเครื่องประเภทนี้ให้จัดสรร</li>`}</ul>${rows.length > 50 ? `<p class="al-hint">แสดง 50 จาก ${rows.length} เครื่อง พิมพ์ค้นหาเพื่อดูเครื่องอื่น</p>` : ''}</section>`;
      }).join('');
      bindOpen(d.modal.querySelector('#pk-lines')); renderIcons();
    };
    draw(); d.modal.querySelector('#pk-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); draw(); });
    d.modal.querySelector('#pk-lines').addEventListener('change', e => { const i = +e.target.dataset.line; const id = e.target.value; chosen[i] = e.target.checked ? [...chosen[i], S.toPick(pool.find(a => a.id === id))] : chosen[i].filter(p => p.id !== id); const top = [...d.modal.querySelectorAll('.al-assets')].map(x => x.scrollTop); draw(); d.modal.querySelectorAll('.al-assets').forEach((x, k) => { x.scrollTop = top[k]; }); [...d.modal.querySelectorAll('[data-line]')].find(x => x.value === id)?.focus({ preventScroll: true }); });
    d.onSubmit(() => { if (!chosen.flat().length && !mineIds.size) return 'เลือกอย่างน้อย 1 เครื่อง'; S.allocate(r, ctx.userName, chosen); state.show = 'open'; const short = S.waiting(r); finish(d, chosen.flat().length ? `จัดสรร ${chosen.flat().length} เครื่องแล้ว${short ? ` ยังขาดอีก ${short} เครื่อง` : ''}` : 'ยกเลิกเครื่องที่เลือกไว้แล้ว'); });
  }

  function openHand(r) {
    const items = r.lines.flatMap(l => l.picks.filter(p => !p.handed)); const short = S.waiting(r);
    const d = dialog({ title: `บันทึกส่งมอบ ${r.no}`, sub: `${items.length} เครื่อง ให้${r.dept}`, ic: 'handshake', submit: 'ยืนยันส่งมอบ', html: `<section class="af-section"><div class="al-grid"><label>ผู้รับมอบ<input name="receiver" maxlength="120" placeholder="ชื่อผู้รับผิดชอบเครื่อง"></label><label>วันที่ส่งมอบ<input type="date" name="date" value="${S.today()}" max="${S.today()}"></label><label class="wide">สถานที่ตั้ง<input name="location" list="al-loc" maxlength="160" placeholder="เลือกหรือพิมพ์สถานที่"><datalist id="al-loc">${ctx.locations.map(x => `<option value="${h(x)}"></option>`).join('')}</datalist></label></div></section>
      <section class="af-section"><h3 class="al-h3">ทะเบียนจะเปลี่ยนเป็น</h3><ul class="al-change">${items.map(p => `<li>${thumb(p.id)}<div class="al-asset"><strong>${h(p.name)}</strong><small>${h(p.code)}</small></div><p><span>${h(p.from || 'ยังไม่มีหน่วยงาน')}</span>${icon('arrow-right', 15)}<b>${h(r.dept)}</b></p><span class="al-pill s-done">${S.IN_USE}</span></li>`).join('')}</ul>${short ? `<p class="al-note warn">${icon('triangle-alert', 16)}<span>ยังขาดอีก ${short} เครื่อง คำขอจะเปิดค้างไว้จนกว่าจะจัดสรรครบ</span></p>` : ''}</section>` });
    bindOpen(d.modal);
    d.onSubmit(f => { const v = k => String(f.get(k) || '').trim(); if (!v('receiver')) return 'กรอกชื่อผู้รับมอบ'; if (!v('location')) return 'กรอกสถานที่ตั้ง'; if (!v('date') || v('date') > S.today()) return 'เลือกวันที่ส่งมอบไม่เกินวันนี้'; S.handOver(r, ctx.userName, { receiver: v('receiver'), location: v('location'), date: v('date') }); finish(d, `ส่งมอบ ${items.length} เครื่องแล้ว`); });
  }

  // เจ้าหน้าที่เลือกได้ว่าไม่อนุมัติ หรือยกเลิกตามที่ผู้ขอแจ้ง ส่วนหน่วยงานยกเลิกคำขอของตัวเองได้
  function openStop(r) {
    const given = S.handed(r); const rest = S.approved(r) - given; const held = r.lines.flatMap(l => l.picks.filter(p => !p.handed)); let kind = staff ? 'rejected' : 'cancelled';
    const part = given ? 'ส่วนที่ค้าง' : '';
    const choice = (value, ic, title, text) => `<label class="al-choice"><input type="radio" name="kind" value="${value}" ${kind === value ? 'checked' : ''}><i>${icon(ic, 19)}</i><span><strong>${title}</strong><small>${text}</small></span></label>`;
    const d = dialog({ title: staff ? `ไม่อนุมัติหรือยกเลิก ${r.no}` : `ยกเลิกคำขอ ${r.no}`, sub: r.dept, ic: 'ban', submit: 'ยืนยัน', html: `${summary(r)}
      ${staff ? `<section class="af-section"><div class="al-choices">${choice('rejected', 'circle-x', `ไม่อนุมัติ${part || 'การจัดสรร'}`, 'เจ้าหน้าที่พิจารณาแล้วไม่จัดสรรให้')}${choice('cancelled', 'undo-2', part ? `ยกเลิก${part}` : 'ยกเลิกคำขอ', 'ผู้ขอแจ้งว่าไม่ต้องการแล้ว หรือส่งผิด')}</div></section>` : ''}
      <section class="af-section"><label class="al-block">เหตุผล<textarea name="reason" rows="2" maxlength="500" placeholder="ผู้ขอและเจ้าหน้าที่จะเห็นข้อความนี้"></textarea></label>
      ${given ? `<p class="al-note">${icon('info', 16)}<span>ส่งมอบไปแล้ว ${given} เครื่อง ส่วนนั้นยังอยู่กับหน่วยงาน จะปิดเฉพาะอีก ${rest} เครื่องที่ค้าง</span></p>` : ''}${held.length ? `<p class="al-note warn">${icon('undo-2', 16)}<span>เครื่องที่จองไว้ ${held.length} เครื่องจะกลับไปพร้อมจัดสรร: ${held.map(p => h(p.code)).join(', ')}</span></p>` : ''}</section>` });
    const button = d.modal.querySelector('[type=submit]'); button.classList.add('al-danger');
    const show = () => { button.textContent = kind === 'rejected' ? `ยืนยันไม่อนุมัติ${part}` : `ยืนยันยกเลิก${part || 'คำขอ'}`; }; show();
    d.modal.querySelector('[data-close].button').textContent = 'กลับ';
    d.modal.querySelectorAll('[name=kind]').forEach(x => x.addEventListener('change', () => { kind = x.value; show(); }));
    d.onSubmit(f => { const reason = f.get('reason').trim(); if (!reason) return 'กรอกเหตุผลก่อนยืนยัน'; const freed = S.stop(r, ctx.userName, kind, reason); finish(d, `${kind === 'rejected' ? 'บันทึกว่าไม่อนุมัติ' : 'ยกเลิก'}${part} ${r.no} แล้ว${freed ? ` คืนเครื่อง ${freed} เครื่อง` : ''}`); });
  }

  function openDetail(r) {
    const canCancel = !r.closed && S.status(r).step < 4;
    const d = dialog({ title: `คำขอ ${r.no}`, sub: S.status(r).label, ic: 'clipboard-list', foot: canCancel ? `<button type="button" class="button secondary al-cancel" id="al-cancel">${staff ? 'ไม่อนุมัติ / ยกเลิก' : 'ยกเลิกคำขอ'}</button>` : '', html: `${summary(r)}
      <section class="af-section"><h3 class="al-h3">อุปกรณ์</h3>${r.lines.map(l => `<div class="al-dline"><header><strong>${h(l.type)}</strong><span>${lineText(r, l)}</span></header>${l.spec ? `<small>${h(l.spec)}</small>` : ''}${l.picks.length ? `<ul class="al-assets">${l.picks.map(p => `<li>${thumb(p.id)}<div class="al-asset"><strong>${h(p.name)}</strong><small>${h(p.code)} · เดิม ${h(p.from || 'ยังไม่มีหน่วยงาน')}</small></div><span class="al-pill ${p.handed ? 's-done' : 's-ready'}">${p.handed ? 'ส่งมอบแล้ว' : 'จองไว้'}</span></li>`).join('')}</ul>` : ''}</div>`).join('')}${r.note ? `<p class="al-note">${icon('info', 16)}<span>${h(r.note)}</span></p>` : ''}</section>
      <section class="af-section"><h3 class="al-h3">ประวัติ</h3><ol class="al-events">${r.events.map(e => `<li class="e-${e.kind}"><i>${icon(EVENT_ICONS[e.kind], 15)}</i><div><strong>${h(e.text)}</strong><small>${h(e.who)} · ${S.thDate(e.at)} เวลา ${S.thTime(e.at)} น.</small></div></li>`).join('')}</ol></section>` });
    bindOpen(d.modal);
    d.modal.querySelector('#al-cancel')?.addEventListener('click', () => { d.close(); openStop(r); });
  }
}
