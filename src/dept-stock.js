// คลังวัสดุอุปกรณ์ของแต่ละหน่วยงาน: ของที่ให้ยืมแบบนับจำนวน เช่น ปลั๊กไฟพ่วง ม้วนโรล ป้ายอะคริลิก
import './dept-stock.css';

const view = { dept: '', q: '' };

export function drawStock(env) {
  const { body, ctx, S, h, icon, dialog, renderIcons, loadThumbs, toast, redraw, openAdd, cards, bindCards, units } = env;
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

  body.innerHTML = `<div class="ds">
    <div class="ds-depts">${chips.map(d => `<button type="button" data-dept="${h(d)}" class="${d === view.dept ? 'active' : ''}">${icon('warehouse', 15)} ${h(d)} <small>${supplies.filter(i => i.department === d).length}</small></button>`).join('')}
      ${all.length > chips.length ? `<select id="ds-other" aria-label="คลังของหน่วยงานอื่น"><option value="">หน่วยงานอื่น</option>${all.filter(d => !chips.includes(d)).map(d => `<option>${h(d)}</option>`).join('')}</select>` : ''}</div>
    <div class="ds-head"><div><h3>คลังวัสดุอุปกรณ์ ${h(view.dept)}</h3><p>${canEdit ? 'รับเข้า ตัดออก และดูประวัติของแต่ละรายการได้' : 'ดูได้อย่างเดียว เฉพาะผู้ดูแลของหน่วยงานนี้แก้ไขได้'}</p></div>${canEdit ? `<button type="button" class="button primary" id="ds-add">${icon('plus', 16)} เพิ่มวัสดุเข้าคลัง</button>` : ''}</div>
    <div class="ds-tiles">${tile('t1', 'รายการวัสดุ', mine.length, 'รายการ')}${tile('t2', 'จำนวนทั้งหมด', sum('total'), 'ชิ้น')}${tile('t3', 'อยู่ระหว่างยืม-คืน', sum('lent'), 'ชิ้น')}${tile('t4', 'ชำรุด', sum('broken'), 'ชิ้น')}${tile('t5', 'พร้อมให้ยืม', sum('ready'), 'ชิ้น')}</div>
    ${mine.length ? `<input type="search" id="ds-q" class="ds-find" placeholder="ค้นหาชื่อวัสดุ" aria-label="ค้นหาชื่อวัสดุ" value="${h(view.q)}">${cards(mine)}`
    : `<div class="bw-empty">${icon('package-open', 26)}<span>คลังของหน่วยงานนี้ยังไม่มีวัสดุอุปกรณ์</span></div>`}</div>`;

  const find = () => body.querySelectorAll('.bw-card').forEach(c => { c.hidden = !c.querySelector('h4').textContent.toLocaleLowerCase().includes(view.q.toLocaleLowerCase()); });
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
    adjust: item => form({ title: 'รับเข้า / ตัดออก', sub: `${item.name} · มีอยู่ ${item.qty} ${item.unit}`, ic: 'arrow-down-up', submit: 'บันทึก', small: true, html: `<section class="af-section"><label class="field"><span class="field-label">ทำรายการ</span><select id="ds-type"><option value="1">รับเข้าคลัง</option><option value="-1">ตัดออกจากคลัง</option></select></label><div class="ds-qty"><label class="field"><span class="field-label">จำนวน <b>*</b></span><input type="number" id="ds-n" min="1" value="1"></label><label class="field"><span class="field-label">หน่วยนับ <b>*</b></span><select id="ds-u" data-find>${[...new Set([item.unit, ...units])].map(u => `<option ${u === item.unit ? 'selected' : ''}>${h(u)}</option>`).join('')}</select></label></div><label class="field"><span class="field-label">เหตุผล <b>*</b></span><input id="ds-why" maxlength="200" placeholder="เช่น ซื้อเพิ่ม ชำรุดใช้ไม่ได้"></label></section>` }, async d => {
      const n = +d.$('#ds-n').value; const why = d.$('#ds-why').value.trim();
      if (!Number.isInteger(n) || n < 1 || !why) throw new Error('กรอกจำนวนและเหตุผลให้ครบ');
      const delta = n * +d.$('#ds-type').value; const unit = d.$('#ds-u').value; const id = item.id;
      await S.actions.adjust(item, delta, why, ctx.userName);
      // เปลี่ยนหน่วยนับหลังบันทึกจำนวนสำเร็จ (รายการถูกโหลดใหม่แล้ว จึงหยิบตัวล่าสุด)
      const fresh = S.itemOf(id);
      if (unit !== fresh.unit) await S.actions.editSupply(fresh, { name: fresh.name, unit });
      return 'บันทึกแล้ว';
    }),
    edit: item => form({ title: 'แก้ไขวัสดุ', sub: item.department, ic: 'pencil', submit: 'บันทึก', small: true, html: `<section class="af-section"><label class="field"><span class="field-label">ชื่อวัสดุอุปกรณ์ <b>*</b></span><input id="ds-name" maxlength="150" value="${h(item.name)}"></label><label class="field"><span class="field-label">หน่วยนับ <b>*</b></span><select id="ds-unit" data-find>${[...new Set([item.unit, ...units])].map(u => `<option ${u === item.unit ? 'selected' : ''}>${h(u)}</option>`).join('')}</select></label></section>` }, async d => {
      const name = d.$('#ds-name').value.trim(); const unit = d.$('#ds-unit').value.trim();
      if (!name || !unit) throw new Error('กรอกชื่อและหน่วยนับ');
      await S.actions.editSupply(item, { name, unit });
      return 'แก้ไขแล้ว';
    }),
  };
  bindCards();
  for (const key of Object.keys(run)) body.querySelectorAll(`[data-${key}]`).forEach(x => x.addEventListener('click', () => run[key](S.itemOf(x.dataset[key]))));
  renderIcons(); loadThumbs(body);
}

// การรับเข้าและตัดออกของวัสดุ แสดงในหน้าต่างประวัติของรายการ
export function moveLog({ S, h, icon }, item) {
  const rows = [...(item.moves || [])].reverse();
  if (!rows.length) return '';
  return `<section class="af-section"><h3 class="bw-h3">รับเข้า / ตัดออก ${rows.length} ครั้ง</h3><ol class="bw-events">${rows.map(m => `<li><i>${icon(m.delta > 0 ? 'plus' : 'minus', 15)}</i><div><strong>${m.delta > 0 ? 'รับเข้า' : 'ตัดออก'} ${Math.abs(m.delta)} ${h(item.unit)}</strong><small>${h(m.reason)} · คงคลัง ${m.after} ${h(item.unit)}</small><small>${S.thStamp(m.at)}</small><small class="bw-actor"><b>${h(m.by)}</b></small></div></li>`).join('')}</ol></section>`;
}
