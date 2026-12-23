// หน้ายืม-คืนครุภัณฑ์และวัสดุ: การ์ดอุปกรณ์ ใบยืม ประวัติ
import { drawStock, moveLog } from './dept-stock.js';
import { prettySelects } from './pretty-select.js';
import './borrow.css';
import * as S from './borrow-store.js';

const { db } = S;
const state = { tab: 'home', show: 'all', more: 24, dept: '', kind: '', q: '', loans: 'active', scope: 'all', picks: [], depts: [], browseAll: false, open: new Set() };
const TABS = [['home', 'อุปกรณ์', 'layout-grid'], ['loans', 'ใบยืม', 'clipboard-list'], ['history', 'ประวัติทั้งหมด', 'history']];
const EVENT_ICONS = { book: 'send', approve: 'circle-check', out: 'package-open', return: 'undo-2', extend: 'calendar-clock', cancel: 'x', notice: 'bell-ring', ask: 'calendar-clock', decline: 'x', record: 'file-pen-line' };
const clampLoan = days => Math.min(366, Math.max(1, days));

const fail = (ctx, error) => ctx.toast(error.message, true);
// เรียงตามเลขครุภัณฑ์จากน้อยไปมาก (/9 มาก่อน /10) ของที่ไม่มีเลข เช่น วัสดุ เรียงตามชื่อไว้ท้าย
const numbered = new Intl.Collator('th', { numeric: true });
const byCode = (a, b) => (!a.code - !b.code) || numbered.compare(a.code || '', b.code || '') || numbered.compare(a.name || '', b.name || '');

