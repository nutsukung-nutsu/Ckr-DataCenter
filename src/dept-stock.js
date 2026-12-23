// คลังวัสดุอุปกรณ์ของแต่ละหน่วยงาน: ของที่ให้ยืมแบบนับจำนวน เช่น ปลั๊กไฟพ่วง ม้วนโรล ป้ายอะคริลิก
import './dept-stock.css';

const view = { dept: '', q: '' };

export function drawStock(env) {
  const { body, ctx, S, h, icon, thumb, dialog, renderIcons, loadThumbs, toast, redraw, openAdd, openItem, changePhoto } = env;
  const supplies = S.db.items.filter(i => i.kind === 'supply');
  const editable = [...new Set([...ctx.departments, ...ctx.userDepartments])].filter(ctx.canEditDepartment);
  const own = ctx.userDepartments.find(x => editable.includes(x));
  const all = [...new Set([...editable, ...supplies.map(i => i.department)])].sort((a, b) => a.localeCompare(b, 'th'));
  if (!all.includes(view.dept)) view.dept = own || supplies[0]?.department || all[0] || '';
  const canEdit = ctx.canEditDepartment(view.dept);
  const chips = all.filter(d => d === view.dept || d === own || supplies.some(i => i.department === d));

  const figures = i => ({ total: i.qty, lent: S.outNow(i), broken: i.broken, ready: S.available(i, S.today(), S.today()) });
  const mine = supplies.filter(i => i.department === view.dept).sort((a, b) => a.name.localeCompare(b.name, 'th'));
  const sum = key => mine.reduce((n, i) => n + figures(i)[key], 0);
  const tile = (cls, label, value, unit) => `<div class="ds-tile ${cls}"><span>${label}</span><b>${value}<small> ${unit}</small></b></div>`;

  const actions = i => !canEdit ? `<button type="button" data-a="log" data-id="${h(i.id)}">${icon('history', 15)} ประวัติ</button>`
    : `<button type="button" class="go" data-a="adjust" data-id="${h(i.id)}">${icon('arrow-down-up', 15)} รับ/ตัดออก</button>${i.broken ? `<button type="button" data-a="fix" data-id="${h(i.id)}">${icon('wrench', 15)} ซ่อมแล้ว</button>` : ''}<button type="button" data-a="log" data-id="${h(i.id)}">${icon('history', 15)} ประวัติ</button><button type="button" class="ico" data-a="edit" data-id="${h(i.id)}" title="แก้ไข" aria-label="แก้ไข ${h(i.name)}">${icon('pencil', 15)}</button><button type="button" class="ico red" data-a="drop" data-id="${h(i.id)}" title="เลิกใช้" aria-label="เลิกใช้ ${h(i.name)}">${icon('trash-2', 15)}</button>`;

  body.innerHTML = `<div class="ds">
    <div class="ds-depts">${chips.map(d => `<button type="button" data-dept="${h(d)}" class="${d === view.dept ? 'active' : ''}">${icon('warehouse', 15)} ${h(d)} <small>${supplies.filter(i => i.department === d).length}</small></button>`).join('')}
      ${all.length > chips.length ? `<select id="ds-other" aria-label="คลังของหน่วยงานอื่น"><option value="">หน่วยงานอื่น</option>${all.filter(d => !chips.includes(d)).map(d => `<option>${h(d)}</option>`).join('')}</select>` : ''}</div>
    <div class="ds-head"><div><h3>คลังวัสดุอุปกรณ์ ${h(view.dept)}</h3><p>${canEdit ? 'รับเข้า ตัดออก และดูประวัติของแต่ละรายการได้' : 'ดูได้อย่างเดียว เฉพาะผู้ดูแลของหน่วยงานนี้แก้ไขได้'}</p></div>${canEdit ? `<button type="button" class="button primary" id="ds-add">${icon('plus', 16)} เพิ่มวัสดุเข้าคลัง</button>` : ''}</div>
    <div class="ds-tiles">${tile('t1', 'รายการวัสดุ', mine.length, 'รายการ')}${tile('t2', 'จำนวนทั้งหมด', sum('total'), 'ชิ้น')}${tile('t3', 'ถูกยืมอยู่', sum('lent'), 'ชิ้น')}${tile('t4', 'ชำรุด', sum('broken'), 'ชิ้น')}${tile('t5', 'พร้อมให้ยืม', sum('ready'), 'ชิ้น')}</div>
    ${mine.length ? `<input type="search" id="ds-q" class="ds-find" placeholder="ค้นหาชื่อวัสดุ" aria-label="ค้นหาชื่อวัสดุ" value="${h(view.q)}">
    <table class="ds-table"><thead><tr><th>วัสดุอุปกรณ์</th><th>ทั้งหมด</th><th>ถูกยืม</th><th>ชำรุด</th><th>พร้อมให้ยืม</th><th><span class="ds-sr">จัดการ</span></th></tr></thead><tbody>${mine.map(i => { const n = figures(i); return `<tr data-name="${h(i.name.toLocaleLowerCase())}">
      <td class="ds-name"><div><button type="button" class="ds-pic" data-a="photo" data-id="${h(i.id)}" ${canEdit ? 'title="เปลี่ยนรูป"' : 'disabled'}>${thumb(i)}</button><span><strong>${h(i.name)}</strong><small>นับเป็น${h(i.unit)}</small></span></div></td>
      <td data-label="ทั้งหมด">${n.total}</td><td data-label="ถูกยืม">${n.lent}</td><td data-label="ชำรุด" class="${n.broken ? 'warn' : ''}">${n.broken}</td><td data-label="พร้อมให้ยืม"><em class="bw-pill ${n.ready ? 's-returned' : 's-overdue'}">${n.ready}</em></td>
      <td class="ds-actions">${actions(i)}</td></tr>`; }).join('')}</tbody></table>`
    : `<div class="bw-empty">${icon('package-open', 26)}<span>คลังของหน่วยงานนี้ยังไม่มีวัสดุอุปกรณ์</span></div>`}</div>`;

  const find = () => body.querySelectorAll('.ds-table tbody tr').forEach(tr => { tr.hidden = !tr.dataset.name.includes(view.q.toLocaleLowerCase()); });
  body.querySelector('#ds-q')?.addEventListener('input', e => { view.q = e.target.value.trim(); find(); });
  find();
  body.querySelectorAll('[data-dept]').forEach(b => b.addEventListener('click', () => { view.dept = b.dataset.dept; view.q = ''; redraw(); }));
  body.querySelector('#ds-other')?.addEventListener('change', e => { if (e.target.value) { view.dept = e.target.value; view.q = ''; redraw(); } });
  body.querySelector('#ds-add')?.addEventListener('click', () => openAdd(view.dept));

  const done = text => { redraw(); toast(text); };
  const form = (options, submit) => {
    const d = dialog(options);
    d.onSubmit(async () => { try { const text = await submit(d); d.close(); done(text); } catch (error) { toast(error.message, true); } });
    return d;
  };
  const run = {
    photo: item => changePhoto(item),
    log: item => openItem(item, S.db),
    fix: async item => { try { await S.actions.fix(item); done(`${item.name} พร้อมให้ยืมแล้ว`); } catch (error) { toast(error.message, true); } },
    adjust: item => form({ title: 'รับเข้า / ตัดออก', sub: `${item.name} · มีอยู่ ${item.qty} ${item.unit}`, ic: 'arrow-down-up', submit: 'บันทึก', small: true, html: `<section class="af-section"><label class="field"><span class="field-label">ทำรายการ</span><select id="ds-type"><option value="1">รับเข้าคลัง</option><option value="-1">ตัดออกจากคลัง</option></select></label><label class="field"><span class="field-label">จำนวน <b>*</b></span><input type="number" id="ds-n" min="1" value="1"></label><label class="field"><span class="field-label">เหตุผล <b>*</b></span><input id="ds-why" maxlength="200" placeholder="เช่น ซื้อเพิ่ม ชำรุดใช้ไม่ได้"></label></section>` }, async d => {
      const n = +d.$('#ds-n').value; const why = d.$('#ds-why').value.trim();
      if (!Number.isInteger(n) || n < 1 || !why) throw new Error('กรอกจำนวนและเหตุผลให้ครบ');
      await S.actions.adjust(item, n * +d.$('#ds-type').value, why, ctx.userName);
      return 'บันทึกแล้ว';
    }),
    edit: item => form({ title: 'แก้ไขวัสดุ', sub: item.department, ic: 'pencil', submit: 'บันทึก', small: true, html: `<section class="af-section"><label class="field"><span class="field-label">ชื่อวัสดุอุปกรณ์ <b>*</b></span><input id="ds-name" maxlength="150" value="${h(item.name)}"></label><label class="field"><span class="field-label">หน่วยนับ <b>*</b></span><input id="ds-unit" maxlength="30" value="${h(item.unit)}"></label></section>` }, async d => {
      const name = d.$('#ds-name').value.trim(); const unit = d.$('#ds-unit').value.trim();
      if (!name || !unit) throw new Error('กรอกชื่อและหน่วยนับ');
      await S.actions.editSupply(item, { name, unit });
      return 'แก้ไขแล้ว';
    }),
    drop: item => {
      if (S.db.loans.some(l => S.isActive(l) && l.lines.some(x => x.item === item.id && S.left(x)))) return toast('ยังมีใบยืมหรือการจองค้างอยู่ จึงเลิกใช้ไม่ได้', true);
      return form({ title: 'เลิกใช้รายการนี้?', sub: item.name, ic: 'trash-2', submit: 'เลิกใช้', small: true, html: '<p class="bw-plain">รายการนี้จะหายจากคลังและจากรายการให้ยืม แต่ประวัติการยืมยังอยู่ครบ</p>' }, async () => { await S.actions.unlist(item); return 'เลิกใช้แล้ว'; });
    },
  };
  body.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => run[b.dataset.a](S.itemOf(b.dataset.id))));
  renderIcons(); loadThumbs(body);
}