const MAX_PHOTOS = 5; const PHOTO_CHARS = 79000;
const photosOf = value => value ? value.split('\n') : [];
export function renderBorrow(ctx) {
  prettySelects(ctx.content);
  S.remote.changed = async () => { ctx.assets = await ctx.reloadAssets(); };
  if (ctx.supabase && !S.remote.loadedAt) {
    ctx.content.innerHTML = '<div id="bw-loading" class="bw-plain">กำลังโหลดข้อมูลยืม-คืน…</div>';
    const mark = ctx.content.firstElementChild;
    S.load(ctx.supabase).then(() => { if (mark.isConnected) renderBorrow(ctx); }, error => { if (mark.isConnected) mark.textContent = error.message; });
    return;
  }
  const { content, icon, renderIcons, escapeHtml: h, toast, canManage, canEditDepartment } = ctx;
  S.syncAssets(ctx.assets);
  const canItem = item => canManage && canEditDepartment(item?.department);
  const isMine = loan => loan.borrower_id === ctx.userId;
  // ผู้อนุมัติคือผู้ดูแลของหน่วยงานเจ้าของใบยืม
  const canLoan = loan => canManage && canEditDepartment(loan.owner);
  const matchItem = i => (!state.dept || i.department === state.dept) && (!state.depts.length || state.depts.includes(i.department)) && (!state.kind || i.kind === state.kind);
  const hit = text => !state.q || text.toLocaleLowerCase().includes(state.q.toLocaleLowerCase());
  const pill = loan => { const s = S.status(loan); return `<span class="bw-pill s-${s.key}">${s.label}</span>`; };
  const thumb = item => `<span class="bw-th" data-th="${h(item.id)}">${icon(item.kind === 'asset' ? 'monitor' : 'cable', 18)}</span>`;
  const loadThumbs = root => root.querySelectorAll('[data-th]').forEach(async slot => {
    const item = S.itemOf(slot.dataset.th); const asset = ctx.assets.find(a => String(a.id) === item?.asset); const shots = photosOf(item?.photo); const url = shots[0] || (asset && await ctx.getThumb(asset).catch(() => null));
    if (url && slot.isConnected) slot.innerHTML = `<img src="${h(url)}" alt="" loading="lazy">${shots.length > 1 && slot.classList.contains('bw-img') ? `<b class="bw-count">${shots.length} รูป</b>` : ''}`;
  });
  // ย่อรูปก่อนเก็บ เพราะหน้าตัวอย่างเก็บข้อมูลไว้ในเบราว์เซอร์
  // หลายรูปเก็บในช่องเดียว คั่นด้วยการขึ้นบรรทัดใหม่ ช่องนี้รับได้ 400,000 ตัวอักษร จึงย่อแต่ละรูปให้ไม่เกินส่วนแบ่ง
  const shrinkPhoto = async file => {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); let out = '';
      for (let size = 640; size >= 160; size = Math.round(size * .8)) {
        const k = Math.min(1, size / Math.max(img.width, img.height));
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', 0.75);
        if (out.length <= PHOTO_CHARS) return out;
      }
      throw new Error('รูปใหญ่เกินไป');
    } catch { throw new Error('เปิดไฟล์รูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG'); } finally { URL.revokeObjectURL(url); }
  };
  // ช่องแนบรูป: เลือกได้ครั้งละหลายรูป ลบทีละรูป รูปแรกใช้เป็นรูปหลักของการ์ด
  const photoPicker = (slot, shots) => {
    const paint = () => {
      slot.innerHTML = `<div class="bw-shots">${shots.map((x, i) => `<figure><img src="${h(x)}" alt="รูปที่ ${i + 1}">${i ? '' : '<figcaption>รูปหลัก</figcaption>'}<button type="button" data-drop="${i}" aria-label="ลบรูปที่ ${i + 1}">${icon('x', 13)}</button></figure>`).join('')}${shots.length < MAX_PHOTOS ? `<label class="bw-shot-add"><input type="file" accept="image/*" multiple>${icon('camera', 22)}<strong>${shots.length ? 'เพิ่มรูป' : 'แตะเพื่อถ่ายหรือเลือกรูป'}</strong></label>` : ''}</div><small class="bw-shot-note">${shots.length}/${MAX_PHOTOS} รูป</small>`;
      slot.querySelector('input')?.addEventListener('change', async e => {
        const files = [...e.target.files]; e.target.value = '';
        if (files.length > MAX_PHOTOS - shots.length) toast(`แนบได้ไม่เกิน ${MAX_PHOTOS} รูป`, true);
        try { for (const file of files.slice(0, MAX_PHOTOS - shots.length)) { const shot = await shrinkPhoto(file); if (shots.length < MAX_PHOTOS) shots.push(shot); } } catch (error) { toast(error.message, true); }
        paint();
      });
      slot.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', () => { shots.splice(+b.dataset.drop, 1); paint(); }));
      renderIcons();
    };
    paint();
  };
  const changePhoto = item => {
    const shots = photosOf(item.photo);
    const d = dialog({ title: 'รูปภาพอุปกรณ์', sub: item.name, ic: 'camera', submit: 'บันทึกรูป', small: true, html: '<section class="af-section"><div id="bp-shots"></div></section>' });
    photoPicker(d.$('#bp-shots'), shots);
    d.onSubmit(async () => {
      try { await S.actions.photo(item, shots.join('\n')); d.close(); renderBorrow(ctx); toast('บันทึกรูปแล้ว'); } catch (error) { toast(error.message, true); }
    });
  };
  const assetOf = item => item?.kind === 'asset' ? ctx.assets.find(a => String(a.id) === item.asset) : null;
  const bindView = root => root.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => ctx.openAsset(b.dataset.view)));
  const period = loan => `${S.thDate(loan.start)} – ${S.thDate(S.dueOf(loan))}`;

  // ---------- โครงหน้า ----------
  const depts = [...new Set(db.items.map(i => i.department))].sort((a, b) => a.localeCompare(b, 'th'));
  const newButton = `<button class="button primary" id="bw-new">${icon('plus', 17)} บันทึกการยืม</button>`;
  content.innerHTML = `<div class="page-heading"><div><h1>ระบบบริหารจัดการยืม-คืนครุภัณฑ์และวัสดุอุปกรณ์ วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</h1><p>ดูของว่าง จอง ยืม และรับคืนได้ครั้งละหลายรายการ</p></div>${!db.items.length && !db.loans.length ? '' : canManage ? `<div class="heading-actions"><button class="button secondary" id="bw-add-item">${icon('package-plus', 16)} กำหนดของที่ให้ยืม</button>${db.items.length ? newButton : ''}</div>` : db.items.length ? `<div class="heading-actions">${newButton}</div>` : ''}</div>
    ${S.remote.client ? '' : `<p class="bw-preview">${icon('flask-conical', 16)} <span>${S.remote.missing ? '<b>ยังไม่ได้ตั้งค่าฐานข้อมูล</b> ให้ผู้ดูแลรันไฟล์ SQL ของระบบยืม-คืนก่อน ระหว่างนี้ข้อมูลเก็บไว้ในเบราว์เซอร์นี้เท่านั้น' : '<b>โหมดตัวอย่าง</b> ข้อมูลเก็บไว้ในเบราว์เซอร์นี้เท่านั้น'}</span>${db.items.length || db.loans.length ? '<button id="bw-reset">ล้างข้อมูลที่ลอง</button>' : ''}</p>`}
    ${db.items.length || db.loans.length ? '' : `<section class="panel bw-start">${icon('package-plus', 40)}<h3>ยังไม่มีของที่ให้ยืม</h3><p>${canManage ? 'เลือกครุภัณฑ์จากทะเบียน หรือเพิ่มวัสดุอุปกรณ์ที่หน่วยงานของคุณให้ยืมได้ แล้วรายการจะแสดงที่หน้านี้' : 'เมื่อหน่วยงานต่าง ๆ กำหนดของที่ให้ยืมแล้ว รายการจะแสดงที่หน้านี้'}</p>${canManage ? `<button class="button primary" id="bw-first">${icon('package-plus', 17)} กำหนดของที่ให้ยืม</button>` : ''}</section>`}
    <div id="bw-kpis"></div>
    <section class="panel bw-panel" ${db.items.length || db.loans.length ? '' : 'hidden'}><div class="bw-tabs" role="tablist">${[...TABS, ...(canManage ? [['stock', 'คลังวัสดุอุปกรณ์', 'warehouse']] : [])].map(([k, label, ic]) => `<button role="tab" data-tab="${k}">${icon(ic, 17)}<span>${label}</span></button>`).join('')}</div>
      <div class="bw-filters"><label>ค้นหา<input id="bw-q" type="search" placeholder="ชื่อของ ผู้ยืม เลขใบยืม" value="${h(state.q)}"></label>
        <label>หน่วยงานเจ้าของ<select id="bw-dept"><option value="">ทั้งหมด</option>${depts.map(d => `<option ${d === state.dept ? 'selected' : ''}>${h(d)}</option>`).join('')}</select></label>
        <label>ประเภท<select id="bw-kind"><option value="">ทั้งหมด</option><option value="asset" ${state.kind === 'asset' ? 'selected' : ''}>ครุภัณฑ์</option><option value="supply" ${state.kind === 'supply' ? 'selected' : ''}>วัสดุอุปกรณ์</option></select></label></div>
      <div id="bw-body"></div></section>`;
  const body = content.querySelector('#bw-body');
  // ข้อมูลเก่ากว่า 20 วินาที ให้ดึงใหม่ เผื่อมีคำขอหรือการอนุมัติจากเครื่องอื่น
  if (ctx.supabase && Date.now() - S.remote.loadedAt > 20000) {
    S.remote.loadedAt = Date.now();
    S.load(ctx.supabase).then(() => { if (body.isConnected && !document.querySelector('.modal-backdrop')) renderBorrow(ctx); }, error => fail(ctx, error));
  }
  content.querySelector('#bw-new')?.addEventListener('click', () => openLoanForm());
  content.querySelector('#bw-add-item')?.addEventListener('click', () => openItemForm());
  content.querySelector('#bw-first')?.addEventListener('click', () => openItemForm());
  content.querySelector('#bw-reset')?.addEventListener('click', () => {
    const d = dialog({ title: 'ล้างข้อมูลที่ลองทั้งหมด?', ic: 'trash-2', small: true, submit: 'ล้างข้อมูล', html: '<p class="bw-plain">ลบเฉพาะข้อมูลยืม-คืนที่ลองบันทึกในเบราว์เซอร์นี้ ไม่กระทบทะเบียนครุภัณฑ์</p>' });
    d.onSubmit(() => { S.reset(); d.close(); renderBorrow(ctx); });
  });
  content.querySelector('#bw-q').addEventListener('input', e => { state.q = e.target.value.trim(); draw(); });
  content.querySelector('#bw-dept').addEventListener('change', e => { state.dept = e.target.value; state.depts = []; draw(); });
  content.querySelector('#bw-kind').addEventListener('change', e => { state.kind = e.target.value; draw(); });
  content.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; draw(); }));

  function draw() {
    if (state.tab === 'stock' && !canManage) state.tab = 'home';
    S.save();
    // หัวข้อต่อท้ายด้วยหน่วยงาน: ที่เลือกในตัวกรอง ถ้าไม่ได้เลือกใช้หน่วยงานของบัญชีที่เข้าใช้
    // ผู้ใช้ทั่วไปเลือกหน่วยงานที่จะยืมก่อน
    const picking = !canManage && state.tab === 'home' && !state.dept && !state.depts.length && !state.browseAll && db.items.length > 0;
    // คลังวัสดุมีตัวเลือกหน่วยงานและช่องค้นหาของตัวเอง
    content.querySelector('.bw-filters').hidden = picking || state.tab === 'stock';
    // ผู้ใช้ทั่วไปเปลี่ยนหน่วยงานจากแถบเหนือรายการแทนช่องเลือกเดียว
    content.querySelector('#bw-dept').closest('label').hidden = !canManage && state.tab === 'home';
    const out = db.loans.filter(l => l.state === 'out'); const count = key => out.filter(l => S.status(l).key === key).length;
    const kpi = (cls, ic, label, value, unit, tab, filter) => `<button class="bw-kpi ${cls}" data-go="${tab}" data-filter="${filter}"><i>${icon(ic, 21)}</i><span>${label}<b>${value}<small>${unit}</small></b></span></button>`;
    content.querySelector('#bw-kpis').innerHTML = `<div class="bw-kpis">${kpi('k1', 'package-check', 'พร้อมให้ยืมวันนี้', db.items.filter(i => S.available(i, S.today(), S.today())).length, 'รายการ', 'home', 'free')}${kpi('k3', 'inbox', 'รออนุมัติ', db.loans.filter(l => l.state === 'request').length, 'รายการ', 'loans', 'request')}${kpi('k2', 'package-open', 'กำลังถูกยืม', out.length, 'รายการ', 'loans', 'out')}${kpi('k4', 'triangle-alert', 'เกินกำหนดคืน', count('overdue'), 'รายการ', 'loans', 'overdue')}</div>`;
    content.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.go; if (b.dataset.go === 'home') { state.show = b.dataset.filter; state.browseAll = true; } else { state.loans = b.dataset.filter; state.scope = 'all'; } draw(); }));
    content.querySelectorAll('[data-tab]').forEach(b => { b.classList.toggle('active', b.dataset.tab === state.tab); b.setAttribute('aria-selected', b.dataset.tab === state.tab); });
    ({ loans: drawLoans, home: picking ? drawPicker : drawHome, history: drawHistory, stock: () => drawStock(stockEnv()) })[state.tab]();
    body.querySelectorAll('[data-loan]').forEach(b => b.addEventListener('click', () => openLoan(S.loanOf(b.dataset.loan))));
    body.querySelectorAll('[data-return]').forEach(b => b.addEventListener('click', () => openReturn(S.loanOf(b.dataset.return))));
    renderIcons(); loadThumbs(body);
  }

  const stockEnv = () => ({ body, ctx, S, h, icon, dialog, renderIcons, loadThumbs, toast, redraw: () => renderBorrow(ctx),
    openAdd: dept => openItemForm('supply', dept), cards: list => `<div class="bw-cards">${list.map(i => card(i, stats(i))).join('')}</div>`, bindCards });
  const empty = text => `<div class="bw-empty">${icon('inbox', 26)}<span>${text}</span></div>`;

  // ---------- ใบยืม ----------
  // ไทม์ไลน์ขั้นตอนของใบยืม: ส่งคำขอ → อนุมัติ → รับของ → คืนของ
  function steps(loan) {
    const last = type => loan.events.filter(e => e.type === type).at(-1);
    const approved = last('approve'); const out = last('out') || (approved && !['booked', 'request'].includes(loan.state) ? approved : null);
    const back = last('return'); const stop = loan.state === 'cancelled' ? last('cancel') : null;
    const day = e => e ? S.thStamp(e.at).split(' · ')[0] : '';
    const list = [
      { title: 'ส่งคำขอยืม', who: loan.borrower, when: day(last('book')), done: true },
      { title: 'อนุมัติ', who: approved?.by || loan.owner || 'หน่วยงานเจ้าของ', when: day(approved), done: !!approved || ['out', 'returned'].includes(loan.state) },
      { title: 'รับของ', who: out?.by || '', when: out ? day(out) : `นัด ${S.thDate(loan.start)}`, done: !!out && loan.state !== 'booked' },
      { title: 'คืนของ', who: back?.by || '', when: loan.state === 'returned' ? day(back) : `กำหนด ${S.thDate(S.dueOf(loan))}`, done: loan.state === 'returned' },
    ];
    let now = list.findIndex(x => !x.done);
    if (stop) {
      now = approved ? 2 : 1;
      list[now] = { title: loan.rejected ? 'ไม่อนุมัติ' : 'ยกเลิก', who: stop.by, when: day(stop), stop: true };
      list.slice(now + 1).forEach(x => { x.who = ''; x.when = ''; });
    }
    return `<ol class="bw-steps">${list.map((x, i) => `<li class="${x.stop ? 'stop' : x.done ? 'done' : i === now ? 'now' : ''}"><i>${i + 1}</i><strong>${x.title}</strong><span>${h(x.who)}</span><small>${x.when}</small></li>`).join('')}</ol>`;
  }

  // การ์ดใบยืมแนวนอน: ของและผู้ยืม | ขั้นตอน | กำหนดคืนและปุ่มทำงาน
  // ผู้ยืมแจ้งคืน/ขอขยายเองได้ ส่วนผู้ดูแลเห็นคำขอแล้วกดรับคืนหรืออนุมัติ
  const asBorrower = l => l.state === 'out' && isMine(l) && !canLoan(l);
  // actions = ปุ่มตอบคำขอขยาย วางไว้แถวเดียวกับคำขอ (หน้าต่างใบยืมวางปุ่มไว้ท้ายหน้าต่างแทน)
  // ข้อความเหตุการณ์ขยายวัน เขียนให้อ่านเต็มประโยค: จากวันที่ … เป็นวันที่ … · เนื่องจาก …
  const eventText = e => e.type === 'extend' || e.type === 'ask' ? e.text.replace('คืนจาก ', 'คืนจากวันที่ ').replace(' เป็น ', ' เป็นวันที่ ').replace(' · ', ' · เนื่องจาก ') : e.text;
  const returnNote = l => (l.events.filter(e => e.type === 'notice').at(-1)?.text || '').split(' · ').slice(1).join(' · ');
  // full = หน้าต่างใบยืม แสดงการขยายครั้งล่าสุดที่อนุมัติแล้วด้วย
  function notices(l, actions = '', full = false) {
    if (l.state !== 'out') return '';
    const back = l.return_notice ? `<p class="bw-note back">${icon('bell-ring', 15)}<span>${asBorrower(l) ? 'แจ้งคืนแล้ว รอผู้ดูแลรับของ' : 'ผู้ยืมแจ้งคืนแล้ว'}${returnNote(l) ? ` · หมายเหตุ: ${h(returnNote(l))}` : ''}</span></p>` : '';
    const granted = full && !l.extend_due ? l.events.filter(e => e.type === 'extend').at(-1) : null;
    const done = granted ? `<p class="bw-note more">${icon('calendar-clock', 15)}<span>${h(eventText(granted))}</span></p>` : '';
    const more = l.extend_due ? `<p class="bw-note more">${icon('calendar-clock', 15)}<span>${asBorrower(l) ? 'รออนุมัติ: ' : ''}ขอขยายกำหนดคืนจากวันที่ ${S.thDate(l.due)} เป็นวันที่ <b>${S.thDate(l.extend_due)}</b>${l.extend_reason ? ` · เนื่องจาก ${h(l.extend_reason)}` : ''}</span>${actions ? `<span class="bw-note-act">${actions}</span>` : ''}</p>` : '';
    return back + more + done;
  }
  // บนใบยืมของตัวเองมีปุ่มแจ้งเสมอ แม้เป็นผู้ดูแลหน่วยงานเจ้าของด้วย
  const myOut = l => l.state === 'out' && isMine(l);
  function borrowerButtons(l) {
    return `${l.return_notice ? '' : `<button type="button" class="button ${canLoan(l) ? 'secondary' : 'primary'}" data-notify="${l.id}">${icon('bell-ring', 16)} แจ้งคืน</button>`}${l.extend_due ? '' : `<button type="button" class="button secondary" data-ask="${l.id}">${icon('calendar-clock', 16)} ขอขยายเวลา</button>`}`;
  }
  function answerButtons(l) {
    return l.state === 'out' && canLoan(l) && l.extend_due ? `<button type="button" class="button secondary" data-grant="${l.id}">${icon('check', 16)} อนุมัติขยายวันคืน</button><button type="button" class="button secondary bw-red" data-deny="${l.id}">ไม่อนุมัติขยาย</button>` : '';
  }
  function bindNotices(root, before = () => {}) {
    const on = (key, fn) => root.querySelectorAll(`[data-${key}]`).forEach(b => b.addEventListener('click', () => { before(); fn(S.loanOf(b.dataset[key])); }));
    on('notify', openNotify);
    on('ask', openAsk);
    on('grant', l => run(async () => { await S.actions.extend(l, l.extend_due, l.extend_reason, ctx.userName); return 'อนุมัติขยายเวลาแล้ว'; }));
    on('deny', l => run(async () => { await S.actions.declineExtend(l, ctx.userName); return 'บันทึกว่าไม่อนุมัติการขยาย'; }));
  }
  function openNotify(loan) {
    const d = dialog({ title: 'แจ้งคืนของ', sub: `${loan.no} · กำหนดคืน ${S.thDate(S.dueOf(loan))}`, ic: 'bell-ring', submit: 'แจ้งคืน', small: true, html: '<section class="af-section"><label class="field"><span class="field-label">หมายเหตุ</span><input id="bn-why" maxlength="200" placeholder="เช่น นำไปคืนบ่ายวันนี้ (ไม่ใส่ก็ได้)"></label></section>' });
    d.onSubmit(async () => { await S.actions.notifyReturn(loan, d.$('#bn-why').value.trim(), ctx.userName); d.close(); draw(); toast('แจ้งคืนแล้ว รอผู้ดูแลรับของ'); });
  }
  function openAsk(loan) {
    const base = loan.due > S.today() ? loan.due : S.today(); const min = S.addDays(base, 1);
    const d = dialog({ title: 'ขอขยายเวลายืม', sub: `${loan.no} · กำหนดเดิม ${S.thDate(loan.due)}`, ic: 'calendar-clock', submit: 'ส่งคำขอ', small: true, html: `<section class="af-section"><label class="field"><span class="field-label">ขอคืนวันที่ <b>*</b></span><input type="date" id="ba-due" min="${min}" value="${S.addDays(base, 3)}"></label><label class="field" style="margin-top:12px"><span class="field-label">เหตุผล</span><input id="ba-why" maxlength="200" placeholder="ผู้ดูแลจะเห็นข้อความนี้"></label></section>` });
    d.onSubmit(async () => { const due = d.$('#ba-due').value; if (!due || due < min) throw new Error('เลือกวันที่หลังกำหนดเดิม'); await S.actions.askExtend(loan, due, d.$('#ba-why').value.trim(), ctx.userName); d.close(); draw(); toast('ส่งคำขอขยายเวลาแล้ว'); });
  }
  function loanCard(l) {
    const total = S.span(l.start, S.dueOf(l)); const status = S.status(l); const key = status.key;
    const items = [...l.lines].sort(byCode).map(x => ({ x, item: S.itemOf(x.item) })); const first = items[0];
    const back = l.state === 'returned' ? l.lines.flatMap(x => x.returns.map(r => r.date)).sort().at(-1) : null;
    const [label, date] = back ? ['คืนแล้วเมื่อ', back] : ['กำหนดคืน', S.dueOf(l)];
    const gone = Math.min(100, Math.max(6, S.span(l.start, S.today()) / total * 100));
    return `<article class="bw-lc s-${key}">
      <header><b>${l.no}</b>${pill(l)}</header>
      <div class="bw-lc-who">
        <div class="bw-lc-item"><span class="bw-img" data-th="${h(first.x.item)}">${icon(first.item?.kind === 'supply' ? 'cable' : 'monitor', 30)}</span><div><h4>${h(first.x.name)}</h4><p>${h(first.x.code || '')}</p><em>${first.x.qty} ${h(first.x.unit)}</em>${items.length > 1 ? `<em class="more">และอีก ${items.length - 1} รายการ</em>` : ''}</div></div>
        <div class="bw-lc-user"><i class="bw-avatar">${h(l.borrower.replace(/^(นางสาว|นาง|นาย)\s*/, '').charAt(0))}</i><div><strong>${h(l.borrower)}</strong><small>${h([l.borrower_dept, l.purpose].filter(Boolean).join(' · '))}</small></div></div>
      </div>
      <div class="bw-lc-steps">${steps(l)}</div>
      <aside>
        <div class="bw-lc-due"><small>${label}</small><strong>${S.thDate(date)}</strong><span>ยืม ${S.thDate(l.start)} · ${total} วัน</span>${l.state === 'out' ? `<span class="bw-prog s-${key}"><i style="width:${gone}%"></i></span>` : ''}</div>
      </aside>
      ${notices(l, answerButtons(l))}
      <div class="bw-loan-act"><button class="button secondary" data-loan="${l.id}">ดูรายละเอียด</button>${myOut(l) ? borrowerButtons(l) : ''}${l.state === 'request' && canLoan(l) ? `<button class="button primary" data-ok="${l.id}">${icon('check', 16)} อนุมัติ</button>` : ''}${l.state === 'out' && canLoan(l) ? `<button class="button primary" data-return="${l.id}">${icon('undo-2', 16)} รับคืน</button>` : ''}</div></article>`;
  }

  function drawLoans() {
    const tests = { active: S.isActive, asked: l => l.state === 'out' && Boolean(l.return_notice || l.extend_due), request: l => l.state === 'request', out: l => l.state === 'out', booked: l => l.state === 'booked', soon: l => S.status(l).key === 'soon', overdue: l => S.status(l).key === 'overdue', all: () => true };
    const every = db.loans.filter(l => l.lines.some(x => matchItem(S.itemOf(x.item))) && hit(`${l.no} ${l.borrower} ${l.borrower_dept} ${l.purpose} ${l.lines.map(x => `${x.name} ${x.code}`).join(' ')}`));
    // เลือกก่อนว่าดูทุกใบหรือเฉพาะของตัวเอง แล้วกรองสถานะภายในชุดนั้น
    const base = state.scope === 'mine' ? every.filter(isMine) : every;
    const rows = base.filter(tests[state.loans]).sort((a, b) => S.isActive(b) - S.isActive(a) || a.due.localeCompare(b.due));
    body.innerHTML = `<div class="bw-filterbar"><div class="bw-scope" role="group" aria-label="เลือกรายการ">${[['all', 'ทั้งหมด', every.length], ['mine', 'คำขอของฉัน', every.filter(isMine).length]].map(([k, t, n]) => `<button type="button" data-scope="${k}" class="${k === state.scope ? 'active' : ''}" aria-pressed="${k === state.scope}">${t} <small>${n}</small></button>`).join('')}</div><div class="bw-chips">${[['all', 'ทุกสถานะ'], ['active', 'กำลังดำเนินการ'], ['request', 'รออนุมัติ'], ['booked', 'จองไว้'], ['out', 'กำลังยืม'], ['asked', 'ผู้ยืมแจ้งเข้ามา'], ['soon', 'ใกล้ครบกำหนด'], ['overdue', 'เกินกำหนด']].map(([k, t]) => `<button data-f="${k}" class="${k === state.loans ? 'active' : ''}">${t} <small>${base.filter(tests[k]).length}</small></button>`).join('')}</div></div>
      ${rows.length ? `<div class="bw-loans">${rows.map(loanCard).join('')}</div>` : empty('ไม่มีใบยืมในกลุ่มนี้')}`;
    body.querySelectorAll('[data-ok]').forEach(b => b.addEventListener('click', () => doApprove(S.loanOf(b.dataset.ok))));
    body.querySelectorAll('.bw-lc-item .bw-img').forEach(slot => { slot.classList.add('can-view'); slot.title = 'ดูประวัติการยืม-คืน'; slot.addEventListener('click', () => openItem(S.itemOf(slot.dataset.th))); });
    bindNotices(body);
    body.querySelectorAll('[data-scope]').forEach(b => b.addEventListener('click', () => { state.scope = b.dataset.scope; draw(); }));
    body.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { state.loans = b.dataset.f; draw(); }));
  }

  let busy = false;
  async function run(fn) {
    if (busy) return; busy = true;
    try { const message = await fn(); draw(); if (message) toast(message); } catch (error) { draw(); toast(error.message, true); } finally { busy = false; }
  }
  const doApprove = loan => run(async () => ((await S.actions.approve(loan, ctx.userName)) === 'out' || loan.state === 'out' ? 'อนุมัติและส่งมอบของแล้ว' : 'อนุมัติแล้ว รอส่งมอบในวันยืม'));

  // ---------- หน้าแรก: การ์ดอุปกรณ์ ----------
  // สถิติของแต่ละชิ้น: จำนวนครั้งที่ยืม วันที่ถูกยืมรวม ใบที่ยืมอยู่ และการจองถัดไป
  function stats(item) {
    const t = S.today(); const uses = db.loans.filter(l => l.lines.some(x => x.item === item.id)); const line = l => l.lines.find(x => x.item === item.id);
    const taken = uses.filter(l => l.state === 'out' || l.state === 'returned');
    const days = taken.reduce((n, l) => { const x = line(l); return n + S.span(l.start, S.left(x) ? t : x.returns.at(-1).date); }, 0);
    const now = taken.filter(l => S.left(line(l))).sort((a, b) => a.due.localeCompare(b.due));
    const next = uses.filter(l => l.state === 'booked' || l.state === 'request').sort((a, b) => a.start.localeCompare(b.start))[0];
    return { times: taken.length, days, now, next, free: S.available(item, t, t), late: now.some(l => S.status(l).key === 'overdue') };
  }
  // ครุภัณฑ์แสดงสถานะตามทะเบียน (ถ้ากำลังถูกยืมอยู่ให้ขึ้นว่าอยู่ระหว่างยืม-คืน); วัสดุอุปกรณ์แสดงจำนวนที่ว่าง
  function availability(item, st) {
    const asset = assetOf(item);
    if (!asset) return { cls: st.free ? 'ok' : 'none', label: 'ว่างวันนี้', value: `${st.free}<small>/${item.qty} ${h(item.unit)}</small>` };
    const status = st.now.length ? 'อยู่ระหว่างยืม-คืน' : String(asset.status || '').trim() || 'ไม่ระบุ';
    // ลำดับสำคัญ: "รอแทงจำหน่าย" ต้องตรวจก่อน "แทงจำหน่าย" และ "พร้อมใช้งาน" ก่อน "ใช้งาน"
    const cls = [['lent', /ยืม/], ['repair', /ซ่อม/], ['wait', /รอ.*จำหน่าย/], ['gone', /จำหน่าย/], ['bad', /ชำรุด|สูญหาย/], ['ok', /พร้อมใช้/], ['using', /กำลังใช้/], ['spare', /สำรอง/], ['fine', /ใช้งาน/]].find(([, re]) => re.test(status))?.[0] || '';
    return { cls: `is-status ${cls}`, label: 'สถานะอุปกรณ์', value: h(status) };
  }
  // หน้าแรกของผู้ใช้ทั่วไป: การ์ดหน่วยงานที่มีของให้ยืม
  function drawPicker() {
    const groups = depts.map(name => {
      const items = db.items.filter(i => i.department === name);
      return { name, items, free: items.filter(i => S.available(i, S.today(), S.today())).length, mine: ctx.userDepartments.includes(name) };
    });
    state.picks = state.picks.filter(name => depts.includes(name));
    body.innerHTML = `<div class="bw-choose"><h3>ต้องการยืมจากหน่วยงานไหน</h3><p>เลือกได้มากกว่า 1 หน่วยงาน แล้วกด “ดูอุปกรณ์” เพื่อดูครุภัณฑ์และวัสดุอุปกรณ์ที่ให้ยืม</p>
      <div class="bw-choose-grid">${groups.map(g => `<button type="button" class="bw-dep" data-dep="${h(g.name)}" aria-pressed="${state.picks.includes(g.name)}">
        <span class="bw-dep-photos">${g.items.slice(0, 3).map(i => `<span class="bw-img" data-th="${h(i.id)}">${icon(i.kind === 'asset' ? 'monitor' : 'cable', 26)}</span>`).join('')}</span>
        <span class="bw-dep-name">${icon('building-2', 18)}<strong>${h(g.name)}</strong>${g.mine ? '<em>หน่วยงานของคุณ</em>' : ''}</span>
        <span class="bw-dep-count"><span><b>${g.items.length}</b> รายการ</span><span class="${g.free ? 'ok' : 'none'}"><b>${g.free}</b> ว่างวันนี้</span><i>${icon('check', 17)}</i></span></button>`).join('')}</div>
      <div class="bw-choose-bar"><button type="button" class="button primary" id="bw-go"></button><span id="bw-picked" aria-live="polite"></span></div>
      <button type="button" class="bw-choose-all">${icon('layout-grid', 15)} ดูอุปกรณ์ทุกหน่วยงาน</button></div>`;
    const go = body.querySelector('#bw-go');
    const paint = () => {
      const n = state.picks.length; go.disabled = !n; go.innerHTML = `ดูอุปกรณ์${n ? ` ${db.items.filter(i => state.picks.includes(i.department)).length} รายการ` : ''} ${icon('arrow-right', 16)}`;
      body.querySelector('#bw-picked').textContent = n ? `เลือกแล้ว ${n} หน่วยงาน` : 'ยังไม่ได้เลือกหน่วยงาน'; renderIcons();
    };
    body.querySelectorAll('[data-dep]').forEach(b => b.addEventListener('click', () => {
      const name = b.dataset.dep; const on = !state.picks.includes(name);
      state.picks = on ? [...state.picks, name] : state.picks.filter(x => x !== name); b.setAttribute('aria-pressed', on); paint();
    }));
    go.addEventListener('click', () => { state.depts = [...state.picks]; state.show = 'all'; state.more = 24; renderBorrow(ctx); });
    paint();
    body.querySelector('.bw-choose-all').addEventListener('click', () => { state.browseAll = true; draw(); });
  }
  function drawHome() {
    const tests = { all: () => true, free: x => x.st.free > 0, out: x => x.st.now.length > 0, late: x => x.st.late };
    const base = db.items.filter(matchItem).sort(byCode).map(i => ({ i, st: stats(i) })).filter(({ i, st }) => hit(`${i.name} ${i.code} ${i.department} ${st.now.map(l => `${l.borrower} ${l.no}`).join(' ')}`));
    const rows = base.filter(tests[state.show]);
    body.innerHTML = `<div class="bw-chips">${[['all', 'ทั้งหมด'], ['free', 'ว่างวันนี้'], ['out', 'กำลังถูกยืม'], ['late', 'เกินกำหนด']].map(([k, t]) => `<button data-show="${k}" class="${k === state.show ? 'active' : ''}">${t} <small>${base.filter(tests[k]).length}</small></button>`).join('')}</div>
      ${rows.length ? `${cardGroups(rows)}${rows.length > state.more ? `<button class="button secondary bw-more" id="bw-more">แสดงเพิ่ม (เหลือ ${rows.length - state.more} รายการ)</button>` : ''}` : empty(db.items.length ? 'ไม่พบอุปกรณ์ที่ตรงกับตัวกรอง' : 'ยังไม่มีของที่ให้ยืม')}`;
    if (!canManage && db.items.length) {
      const names = state.depts.length ? state.depts : [state.dept || 'ทุกหน่วยงาน'];
      body.insertAdjacentHTML('afterbegin', `<div class="bw-back-bar"><button type="button" class="button secondary">${icon('arrow-left', 16)} เปลี่ยนหน่วยงาน</button>${names.map(x => `<strong>${h(x)}</strong>`).join('')}</div>`);
      body.querySelector('.bw-back-bar button').addEventListener('click', () => { state.dept = ''; state.depts = []; state.browseAll = false; state.q = ''; state.kind = ''; renderBorrow(ctx); });
    }
    bindCards();
  }
  // ปุ่มบนการ์ด ใช้ร่วมกันระหว่างแท็บอุปกรณ์กับคลังวัสดุ
  function bindCards() {
    const on = (key, fn) => body.querySelectorAll(`[data-${key}]`).forEach(b => b.addEventListener('click', () => fn(S.itemOf(b.dataset[key]))));
    body.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => { state.show = b.dataset.show; state.more = 24; draw(); }));
    body.querySelector('#bw-more')?.addEventListener('click', () => { state.more += 24; draw(); });
    on('hist', i => openItem(i)); on('borrow', i => openLoanForm({ item: i.id }));
    body.querySelectorAll('[data-more]').forEach(b => b.addEventListener('click', () => {
      const open = b.closest('.bw-card').classList.toggle('open'); state.open[open ? 'add' : 'delete'](b.dataset.more);
      b.setAttribute('aria-expanded', open); b.querySelector('span').textContent = open ? 'ซ่อนรายละเอียด' : 'แสดงรายละเอียด';
    }));
    bindNotices(body);
    on('next', i => openLoanForm({ item: i.id, start: nextFree(i) }));
    on('fix', i => run(async () => { await S.actions.fix(i); return `${i.name} พร้อมให้ยืมแล้ว`; }));
    on('photo', changePhoto);
    bindView(body);
    body.querySelectorAll('.bw-photo .bw-img').forEach(slot => { slot.classList.add('can-view'); slot.title = 'ดูประวัติการยืม-คืน'; slot.addEventListener('click', () => openItem(S.itemOf(slot.dataset.th))); });
    on('drop', i => {
      if (db.loans.some(l => S.isActive(l) && l.lines.some(x => x.item === i.id && S.left(x)))) return toast('ยังมีใบยืมหรือการจองค้างอยู่ จึงเลิกให้ยืมไม่ได้', true);
      const d = dialog({ title: 'เลิกให้ยืมรายการนี้?', sub: i.name, ic: 'trash-2', html: '<p class="bw-plain">รายการนี้จะไม่แสดงให้เลือกยืมอีก แต่ประวัติการยืมและข้อมูลในทะเบียนครุภัณฑ์ยังอยู่ครบ</p>', submit: 'เลิกให้ยืม', small: true });
      d.onSubmit(async () => { await S.actions.unlist(i); d.close(); renderBorrow(ctx); });
    });
  }
  // ผู้ใช้ทั่วไปที่ดูหลายหน่วยงานพร้อมกัน ให้แยกการ์ดเป็นกลุ่มตามหน่วยงาน
  function cardGroups(rows) {
    const grid = list => `<div class="bw-cards">${list.map(({ i, st }) => card(i, st)).join('')}</div>`;
    if (canManage || state.depts.length === 1 || state.dept) return grid(rows.slice(0, state.more));
    const shown = [...rows].sort((a, b) => a.i.department.localeCompare(b.i.department, 'th')).slice(0, state.more);
    return [...new Set(shown.map(x => x.i.department))].map(name => `<h3 class="bw-dgroup">${icon('building-2', 17)} ${h(name)} <small>${rows.filter(x => x.i.department === name).length} รายการ</small></h3>${grid(shown.filter(x => x.i.department === name))}`).join('');
  }
  // กล่องบอกว่าตอนนี้ของอยู่กับใคร หรือใครรออยู่
  function holder(st) {
    const l = st.now[0]; const n = l || st.next;
    if (!n) return `<div class="bw-hold free">${icon('circle-check', 20)}<div><strong>${st.free ? 'พร้อมให้ยืม' : 'งดให้ยืม'}</strong><small>ไม่มีผู้ยืมหรือจองอยู่</small></div></div>`;
    const status = S.status(n); const total = S.span(n.start, S.dueOf(n));
    const kind = l ? status.key : n.state === 'request' ? 'request' : 'booked';
    const head = l ? 'ผู้ยืมอยู่ตอนนี้' : n.state === 'request' ? 'มีคำขอยืม' : 'จองถัดไป';
    return `<button type="button" class="bw-hold s-${kind}" data-loan="${n.id}" title="ดูใบยืม ${h(n.no)}">
      <span class="bw-hold-top"><i class="bw-avatar">${h(n.borrower.replace(/^(นางสาว|นาง|นาย)\s*/, '').charAt(0))}</i><span><small>${head}${st.now.length > 1 ? ` (${st.now.length} ราย)` : ''}<em class="bw-pill s-${kind}">${status.label}</em></small><strong>${h(n.borrower)}</strong></span></span>
      ${l ? `<span class="bw-prog s-${status.key}"><i style="width:${Math.max(6, Math.min(100, S.span(l.start, S.today()) / total * 100))}%"></i></span>` : ''}
      <span class="bw-hold-dates"><span>${l ? 'ยืม' : 'วันยืม'} ${S.thDate(n.start)}</span><span>คืน ${S.thDate(S.dueOf(n))}</span></span></button>`;
  }
  // ปุ่มท้ายการ์ด: ของว่าง = ยืม, ไม่ว่าง = จองต่อ และผู้ดูแลหน่วยงานเจ้าของกดรับคืนได้จากการ์ดเลย
  function mainActions(i, st) {
    if (st.free) return `<button class="go" data-borrow="${h(i.id)}">${icon('plus', 16)} ยืม</button>`;
    if (!S.usable(i)) return `<button class="off" disabled>${icon('ban', 16)} งดให้ยืม</button>`;
    const out = st.now[0]; const back = out && canLoan(out);
    const own = st.now.find(asBorrower);
    if (own) return own.return_notice && own.extend_due ? `<button class="off" disabled>${icon('clock', 16)} รอผู้ดูแล</button>` : `${own.extend_due ? '' : `<button class="next" data-ask="${own.id}">${icon('calendar-clock', 16)} ขอขยาย</button>`}${own.return_notice ? `<button class="off" disabled>${icon('bell-ring', 16)} แจ้งคืนแล้ว</button>` : `<button class="back" data-notify="${own.id}">${icon('bell-ring', 16)} แจ้งคืน</button>`}`;
    return `<button class="next" data-next="${h(i.id)}" title="ยืมต่อในวันที่ของว่าง">${icon('calendar-plus', 16)} จองต่อ</button>${back ? `<button class="back" data-return="${out.id}">${icon('undo-2', 16)} รับคืน</button>` : ''}`;
  }
  // วันแรกนับจากพรุ่งนี้ที่ของชิ้นนี้ว่าง
  function nextFree(item) {
    let day = S.addDays(S.today(), 1);
    for (let n = 0; n < 366 && !S.available(item, day, day); n++) day = S.addDays(day, 1);
    return day;
  }
  // บรรทัดสรุปของการ์ดแบบย่อ: สถานะ และใครถือของอยู่ (หรือใครรออยู่)
  function summary(i, st, now) {
    const l = st.now[0]; const n = l || st.next;
    const status = assetOf(i) ? `<span class="bw-sum-state ${now.cls}">${now.value}</span>` : `<span class="bw-sum-state ${now.cls}">ว่าง ${now.value}</span>`;
    const who = n ? `<button type="button" class="bw-sum-who" data-loan="${n.id}" title="ดูใบยืม ${h(n.no)}">${icon('user-round', 13)}<span>${h(n.borrower)}</span><b>${l ? 'คืน' : 'ยืม'} ${S.thDate(l ? S.dueOf(n) : n.start)}</b></button>` : `<p class="bw-sum-who free">${icon('circle-check', 13)}<span>${st.free ? 'ไม่มีผู้ยืมหรือจองอยู่' : 'งดให้ยืม'}</span></p>`;
    return `<div class="bw-brief">${status}${who}</div>`;
  }
  function card(i, st) {
    const badge = st.late ? ['overdue', 'เกินกำหนดคืน'] : st.now.some(S.asking) ? ['asked', 'ขอขยายวันคืน'] : st.free ? ['returned', i.kind === 'supply' ? `ว่าง ${st.free} ${i.unit}` : 'ว่าง'] : st.now.length ? ['out', 'กำลังถูกยืม'] : st.next && S.usable(i) ? ['request', st.next.state === 'request' ? 'มีคำขอยืม' : 'มีผู้จอง'] : ['cancelled', 'งดให้ยืม'];
    const now = availability(i, st);
    const open = state.open.has(i.id);
    return `<article class="bw-card${open ? ' open' : ''}"><div class="bw-photo"><span class="bw-img" data-th="${h(i.id)}">${icon(i.kind === 'asset' ? 'monitor' : 'cable', 46)}</span><span class="bw-pill s-${badge[0]}">${h(badge[1])}</span>${canItem(i) ? `<button class="bw-drop" data-drop="${h(i.id)}" title="เลิกให้ยืม" aria-label="เลิกให้ยืม ${h(i.name)}">${icon('trash-2', 15)}</button>` : ''}${i.kind === 'supply' && canItem(i) ? `<button class="bw-cam" data-photo="${h(i.id)}">${icon('camera', 15)} ${i.photo ? 'เปลี่ยนรูป' : 'เพิ่มรูป'}</button>` : ''}</div>
      <button type="button" class="bw-more-info" data-more="${h(i.id)}" aria-expanded="${open}"><span>${open ? 'ซ่อนรายละเอียด' : 'แสดงรายละเอียด'}</span>${icon('chevron-down', 15)}</button>
      <div class="bw-card-main"><div class="bw-title"><div><h4>${h(i.name)}</h4><p>${h(i.code || i.department)}</p></div>${assetOf(i) ? `<button class="bw-view" data-view="${h(assetOf(i).id)}" title="ดูข้อมูลครุภัณฑ์" aria-label="ดูข้อมูลครุภัณฑ์">${icon('eye', 16)}<span>ดูข้อมูล</span></button>` : ''}</div>
        ${summary(i, st, now)}<div class="bw-extra">${i.code ? `<p class="bw-owner">${icon('building-2', 14)}<span>${h(i.department)}</span></p>` : ''}
        <dl class="bw-stats"><div class="${now.cls}"><dt>${now.label}</dt><dd>${now.value}</dd></div><div><dt>ยืมแล้ว</dt><dd>${st.times}<small> ครั้ง</small></dd></div><div><dt>รวมเวลา</dt><dd>${st.days}<small> วัน</small></dd></div></dl>
        ${holder(st)}${i.broken ? `<div class="bw-broken">${icon('wrench', 15)} ชำรุด ${i.broken} ${h(i.unit)}${canItem(i) ? `<button data-fix="${h(i.id)}">ซ่อมแล้ว</button>` : ''}</div>` : ''}</div></div>
      <div class="bw-card-act"><button data-hist="${h(i.id)}">${icon('history', 16)} ประวัติ</button>${mainActions(i, st)}</div>${state.tab === 'stock' && canItem(i) ? `<div class="bw-card-act ds-manage"><button data-adjust="${h(i.id)}">${icon('arrow-down-up', 15)} รับเข้า / ตัดออก</button><button data-edit="${h(i.id)}">${icon('pencil', 15)} แก้ไข</button></div>` : ''}</article>`;
  }

  // ปฏิทินรายเดือนของของชิ้นเดียว: สีบอกสถานะ รายชื่อผู้ยืมอยู่ใต้ปฏิทิน
  function calendar(item, month) {
    const today = S.today(); const [y, m] = month.split('-').map(Number);
    const first = `${month}-01`; const count = new Date(Date.UTC(y, m, 0)).getUTCDate(); const last = S.addDays(first, count - 1);
    const rank = { overdue: 0, asked: 0.5, soon: 1, out: 2, booked: 3, request: 4, returned: 5 };
    const spans = db.loans.filter(l => l.state !== 'cancelled').flatMap(l => {
      const x = l.lines.find(x => x.item === item.id); if (!x) return [];
      const end = S.left(x) ? S.endOf(l) : x.returns.at(-1).date; const status = S.left(x) ? S.status(l) : { key: 'returned', label: 'คืนแล้ว' };
      return [{ l, x, from: l.start, to: end < l.start ? l.start : end, status }];
    }).filter(v => v.from <= last && v.to >= first).sort((a, b) => rank[a.status.key] - rank[b.status.key] || a.from.localeCompare(b.from));
    const cells = Array.from({ length: count }, (_, i) => {
      const day = S.addDays(first, i); const here = spans.filter(v => v.from <= day && v.to >= day); const v = here[0];
      const used = here.filter(v => v.status.key !== 'returned').reduce((n, v) => n + S.left(v.x), 0);
      const cls = [v ? `busy s-${v.status.key}` : '', v && (day === v.from) ? 'from' : '', v && (day === v.to) ? 'to' : '', day === today ? 'today' : '', day < today ? 'past' : ''].join(' ');
      const inner = `<b>${i + 1}</b>${item.qty > 1 && used ? `<small>${used}/${item.qty}</small>` : here.length > 1 ? `<small>${here.length} ใบ</small>` : ''}`;
      return v ? `<button type="button" class="bw-day ${cls}" data-loan="${v.l.id}" title="${h(v.l.borrower)} · ${period(v.l)}">${inner}</button>` : `<span class="bw-day ${cls}">${inner}</span>`;
    }).join('');
    const names = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    return `<div class="bw-line-head"><h3 class="bw-h3">ปฏิทินการยืม</h3><div class="bw-move"><button type="button" data-month="-1" aria-label="เดือนก่อน">${icon('chevron-left', 18)}</button><button type="button" data-month="0">วันนี้</button><button type="button" data-month="1" aria-label="เดือนถัดไป">${icon('chevron-right', 18)}</button></div></div>
      <div class="bw-cal"><p class="bw-cal-month">${names[m - 1]} ${y + 543}</p><div class="bw-week">${['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map(w => `<span>${w}</span>`).join('')}</div><div class="bw-days">${'<span></span>'.repeat(new Date(`${first}T00:00:00Z`).getUTCDay())}${cells}</div>
        <div class="bw-legend">${[['out', 'กำลังยืม'], ['soon', 'ใกล้ครบกำหนด'], ['overdue', 'เกินกำหนด'], ['asked', 'ขอขยายวันคืน'], ['booked', 'จองไว้'], ['request', 'รออนุมัติ'], ['returned', 'คืนแล้ว']].map(([k, t]) => `<span class="s-${k}"><i></i>${t}</span>`).join('')}</div></div>`;
  }

  // หน้าต่างของอุปกรณ์หนึ่งชิ้น: ปฏิทินการยืม + ประวัติยืม-คืน
  function openItem(item) {
    const st = stats(item); const now = availability(item, st); let month = S.today().slice(0, 7);
    const past = db.loans.filter(l => l.state !== 'cancelled' && l.lines.some(x => x.item === item.id)).sort((a, b) => b.start.localeCompare(a.start)).map(l => ({ l, x: l.lines.find(x => x.item === item.id) }));
    const d = dialog({ title: item.name, sub: [item.code, item.department].filter(Boolean).join(' · '), ic: 'package-open', html: `<section class="af-section bw-item-top"><span class="bw-img" data-th="${h(item.id)}">${icon(item.kind === 'asset' ? 'monitor' : 'cable', 34)}</span><dl><div><dt>ยืมแล้ว</dt><dd>${st.times}<small> ครั้ง</small></dd></div><div><dt>รวมเวลา</dt><dd>${st.days}<small> วัน</small></dd></div><div class="${now.cls}"><dt>${now.label}</dt><dd>${now.value}</dd></div></dl>${assetOf(item) ? `<button type="button" class="bw-view" data-view="${h(assetOf(item).id)}">${icon('eye', 15)}<span>ดูข้อมูลครุภัณฑ์</span></button>` : ''}</section>
      ${moveLog({ S, h, icon }, item)}
      <section class="af-section" id="bo-line"></section>
      <section class="af-section" id="bo-hist"><h3 class="bw-h3">ประวัติยืม-คืน ${past.length} ครั้ง</h3>${past.length ? `<ol class="bw-past">${past.map(r => { const out = S.left(r.x); return `<li><button type="button" data-loan="${r.l.id}"><span><strong>${h(r.l.borrower)}</strong><small>${h([r.l.borrower_dept, r.l.purpose].filter(Boolean).join(' · '))}</small></span><span><b>${period(r.l)}</b><small>${S.span(r.l.start, S.dueOf(r.l))} วัน${item.kind === 'supply' ? ` · ${r.x.qty} ${h(item.unit)}` : ''}${out ? '' : ` · คืนจริง ${S.thDate(r.x.returns.at(-1).date)}`}</small></span><span class="bw-pill s-${out ? S.status(r.l).key : result(r).startsWith('คืนช้า') ? 'soon' : 'returned'}">${result(r)}</span></button></li>`; }).join('')}</ol>` : empty('ยังไม่เคยถูกยืม')}</section>` });
    const go = root => root.querySelectorAll('[data-loan]').forEach(b => b.addEventListener('click', () => { d.close(); openLoan(S.loanOf(b.dataset.loan)); }));
    const shots = photosOf(item.photo);
    if (shots.length > 1) {
      const top = d.$('.bw-item-top'); top.insertAdjacentHTML('afterend', `<div class="bw-gallery">${shots.map((x, i) => `<button type="button" class="${i ? '' : 'on'}" aria-label="ดูรูปที่ ${i + 1}"><img src="${h(x)}" alt=""></button>`).join('')}</div>`);
      d.$$('.bw-gallery button').forEach((b, i) => b.addEventListener('click', () => { const big = top.querySelector('.bw-img img'); if (big) big.src = shots[i]; d.$$('.bw-gallery button').forEach(x => x.classList.toggle('on', x === b)); }));
    }
    const paint = () => {
      const box = d.$('#bo-line');
      box.innerHTML = calendar(item, month);
      box.querySelectorAll('[data-month]').forEach(el => el.addEventListener('click', () => {
        const step = +el.dataset.month; const [y, m] = month.split('-').map(Number);
        month = step ? new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 7) : S.today().slice(0, 7); paint();
      }));
      go(box); renderIcons();
    };
    paint(); go(d.$('#bo-hist')); loadThumbs(d.modal); bindView(d.modal);
  }

  // ---------- ประวัติ ----------
  function historyRows() {
    return db.loans.flatMap(l => l.lines.map(x => ({ l, x, i: S.itemOf(x.item) }))).filter(({ l, x, i }) => matchItem(i) && hit(`${x.name} ${x.code} ${l.borrower} ${l.no} ${l.purpose}`)).sort((a, b) => b.l.start.localeCompare(a.l.start) || byCode(a.x, b.x));
  }
  function approval(l) { return l.events.filter(e => e.type === 'approve' || (l.rejected && e.type === 'cancel')).at(-1); }
  function result({ l, x }) {
    if (S.left(x)) return S.status(l).label;
    const late = S.toDay(x.returns.at(-1).date) - S.toDay(l.due); return late > 0 ? `คืนช้า ${late} วัน` : 'คืนตรงเวลา';
  }
  const condition = x => { const bad = x.returns.filter(r => r.cond !== 'ปกติ'); return !x.returns.length ? '–' : bad.length ? bad.map(r => `${r.cond} ${r.qty}`).join(', ') : 'ปกติ'; };
  function drawHistory() {
    const rows = historyRows();
    const owners = [...new Set(db.loans.map(l => l.owner))].sort((a, b) => a.localeCompare(b, 'th'));
    const count = (owner, test) => db.loans.filter(l => l.owner === owner && test(l)).length;
    const summary = owners.length ? `<div class="bw-depts">${owners.map(o => `<button type="button" data-owner="${h(o)}" class="${state.dept === o ? 'active' : ''}"><strong>${h(o)}</strong><span>ใบยืม <b>${count(o, () => true)}</b></span><span>รออนุมัติ <b>${count(o, l => l.state === 'request')}</b></span><span>ค้างคืน <b>${count(o, l => l.state === 'out' || l.state === 'booked')}</b></span><span>คืนแล้ว <b>${count(o, l => l.state === 'returned')}</b></span></button>`).join('')}</div>` : '';
    body.innerHTML = `${summary}<div class="bw-hist-bar"><span>พบ <b>${rows.length}</b> รายการ</span><button class="button secondary" id="bw-csv">${icon('download', 16)} ส่งออก CSV</button></div>${rows.length ? `<div class="bw-table-wrap"><table class="bw-table"><thead><tr><th>เลขใบยืม</th><th>รายการ</th><th>จำนวน</th><th>ผู้ยืม</th><th>ผู้อนุมัติ</th><th>วันยืม</th><th>กำหนดคืน</th><th>คืนจริง</th><th>ผล</th><th>สภาพ</th></tr></thead><tbody>${rows.map(r => `<tr><td data-l="เลขใบยืม"><button class="bw-link" data-loan="${r.l.id}">${r.l.no}</button></td><td data-l="รายการ">${h(r.x.name)}</td><td data-l="จำนวน" class="num">${r.x.qty} ${h(r.x.unit)}</td><td data-l="ผู้ยืม">${h(r.l.borrower)}</td><td data-l="ผู้อนุมัติ">${h(approval(r.l)?.by || '–')}</td><td data-l="วันยืม" class="nw">${S.thDate(r.l.start)}</td><td data-l="กำหนดคืน" class="nw">${S.thDate(S.dueOf(r.l))}</td><td data-l="คืนจริง" class="nw">${r.x.returns.length ? S.thDate(r.x.returns.at(-1).date) : '–'}</td><td data-l="ผล"><span class="bw-pill s-${S.left(r.x) ? S.status(r.l).key : result(r).startsWith('คืนช้า') ? 'soon' : 'returned'}">${result(r)}</span></td><td data-l="สภาพ">${condition(r.x)}</td></tr>`).join('')}</tbody></table></div>` : empty('ยังไม่มีประวัติที่ตรงกับตัวกรอง')}`;
    body.querySelectorAll('[data-owner]').forEach(b => b.addEventListener('click', () => {
      state.dept = state.dept === b.dataset.owner ? '' : b.dataset.owner; renderBorrow(ctx);
    }));
    body.querySelector('#bw-csv').addEventListener('click', () => {
      const cell = v => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`; };
      const csv = '\ufeff' + [['เลขใบยืม', 'รายการ', 'เลขครุภัณฑ์', 'จำนวน', 'หน่วย', 'ผู้ยืม', 'หน่วยงานผู้ยืม', 'หน่วยงานเจ้าของ', 'ผู้อนุมัติ/ไม่อนุมัติ', 'วันที่อนุมัติ', 'วัตถุประสงค์', 'วันยืม', 'กำหนดคืน', 'คืนจริง', 'ผล', 'สภาพ'], ...rows.map(r => [r.l.no, r.x.name, r.x.code, r.x.qty, r.x.unit, r.l.borrower, r.l.borrower_dept, r.l.owner, approval(r.l)?.by || '', approval(r.l) ? S.thStamp(approval(r.l).at) : '', r.l.purpose, S.thDate(r.l.start), S.thDate(S.dueOf(r.l)), r.x.returns.length ? S.thDate(r.x.returns.at(-1).date) : '', result(r), condition(r.x)])].map(r => r.map(cell).join(',')).join('\r\n');
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `CKR-borrow-history-${S.today()}.csv` }); a.click(); URL.revokeObjectURL(a.href);
    });
  }

  // ---------- หน้าต่าง ----------
  function dialog({ title, sub = '', ic, html, submit, foot = '', small }) {
    const modal = document.createElement('div'); modal.className = 'modal-backdrop';
    modal.innerHTML = `<section class="asset-modal af bw-dialog ${small ? 'bw-small' : ''}" role="dialog" aria-modal="true" aria-label="${h(title)}"><header class="af-head"><div class="af-head-icon">${icon(ic, 22)}</div><div class="af-head-text"><h2>${h(title)}</h2><p>${h(sub)}</p></div><button type="button" class="af-close" data-close aria-label="ปิด">×</button></header><form class="af-form" novalidate><div class="af-body">${html}</div><div class="modal-actions af-foot">${foot}<button type="button" class="button secondary" data-close>${submit ? 'ยกเลิก' : 'ปิด'}</button>${submit ? `<button class="button primary" type="submit">${submit}</button>` : ''}</div></form></section>`;
    document.body.append(modal); prettySelects(modal); renderIcons();
    const onKey = e => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal-backdrop')].at(-1) === modal) close(); };
    const close = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
    document.addEventListener('keydown', onKey); modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    modal.querySelector('form').addEventListener('submit', e => e.preventDefault());
    return { modal, close, $: s => modal.querySelector(s), $$: s => [...modal.querySelectorAll(s)], onSubmit: fn => modal.querySelector('form').addEventListener('submit', async () => {
      const button = modal.querySelector('[type=submit]'); if (button.disabled) return; button.disabled = true;
      try { await fn(); } catch (error) { toast(error.message, true); } finally { button.disabled = false; }
    }) };
  }
  function openLoanForm({ start = S.today(), item } = {}) {
    const cart = new Map(item ? [[item, 1]] : []); let q = '';
    const mine = db.items; const owners = [...new Set(mine.map(i => i.department))].sort((a, b) => a.localeCompare(b, 'th'));
    const several = !canManage && state.depts.length > 1;
    let owner = several ? '' : item ? S.itemOf(item).department : owners.length === 1 ? owners[0] : owners.includes(state.dept) ? state.dept : !canManage && state.depts.length === 1 && owners.includes(state.depts[0]) ? state.depts[0] : ''; let due = S.addDays(start, 2);
    // ผู้ดูแลระบบสูงสุดเลือกผู้ยืมและบันทึกย้อนหลังได้
    const record = ctx.canRecord; let people = []; let mode = 'request'; let returned = ''; let typedReturn = false;
    const ownDept = ctx.userDepartments[0] || '';
    const whoField = record
      ? `<div class="field"><span class="field-label">ผู้ยืม <b>*</b></span><select id="bf-who" aria-label="ผู้ยืม" data-find="พิมพ์ชื่อหรือหน่วยงานเพื่อค้นหา" data-add="ใช้ชื่อ"><option selected>${h(ctx.userName)}</option></select><small>รายชื่อจาก “หน่วยงานและผู้รับผิดชอบ” หรือพิมพ์ชื่อใหม่แล้วกด “ใช้ชื่อ”</small></div>`
      : `<div class="field"><span class="field-label">ผู้ยืม</span><div class="bw-me">${icon('user-round', 17)} <b>${h(ctx.userName)}</b></div>${ctx.hasFullName ? '' : '<small>ใส่ชื่อ-นามสกุลจริงได้ที่ “ข้อมูลของฉัน” มุมขวาบน</small>'}</div>`;
    const deptSelect = list => `<label class="field"><span class="field-label">หน่วยงานผู้ยืม <b>*</b></span><select id="bf-dept">${list}</select></label>`;
    const deptField = record
      ? deptSelect(`<option value="">เลือกหน่วยงาน</option>${[...new Set([...ctx.allDepartments, ...ctx.userDepartments])].map(x => `<option ${x === ownDept ? 'selected' : ''}>${h(x)}</option>`).join('')}`)
      : ctx.userDepartments.length > 1 ? deptSelect(ctx.userDepartments.map(x => `<option>${h(x)}</option>`).join(''))
        : `<div class="field"><span class="field-label">หน่วยงานผู้ยืม</span><div class="bw-me ${ownDept ? '' : 'missing'}">${icon('building-2', 17)} <b>${h(ownDept || 'บัญชีนี้ยังไม่ได้กำหนดหน่วยงาน')}</b></div>${ownDept ? '' : '<small>ให้ผู้ดูแลระบบกำหนดที่เมนู “จัดการผู้ใช้งาน”</small>'}</div>`;
    // ของที่คืนแล้วเป็นประวัติจึงเลือกได้เสมอ ส่วนของที่ยังไม่คืนต้องว่างมาถึงวันนี้
    const freeOf = i => mode === 'returned' ? i.qty : S.available(i, start, mode === 'out' && due < S.today() ? S.today() : due);
    function busyTag(item) {
      const rank = { out: 0, booked: 1, request: 2 };
      const l = db.loans.filter(x => S.isActive(x) && x.start <= due && S.endOf(x) >= start && x.lines.some(y => y.item === item.id && S.left(y)))
        .sort((a, b) => rank[a.state] - rank[b.state] || a.start.localeCompare(b.start))[0];
      if (!l) return `<span class="bw-busy"><em class="bw-pill s-cancelled">งดให้ยืม</em></span>`;
      const status = S.status(l);
      return `<span class="bw-busy"><em class="bw-pill s-${status.key}">${status.label}</em><small>${h(l.borrower)} · คืน ${S.thDate(S.dueOf(l))}</small></span>`;
    }
    const d = dialog({ title: 'บันทึกการยืม', sub: 'เลือกได้หลายรายการ แล้วส่งให้หน่วยงานเจ้าของอนุมัติ', ic: 'package-open', submit: 'ส่งคำขอยืม', html:
      `<section class="af-section bw-simple"><div class="bw-when"><label class="field"><span class="field-label">วันที่ยืม <b>*</b></span><input type="date" id="bf-start"></label><label class="field"><span class="field-label">วันที่คืน <b>*</b></span><input type="date" id="bf-due"></label><label class="field"><span class="field-label">จำนวนวัน</span><input type="number" id="bf-days" min="1" max="366"></label></div><p class="bw-range" id="bf-range"></p>
        <div class="bw-pickers"><label class="field"><span class="field-label">หน่วยงานเจ้าของ</span><select id="bf-owner"><option value="">ทุกหน่วยงาน</option>${owners.map(o => `<option ${o === owner ? 'selected' : ''}>${h(o)}</option>`).join('')}</select></label><label class="field"><span class="field-label">ค้นหาของที่ยืม</span><input id="bf-q" type="text" placeholder="ชื่อหรือเลขครุภัณฑ์"></label></div>
        <div id="bf-items"></div><div id="bf-cart"></div>${record ? '<div id="bf-record" class="bw-record" hidden></div>' : ''}
        <div class="bw-pickers">${whoField}${deptField}</div></section>` });
    const paintDates = () => { d.$('#bf-start').value = start; d.$('#bf-due').value = due; d.$('#bf-days').value = S.span(start, due); d.$('#bf-range').textContent = `${S.thDate(start)} ถึง ${S.thDate(due)}`; paintMode(); paintItems(); };
    // วันยืมก่อนวันนี้ต้องเป็นของที่ยืมไปแล้ว วันนี้เลือกได้ว่าจะขออนุมัติหรือบันทึกเลย
    function paintMode() {
      if (!record) return;
      const now = S.today();
      const choices = start > now ? [['request', 'ส่งคำขอรออนุมัติ']] : [...(start === now ? [['request', 'ส่งคำขอรออนุมัติ']] : []), ['out', 'ยังไม่คืน'], ['returned', 'คืนแล้ว']];
      if (!choices.some(([k]) => k === mode)) mode = start < now ? 'returned' : 'request';
      if (mode === 'returned' && (!typedReturn || returned < start || returned > now)) returned = due < now ? due : now;
      const box = d.$('#bf-record'); box.hidden = choices.length < 2;
      box.innerHTML = `<div class="field"><span class="field-label">บันทึกเป็น</span><div class="bw-seg">${choices.map(([k, t]) => `<button type="button" data-mode="${k}" class="${k === mode ? 'active' : ''}" aria-pressed="${k === mode}">${t}</button>`).join('')}</div></div>${mode === 'returned' ? `<label class="field"><span class="field-label">วันที่คืนจริง <b>*</b></span><input type="date" id="bf-returned" min="${start}" max="${now}" value="${returned}"></label>` : ''}`;
      box.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; paintMode(); paintItems(); }));
      box.querySelector('#bf-returned')?.addEventListener('change', e => { returned = e.target.value; typedReturn = true; });
      d.$('[type=submit]').textContent = mode === 'request' ? 'ส่งคำขอยืม' : 'บันทึกข้อมูลการยืม';
    }
    function paintItems() {
      const chosen = db.items.filter(i => cart.has(i.id)).sort(byCode); const box = d.$('#bf-items'); const top = box.querySelector('.bw-pick')?.scrollTop || 0;
      const from = [...new Set(chosen.map(i => i.department))];
      const tag = i => `<span class="${cart.get(i.id) > freeOf(i) ? 'over' : ''}">${h(i.name)}${i.kind === 'supply' ? ` × ${cart.get(i.id)}` : ''}<button type="button" data-x="${h(i.id)}" aria-label="นำ ${h(i.name)} ออก">${icon('x', 14)}</button></span>`;
      d.$('#bf-cart').innerHTML = chosen.length ? `<div class="bw-cart"><b>เลือกแล้ว ${chosen.length} รายการ${from.length > 1 ? ` จาก ${from.length} หน่วยงาน` : ''}</b>${from.length > 1 ? `${from.map(name => `<div class="bw-cart-dep"><small>${h(name)}</small>${chosen.filter(i => i.department === name).map(tag).join('')}</div>`).join('')}<p class="bw-split">${icon('split', 15)} ระบบจะส่งคำขอแยกเป็น ${from.length} ใบ ให้แต่ละหน่วยงานอนุมัติของตัวเอง</p>` : chosen.map(tag).join('')}</div>` : '';
      d.$$('[data-x]').forEach(b => b.addEventListener('click', () => { cart.delete(b.dataset.x); paintItems(); }));
      paintList(box, top);
      renderIcons(); loadThumbs(box);
    }
    function paintList(box, top) {
      const list = mine.filter(i => !owner || i.department === owner).filter(i => !q || `${i.name} ${i.code} ${i.department}`.toLocaleLowerCase().includes(q));
      const first = i => state.depts.includes(i.department) ? 0 : 1;
      list.sort((a, b) => first(a) - first(b) || a.department.localeCompare(b.department, 'th') || byCode(a, b));
      const grouped = new Set(list.map(i => i.department)).size > 1;
      box.innerHTML = `<div class="bw-pick">${list.map((i, at) => { const head = grouped && list[at - 1]?.department !== i.department ? `<div class="bw-opt-head">${h(i.department)}</div>` : ''; const free = freeOf(i); const n = cart.get(i.id); const over = n > free;
        return `${head}<div class="bw-opt ${n ? 'on' : ''} ${over ? 'over' : ''} ${!free && !n ? 'none' : ''}"><label><input type="checkbox" data-c="${i.id}" ${n ? 'checked' : ''} ${!free && !n ? 'disabled' : ''}>${thumb(i)}<span><strong>${h(i.name)}</strong><small>${h([i.code, i.department].filter(Boolean).join(' · '))}</small></span></label>${mode === 'returned' ? '' : free ? `<span class="bw-free">ว่าง ${free} ${h(i.unit)}</span>` : busyTag(i)}${n && i.kind === 'supply' ? `<span class="bw-qty"><button type="button" data-s="${i.id}" data-by="-1" aria-label="ลด">−</button><input type="number" min="1" max="${i.qty}" value="${n}" data-qty="${i.id}" aria-label="จำนวน ${h(i.name)}"><button type="button" data-s="${i.id}" data-by="1" aria-label="เพิ่ม">+</button></span>` : ''}</div>`; }).join('') || empty('ไม่พบของที่ค้นหา')}</div>`;
      box.querySelector('.bw-pick').scrollTop = top;
      d.$$('[data-c]').forEach(c => c.addEventListener('change', () => { if (c.checked) cart.set(c.dataset.c, 1); else cart.delete(c.dataset.c); paintItems(); }));
      const setQty = (id, v) => { cart.set(id, Math.min(S.itemOf(id).qty, Math.max(1, Math.floor(v) || 1))); paintItems(); };
      d.$$('[data-s]').forEach(b => b.addEventListener('click', () => setQty(b.dataset.s, cart.get(b.dataset.s) + +b.dataset.by)));
      d.$$('[data-qty]').forEach(x => x.addEventListener('change', () => setQty(x.dataset.qty, +x.value)));
    }
    d.$('#bf-start').addEventListener('change', e => { const len = S.span(start, due); if (e.target.value) { start = e.target.value; due = S.addDays(start, len - 1); } paintDates(); });
    d.$('#bf-due').addEventListener('change', e => { if (e.target.value) { if (e.target.value < start) toast('วันที่คืนต้องไม่ก่อนวันที่ยืม', true); else due = S.addDays(start, clampLoan(S.span(start, e.target.value)) - 1); } paintDates(); });
    d.$('#bf-days').addEventListener('change', e => { due = S.addDays(start, clampLoan(Math.floor(+e.target.value) || 1) - 1); paintDates(); });
    d.$('#bf-owner').addEventListener('change', e => { owner = e.target.value; paintItems(); });
    d.$('#bf-q').addEventListener('input', e => { q = e.target.value.trim().toLocaleLowerCase(); paintItems(); });
    d.onSubmit(async () => {
      const dept = d.$('#bf-dept')?.value || (record ? '' : ownDept);
      const who = record ? d.$('#bf-who').value.trim() : ctx.userName;
      // ยืมให้ตัวเองตามปกติใช้ทางเดิม กรณีอื่นเป็นการบันทึกของผู้ดูแลระบบสูงสุด
      const own = !record || (mode === 'request' && who === ctx.userName && ctx.userDepartments.includes(dept));
      if (!cart.size) throw new Error('เลือกของที่ยืมอย่างน้อย 1 รายการ');
      if (!record && start < S.today()) throw new Error('วันที่ยืมต้องไม่ก่อนวันนี้');
      if (!who) throw new Error('ระบุชื่อผู้ยืม');
      if (!dept) throw new Error(record ? 'เลือกหน่วยงานผู้ยืม' : 'บัญชีนี้ยังไม่ได้กำหนดหน่วยงาน ให้ผู้ดูแลระบบกำหนดก่อนจึงจะยืมได้');
      if (mode === 'returned' && (!returned || returned < start || returned > S.today())) throw new Error('วันที่คืนจริงต้องอยู่ระหว่างวันยืมถึงวันนี้');
      const person = who === ctx.userName ? { id: ctx.userId } : people.find(p => p.name === who);
      const data = { borrower: who, borrower_id: person?.id || '', borrower_dept: dept, phone: '', purpose: '', start, due, lines: [...cart].sort(([a], [b]) => byCode(S.itemOf(a), S.itemOf(b))).map(([id, qty]) => ({ item: id, qty })) };
      const made = own ? await S.actions.request(data, ctx.userName) : await S.actions.record({ ...data, state: mode, returned: mode === 'returned' ? returned : '' }, ctx.userName);
      const verb = mode === 'request' ? 'ส่งคำขอยืม' : 'บันทึกการยืม';
      d.close(); draw(); toast(made.length > 1 ? `${verb}แล้ว ${made.length} ใบ แยกตามหน่วยงานเจ้าของ` : `${verb} ${made[0]} แล้ว`);
    });
    paintDates();
    // เลือกชื่อแล้วแสดงหน่วยงานของคนนั้นทันที
    d.$('#bf-who')?.addEventListener('change', e => {
      const name = e.target.value; const person = people.find(p => p.name === name); const select = d.$('#bf-dept');
      select.value = person?.depts[0] || (name === ctx.userName ? ownDept : '');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    if (record) ctx.listPeople().then(list => {
      people = [...list].sort((a, b) => a.name.localeCompare(b.name, 'th'));
      const who = d.$('#bf-who');
      for (const p of people) {
        const option = [...who.options].find(o => o.value === p.name) || who.appendChild(new Option(p.name, p.name));
        option.dataset.sub = p.depts.join(', ');
      }
    }).catch(error => toast(`โหลดรายชื่อผู้ใช้ไม่สำเร็จ: ${error.message}`, true));
  }

  // ชื่อท้ายเหตุการณ์คือใครในขั้นนั้น
  const actorRole = e => e.type === 'cancel' ? (e.text.startsWith('ไม่อนุมัติ') ? 'ผู้ไม่อนุมัติ' : 'ผู้ยกเลิก') : ({ book: 'ผู้ยืม', approve: 'ผู้อนุมัติ', out: 'ผู้ส่งมอบ', return: 'ผู้รับคืน', extend: 'ผู้อนุมัติขยายกำหนดคืน', ask: 'ผู้ขอขยาย', decline: 'ผู้ไม่อนุมัติขยาย', notice: 'ผู้แจ้งคืน' })[e.type] || 'ผู้บันทึก';
  function openLoan(loan) {
    const st = S.status(loan); const total = S.span(loan.start, S.dueOf(loan)); const gone = Math.min(total, Math.max(0, S.span(loan.start, S.today()))); const edit = canLoan(loan);
    const cancel = isMine(loan) && ['request', 'booked'].includes(loan.state) ? '<button type="button" class="button secondary bw-red" data-a="cancel">ยกเลิกคำขอ</button>' : '';
    const foot = !edit ? cancel : loan.state === 'request' ? `${cancel || '<button type="button" class="button secondary bw-red" data-a="reject">ไม่อนุมัติ</button>'}<button type="button" class="button primary" data-a="approve">อนุมัติ</button>` : loan.state === 'booked' ? `${cancel || '<button type="button" class="button secondary bw-red" data-a="cancel">ยกเลิกการจอง</button>'}<button type="button" class="button primary" data-a="hand">ส่งมอบของ</button>` : loan.state === 'out' ? `<button type="button" class="button secondary" data-a="extend">อนุมัติขยายวันคืน</button><button type="button" class="button primary" data-a="return">รับคืน</button>` : '';
    // มีคำขอค้างอยู่ให้ตอบจากปุ่มคำขอเท่านั้น จะได้ไม่มีปุ่มอนุมัติขยายสองปุ่ม
    const actions = (myOut(loan) ? borrowerButtons(loan) : '') + answerButtons(loan) + (loan.extend_due ? foot.replace(/<button[^>]*data-a="extend">[^<]*<\/button>/, '') : foot);
    const d = dialog({ title: `ใบยืม ${loan.no}`, sub: [loan.borrower, loan.borrower_dept].filter(Boolean).join(' · '), ic: 'clipboard-list', foot: actions, html:
      `<section class="af-section"><div class="bw-sum"><div>${pill(loan)}<p>${h([loan.purpose, loan.phone && `โทร. ${loan.phone}`].filter(Boolean).join(' · ') || `ของ${loan.owner || 'หน่วยงานเจ้าของ'}`)}</p></div><strong><em>รวมระยะเวลาการยืมทั้งสิ้น</em>${total}<small> วัน</small></strong></div>${steps(loan)}<div class="bw-loan-dates"><span>ยืม ${S.thDate(loan.start)}</span><span>กำหนดคืน ${S.thDate(S.dueOf(loan))}</span></div>${notices(loan, '', true)}</section>
       <section class="af-section"><h3 class="bw-h3">รายการที่ยืม ${loan.lines.length} รายการ</h3><ul class="bw-lines">${[...loan.lines].sort(byCode).map(x => `<li><span><strong>${h(x.name)}</strong><small>${h(x.code)}</small></span><span>${x.qty} ${h(x.unit)}</span><span class="bw-pill ${S.left(x) ? 's-out' : condition(x) === 'ปกติ' ? 's-returned' : 's-overdue'}">${S.left(x) ? (x.returns.length ? `ค้าง ${S.left(x)}` : loan.state === 'out' ? 'ยังไม่คืน' : loan.state === 'request' ? 'รออนุมัติ' : 'รอส่งมอบ') : `คืนแล้ว · ${condition(x)}`}</span></li>`).join('')}</ul></section>
       <section class="af-section"><h3 class="bw-h3">ลำดับเหตุการณ์</h3><ol class="bw-events">${loan.events.map((e, n) => `<li class="e-${e.type}"><i>${icon(EVENT_ICONS[e.type], 15)}</i><div><strong>${n + 1}. ${h(eventText(e))}</strong><small>${e.dateOnly ? S.thStamp(e.at).split(' · ')[0] : S.thStamp(e.at)}</small>${e.by ? `<small class="bw-actor">${actorRole(e)}: <b>${h(e.by)}</b></small>` : ''}</div></li>`).join('')}</ol></section>` });
    bindNotices(d.modal, () => d.close());
    d.$$('[data-a]').forEach(b => b.addEventListener('click', () => {
      d.close();
      if (b.dataset.a === 'return') openReturn(loan); else if (b.dataset.a === 'extend') openExtend(loan);
      else if (b.dataset.a === 'approve') doApprove(loan); else if (b.dataset.a === 'reject') openReject(loan);
      else if (b.dataset.a === 'hand') run(async () => { await S.actions.handOver(loan, ctx.userName); return 'ส่งมอบของแล้ว'; }); else run(async () => { await S.actions.cancel(loan, ctx.userName); return 'ยกเลิกแล้ว'; });
    }));
  }

  function openReject(loan) {
    const d = dialog({ title: 'ไม่อนุมัติคำขอนี้?', sub: `${loan.no} · ${loan.borrower}`, ic: 'x', submit: 'ไม่อนุมัติ', small: true, html: '<section class="af-section"><label class="field"><span class="field-label">เหตุผล</span><input id="bj-why" maxlength="200" placeholder="ผู้ยืมจะเห็นข้อความนี้"></label></section>' });
    d.onSubmit(async () => { await S.actions.reject(loan, d.$('#bj-why').value.trim(), ctx.userName); d.close(); draw(); toast('บันทึกว่าไม่อนุมัติแล้ว'); });
  }

  function openReturn(loan) {
    const lines = loan.lines.map((x, index) => ({ x, index })).filter(({ x }) => S.left(x)).sort((a, b) => byCode(a.x, b.x));
    const d = dialog({ title: 'รับคืน', sub: `${loan.no} · ${loan.borrower}`, ic: 'undo-2', submit: 'ยืนยันรับคืน', html: `<section class="af-section"><p class="bw-plain">เอาเครื่องหมายออกหรือลดจำนวน ถ้ายังคืนไม่ครบ</p><ul class="bw-back">${lines.map(({ x, index }) => `<li><label><input type="checkbox" checked data-i="${index}"><span><strong>${h(x.name)}</strong><small>${h(x.code || `ยังค้าง ${S.left(x)} ${x.unit}`)}</small></span></label><label class="field"><span class="field-label">จำนวนคืน</span><input type="number" min="1" max="${S.left(x)}" value="${S.left(x)}" data-n="${index}"></label><label class="field"><span class="field-label">สภาพ</span><select data-cond="${index}">${S.CONDITIONS.map(c => `<option>${c}</option>`).join('')}</select></label></li>`).join('')}</ul><label class="field"><span class="field-label">หมายเหตุ</span><textarea id="br-note" maxlength="500" placeholder="เช่น สายชำรุด 1 เส้น"></textarea></label></section>` });
    d.onSubmit(async () => {
      const rows = d.$$('[data-i]:checked').map(c => ({ index: +c.dataset.i, qty: +d.$(`[data-n="${c.dataset.i}"]`).value, cond: d.$(`[data-cond="${c.dataset.i}"]`).value }));
      if (!rows.length) throw new Error('เลือกรายการที่คืนอย่างน้อย 1 รายการ');
      rows.forEach(r => { const max = S.left(loan.lines[r.index]); if (!Number.isInteger(r.qty) || r.qty < 1 || r.qty > max) throw new Error(`จำนวนคืนของ ${loan.lines[r.index].name} ต้องอยู่ระหว่าง 1 ถึง ${max}`); });
      const state_ = await S.actions.returnItems(loan, rows, d.$('#br-note').value.trim(), ctx.userName); d.close(); draw(); toast(state_ === 'returned' ? 'รับคืนครบแล้ว' : 'รับคืนบางส่วนแล้ว');
    });
  }

  function openExtend(loan) {
    const base = loan.due > S.today() ? loan.due : S.today(); const min = S.addDays(loan.due, 1);
    const d = dialog({ title: 'อนุมัติขยายวันคืน', sub: `${loan.no} · กำหนดเดิม ${S.thDate(loan.due)}`, ic: 'calendar-clock', submit: 'บันทึกวันคืนใหม่', small: true, html: `<section class="af-section"><label class="field"><span class="field-label">วันที่คืนใหม่ <b>*</b></span><input type="date" id="be-due" min="${min}" value="${S.addDays(base, 3)}"></label><label class="field" style="margin-top:12px"><span class="field-label">เหตุผล</span><input id="be-why" maxlength="200"></label></section>` });
    d.onSubmit(async () => { const due = d.$('#be-due').value; if (!due || due < min) throw new Error('วันที่คืนใหม่ต้องหลังกำหนดเดิม'); await S.actions.extend(loan, due, d.$('#be-why').value.trim(), ctx.userName); d.close(); draw(); toast('ขยายวันคืนแล้ว'); });
  }

  function openItemForm(startKind, startDept) {
    let kind = startKind === 'supply' ? 'supply' : 'asset'; let q = ''; const shots = []; const filter = { cat: [], type: [], status: [] }; const picked = new Set(); const mine = [...new Set([...ctx.departments, ...ctx.userDepartments])].filter(canEditDepartment);
    // หน่วยงานเจ้าของเริ่มจากหน่วยงานของบัญชีที่เข้าใช้งาน
    const ownDept = mine.includes(startDept) ? startDept : ctx.userDepartments.find(x => mine.includes(x)) || (mine.length === 1 ? mine[0] : '');
    const d = dialog({ title: 'กำหนดของที่ให้ยืม', sub: 'แต่ละหน่วยงานเลือกของของตัวเองได้', ic: 'package-plus', submit: 'เพิ่มเข้ารายการให้ยืม', html: `<section class="af-section"><div class="bw-seg wide"><button type="button" data-k="asset" class="active">ครุภัณฑ์จากทะเบียน</button><button type="button" data-k="supply">วัสดุอุปกรณ์</button></div><div id="bi-body"></div></section>` });
    const paint = () => {
      d.$$('[data-k]').forEach(b => b.classList.toggle('active', b.dataset.k === kind));
      d.$('#bi-body').innerHTML = kind === 'asset' ? `<input class="bw-find" id="bi-q" type="search" placeholder="ค้นหาชื่อ เลขครุภัณฑ์ หรือหน่วยงาน" aria-label="ค้นหาครุภัณฑ์" value="${h(q)}"><div class="bw-pfilters">${[['cat', 'หมวดหมู่'], ['type', 'ประเภท'], ['status', 'สถานะ']].map(([key, label]) => `<label>${label}<select data-f="${key}" multiple></select></label>`).join('')}</div><div class="bw-pick" id="bi-list"></div>`
        : `<div class="form-grid af-grid"><label class="field af-span-2"><span class="field-label">ชื่อวัสดุอุปกรณ์ <b>*</b></span><input id="bi-name" maxlength="150" placeholder="เช่น ปลั๊กไฟพ่วง ม้วนโรล ป้ายอะคริลิก"></label><label class="field"><span class="field-label">จำนวนที่ให้ยืม <b>*</b></span><input id="bi-n" type="number" min="1" value="1"></label><label class="field"><span class="field-label">หน่วยนับ <b>*</b></span><select id="bi-unit" data-find>${(ctx.units.length ? ctx.units : ['ชิ้น']).map(u => `<option ${u === 'ชิ้น' ? 'selected' : ''}>${h(u)}</option>`).join('')}</select></label><div class="field af-span-2 bw-photo-field"><span class="field-label">รูปภาพอุปกรณ์</span><div id="bi-shots"></div></div><label class="field bw-owner-field"><span class="field-label">หน่วยงานเจ้าของ <b>*</b></span><select id="bi-dept"><option value="">เลือกหน่วยงาน</option>${mine.map(x => `<option ${x === ownDept ? 'selected' : ''}>${h(x)}</option>`).join('')}</select></label></div>`;
      if (kind === 'supply') {
        photoPicker(d.$('#bi-shots'), shots);
      }
      if (kind === 'asset') { d.$('#bi-q').addEventListener('input', e => { q = e.target.value; list(); }); d.$$('[data-f]').forEach(el => el.addEventListener('change', () => { filter[el.dataset.f] = [...el.selectedOptions].map(o => o.value); list(); })); list(); }
    };
    const list = () => {
      const used = new Set(db.items.map(i => i.asset)); const key = q.trim().toLocaleLowerCase();
      const open = ctx.assets.filter(a => !used.has(String(a.id)) && canEditDepartment(a.department));
      // data-count คือจำนวนครุภัณฑ์ที่เพิ่มได้ ประเภทจะแคบลงตามหมวดหมู่ที่เลือก
      const value = { cat: a => ctx.categoryOf(a.category), type: a => String(a.asset_type || '').trim(), status: a => String(a.status || '').trim() };
      d.$$('[data-f]').forEach(el => {
        const name = el.dataset.f; const cats = name === 'type' && filter.cat.length ? filter.cat : null; const from = cats ? open.filter(a => cats.includes(value.cat(a))) : open;
        // รายการตามที่ตั้งค่าไว้ในระบบ รวมค่าที่มีในทะเบียนแต่ยังไม่อยู่ในรายการตั้งค่า
        const options = [...new Set([...(cats || ['']).flatMap(cat => ctx.filterLists(cat)[name]), ...from.map(value[name])].filter(Boolean))].sort((a, b) => /^อื่น/.test(a) - /^อื่น/.test(b));
        filter[name] = filter[name].filter(v => options.includes(v));
        el.innerHTML = `${options.map(o => `<option value="${h(o)}" data-count="${from.filter(a => value[name](a) === o).length}" ${filter[name].includes(o) ? 'selected' : ''}>${h(o)}</option>`).join('')}`;
      });
      const all = open.filter(a => Object.entries(filter).every(([name, v]) => !v.length || v.includes(value[name](a))) && `${a.name} ${a.asset_code} ${a.department}`.toLocaleLowerCase().includes(key)).sort((a, b) => byCode({ code: a.asset_code, name: a.name }, { code: b.asset_code, name: b.name }));
      d.$('#bi-list').innerHTML = all.slice(0, 60).map(a => `<div class="bw-opt bw-asset ${picked.has(String(a.id)) ? 'on' : ''}"><input type="checkbox" id="bi-as-${h(a.id)}" data-as="${h(a.id)}" ${picked.has(String(a.id)) ? 'checked' : ''}><button type="button" class="bw-th" data-view="${h(a.id)}" data-pic="${h(a.id)}" aria-label="ดูข้อมูล ${h(a.name)}">${icon('monitor', 20)}</button><label for="bi-as-${h(a.id)}"><span><strong>${h(a.name)}</strong><small>${h([a.asset_code, a.department].filter(Boolean).join(' · '))}</small></span></label><span class="bw-free">${h(a.status || '')}</span><button type="button" class="bw-view" data-view="${h(a.id)}">${icon('eye', 15)}<span>ดูข้อมูล</span></button></div>`).join('') + (all.length > 60 ? `<p class="bw-plain">แสดง 60 จาก ${all.length} รายการ พิมพ์ค้นหาเพื่อดูรายการอื่น</p>` : '') || empty(open.length ? 'ไม่พบครุภัณฑ์ตามตัวกรอง' : 'ไม่มีครุภัณฑ์ที่เพิ่มได้');
      d.$$('[data-as]').forEach(c => c.addEventListener('change', () => { picked[c.checked ? 'add' : 'delete'](c.dataset.as); c.closest('.bw-opt').classList.toggle('on', c.checked); })); bindView(d.$('#bi-list'));
      d.$$('[data-pic]').forEach(async slot => { const asset = ctx.assets.find(a => String(a.id) === slot.dataset.pic); const url = asset && await ctx.getThumb(asset).catch(() => null); if (url && slot.isConnected) slot.innerHTML = `<img src="${h(url)}" alt="" loading="lazy">`; });
      renderIcons();
    };
    d.$$('[data-k]').forEach(b => b.addEventListener('click', () => { kind = b.dataset.k; paint(); }));
    d.onSubmit(async () => {
      if (kind === 'asset') {
        if (!picked.size) throw new Error('เลือกครุภัณฑ์อย่างน้อย 1 รายการ');
        await S.actions.addAssets(ctx.assets.filter(a => picked.has(String(a.id))));
      } else {
        const name = d.$('#bi-name').value.trim(); const qty = +d.$('#bi-n').value; const unit = d.$('#bi-unit').value.trim(); const department = d.$('#bi-dept').value;
        if (!name || !unit || !department || !Number.isInteger(qty) || qty < 1) throw new Error('กรอกชื่อ จำนวน หน่วยนับ และหน่วยงานให้ครบ');
        await S.actions.addSupply({ name, qty, unit, department, photo: shots.join('\n') }, ctx.userName);
      }
      d.close(); if (state.tab !== 'stock') { state.tab = 'home'; state.show = 'all'; } renderBorrow(ctx); toast('เพิ่มของที่ให้ยืมแล้ว');
    });
    paint();
  }
  // วาดหลังประกาศตัวช่วยครบแล้ว เพราะอาจเปิดมาที่แท็บใบยืมหรือประวัติทันที
  if (db.items.length || db.loans.length) draw(); else renderIcons();
}