// ประวัติของรายการ: การรับเข้า ตัดออก และการยืม-คืน เรียงจากล่าสุด
export function openStockLog({ S, h, icon, dialog }, item) {
  const moves = (item.moves || []).map(m => ({ at: m.at, ic: m.delta > 0 ? 'plus' : 'minus', title: `${m.delta > 0 ? 'รับเข้า' : 'ตัดออก'} ${Math.abs(m.delta)} ${item.unit}`, sub: `${m.reason} · คงคลัง ${m.after} ${item.unit}`, by: m.by }));
  const loans = S.db.loans.filter(l => l.state !== 'cancelled').flatMap(l => l.lines.filter(x => x.item === item.id).map(x => ({ at: l.events[0]?.at || `${l.start}T12:00:00+07:00`, ic: 'arrow-left-right', title: `ยืม ${x.qty} ${item.unit} · ${S.status(l).label}`, sub: `${l.no} · ${S.thDate(l.start)} ถึง ${S.thDate(S.dueOf(l))}`, by: l.borrower })));
  const rows = [...moves, ...loans].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  dialog({ title: 'ประวัติวัสดุ', sub: `${item.name} · ${item.department}`, ic: 'history', html: `<section class="af-section">${rows.length ? `<ol class="bw-events">${rows.map(r => `<li><i>${icon(r.ic, 15)}</i><div><strong>${h(r.title)}</strong><small>${h(r.sub)}</small><small>${S.thStamp(r.at)}</small><small class="bw-actor"><b>${h(r.by)}</b></small></div></li>`).join('')}</ol>` : '<p class="bw-plain">ยังไม่มีประวัติ</p>'}</section>` });
}
