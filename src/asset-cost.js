// ส่วน "การได้มาและราคาทุน" กับ "ค่าเสื่อมราคา" ในฟอร์มครุภัณฑ์ (เฉพาะผู้มีสิทธิ์ manageCost)
// ผลคำนวณใช้สูตรเดียวกับหน้ารายงานค่าเสื่อม (reports-data.js)
import { today } from './borrow-store.js';
import { depreciation, schedule, lifeOf, fyOf, fyStart, validFy, minCost } from './reports-data.js';
import { guideHtml } from './depreciation-guide.js';
import './asset-cost.css';

export const ACQUISITION_METHODS = ['วิธีเฉพาะเจาะจง', 'วิธีคัดเลือก', 'วิธีประกาศเชิญชวนทั่วไป', 'รับบริจาค', 'รับโอน', 'อื่น ๆ'];
export const FUND_SOURCES = ['เงินงบประมาณ', 'เงินนอกงบประมาณ', 'เงินบริจาค', 'อื่น ๆ'];
// คอลัมน์จาก migration 202612230012
export const ACQUISITION_FIELDS = { acquisition_method: 'วิธีการได้มา', fund_source: 'ประเภทเงิน', acquisition_doc: 'เลขที่เอกสาร', vendor: 'ผู้ขาย / ผู้บริจาค' };

const baht = n => n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const monthText = index => `${MONTHS[index % 12]} ${Math.floor(index / 12) + 543}`;
export const parsePrice = text => { const raw = String(text ?? '').replace(/[,\s]/g, ''); if (!raw) return 0; return /^\d{1,10}(\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN; };

export function costSections({ fieldLabel, searchableSelect, selectOptions, icon, dateFields: [fiscalYear, received, age, usedFor] }) {
  const title = (step, name, sub, extra = '') => `<div class="af-section-title"><span class="af-step">${step}</span><div><h3>${name}</h3><p>${sub}</p></div>${extra}</div>`;
  return `<section class="af-section">${title(2, 'การได้มาและราคาทุน', 'ข้อมูลตามทะเบียนคุมทรัพย์สิน ใช้คำนวณค่าเสื่อมราคา')}<div class="form-grid af-grid">
    ${received}
    <div class="field">${fieldLabel('banknote', 'ราคาทุนต่อหน่วย (บาท)')}<div class="ac-unit"><input name="price" inputmode="decimal" autocomplete="off" placeholder="เช่น 24,000.00" /><span>บาท</span></div><small class="field-hint ac-price-hint">รวมภาษี ค่าขนส่ง และค่าติดตั้ง</small></div>
    ${fiscalYear}
    <div class="field">${fieldLabel('shopping-cart', 'วิธีการได้มา')}${searchableSelect('acquisition_method', selectOptions(ACQUISITION_METHODS, 'เลือกวิธีการได้มา'), 'เลือกวิธีการได้มา')}</div>
    <div class="field">${fieldLabel('wallet', 'ประเภทเงิน')}${searchableSelect('fund_source', selectOptions(FUND_SOURCES, 'เลือกประเภทเงิน'), 'เลือกประเภทเงิน')}</div>
    <div class="field">${fieldLabel('file-text', 'เลขที่เอกสาร')}<input name="acquisition_doc" maxlength="200" autocomplete="off" placeholder="เลขที่ใบส่งของ หรือสัญญา" /></div>
    <div class="field af-span-2">${fieldLabel('store', 'ผู้ขาย / ผู้บริจาค')}<input name="vendor" maxlength="200" autocomplete="off" placeholder="ชื่อร้าน บริษัท หรือผู้บริจาค" /></div>
    ${age}${usedFor}
  </div></section>
  <section class="af-section">${title(3, 'ค่าเสื่อมราคา', 'ระบบคำนวณให้ทันทีจากข้อมูลที่กรอก', `<button type="button" class="ac-guide" data-ac-guide>${icon('book-open', 16)} <span>คู่มือค่าเสื่อมราคา</span></button>`)}
    <div class="ac-life"><div class="field">${fieldLabel('hourglass', 'อายุที่ใช้คิดค่าเสื่อม (ปี)')}<div class="ac-stepper"><button type="button" data-ac-step="-1" aria-label="ลดอายุ">${icon('minus', 16)}</button><input name="useful_life_years" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="อายุที่ใช้คิดค่าเสื่อม (ปี)" /><button type="button" data-ac-step="1" aria-label="เพิ่มอายุ">${icon('plus', 16)}</button></div></div><p class="ac-life-note"></p></div>
    <div class="ac-result" aria-live="polite"></div>
  </section>`;
}

// เปิดคู่มือทับฟอร์ม ปิดแล้วกลับมาที่ฟอร์มเดิม
function openGuide(icon, renderIcons) {
  const back = document.activeElement, pop = document.createElement('div'); pop.className = 'modal-backdrop axh-backdrop';
  pop.innerHTML = `<section class="asset-modal af axh-pop" role="dialog" aria-modal="true" aria-label="คู่มือค่าเสื่อมราคา"><header class="af-head axd-head"><div class="af-head-icon">${icon('book-open', 22)}</div><div class="axd-head-text"><h2>คู่มือค่าเสื่อมราคา</h2><p>หลักเกณฑ์ที่ระบบใช้คำนวณ และเอกสารอ้างอิง</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">${icon('x', 18)}</button></header><div class="af-body irc-2">${guideHtml(icon)}</div><div class="modal-actions af-foot"><button type="button" class="button secondary" data-close>กลับไปที่ฟอร์ม</button></div></section>`;
  const close = () => { pop.remove(); document.removeEventListener('keydown', onKey, true); back?.focus?.({ preventScroll: true }); };
  const onKey = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
  pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey, true); document.body.append(pop); renderIcons(); pop.querySelector('.af-close').focus();
}

export function bindCost(form, { existing, icon, renderIcons }) {
  const el = form.elements, price = el.price, life = el.useful_life_years, result = form.querySelector('.ac-result'), note = form.querySelector('.ac-life-note');
  let custom = Boolean(existing?.useful_life_years), open = false;
  const standard = () => (el.category.value ? lifeOf(el.category.value) : 0);
  const lifeValue = () => { const n = Number(life.value); return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 0; };

  const paint = () => {
    const cat = el.category.value, std = standard();
    if (!custom) life.value = std || '';
    const years = lifeValue(), cost = parsePrice(price.value), exact = el.received_date.value, year = validFy(el.fiscal_year.value), got = exact || (year ? fyStart(year) : '');
    price.setAttribute('aria-invalid', String(Number.isNaN(cost)));
    life.setAttribute('aria-invalid', String(Boolean(life.value) && !years));
    form.querySelectorAll('[data-ac-step]').forEach(b => { b.disabled = !cat; });
    note.innerHTML = !cat ? 'เลือกหมวดหมู่ครุภัณฑ์ก่อน ระบบจะใส่อายุตามเกณฑ์ให้'
      : custom && years !== std ? `กำหนดเอง · เกณฑ์ของหมวดนี้คือ ${std} ปี <button type="button" data-ac-reset>ใช้ตามเกณฑ์</button>`
      : `ตามเกณฑ์ขั้นต่ำของหมวดนี้ · อัตรา ${(100 / std).toLocaleString('th-TH', { maximumFractionDigits: 2 })}% ต่อปี`;
    const message = (tone, ic, head, text) => { result.innerHTML = `<div class="ac-msg ${tone}">${icon(ic, 20)}<div><b>${head}</b><span>${text}</span></div></div>`; renderIcons(); };
    if (Number.isNaN(cost)) return message('warn', 'triangle-alert', 'ราคาทุนไม่ถูกต้อง', 'ใส่เป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง');
    const lack = [!cat && 'หมวดหมู่ครุภัณฑ์', !cost && 'ราคาทุน', !got && 'ปีงบประมาณหรือวันที่ได้รับ', cat && !years && 'อายุที่ใช้คิดค่าเสื่อม (1–100 ปี)'].filter(Boolean);
    if (lack.length) return message('', 'calculator', 'ยังคำนวณไม่ได้', `กรอก ${lack.join(', ')}`);
    const fy = fyOf(got), floor = minCost(fy);
    if (cost < floor) return message('info', 'info', 'ไม่ต้องคิดค่าเสื่อมราคา', Number.isFinite(floor) ? `ราคาต่ำกว่าเกณฑ์ ${floor.toLocaleString('th-TH')} บาทของปีงบประมาณ ${fy} บันทึกลงทะเบียนได้ตามปกติ` : 'ได้มาก่อนปีงบประมาณ 2540 บันทึกลงทะเบียนได้ตามปกติ');
    const asset = { price: cost, received_date: got, useful_life_years: years };
    // ของที่ยังไม่ถึงวันรับ: คำนวณตารางได้ แต่ค่าเสื่อมสะสมยังเป็นศูนย์
    const row = depreciation(asset, cat, got > today() ? got : today()), future = got > today();
    const total = future ? 0 : row.total, net = cost - total, percent = Math.min(100, total / (cost - 1) * 100), perMonth = (cost - 1) / row.months;
    result.innerHTML = `<div class="ac-figures"><div><span>ค่าเสื่อมต่อเดือน</span><b>${baht(perMonth)}</b></div><div><span>ค่าเสื่อมต่อปี</span><b>${baht(perMonth * 12)}</b></div><div><span>ค่าเสื่อมสะสมถึงวันนี้</span><b>${baht(total)}</b></div><div class="is-net"><span>มูลค่าสุทธิวันนี้</span><b>${baht(net)}</b></div></div>
      <div class="ac-line"><div class="ac-track" role="img" aria-label="คิดค่าเสื่อมไปแล้ว ${Math.round(percent)}%"><i style="width:${percent}%"></i></div><p><span>เริ่มคิด ${monthText(row.start)}</span><b>${row.state === 'full' && !future ? 'คิดครบแล้ว คงมูลค่า 1 บาท' : `คิดไปแล้ว ${Math.round(percent)}%`}</b><span>ครบอายุ ${monthText(row.start + row.months - 1)}</span></p></div>
      ${exact ? '' : `<p class="ac-est">${icon('info', 16)} <span>ประมาณจากต้นปีงบประมาณ ${year} (1 ต.ค. ${year - 1}) ใส่วันที่ได้รับเพื่อให้ตรงเดือนจริง</span></p>`}
      <button type="button" class="ac-more" data-ac-more aria-expanded="${open}">${icon('table-2', 16)} ${open ? 'ซ่อนตารางรายปี' : 'ดูค่าเสื่อมแต่ละปีงบประมาณ'} ${icon(open ? 'chevron-up' : 'chevron-down', 16)}</button>
      ${open ? `<div class="ac-years"><table><thead><tr><th>ปีงบประมาณ</th><th>ค่าเสื่อมประจำปี</th><th>ค่าเสื่อมสะสม</th><th>มูลค่าสุทธิ</th></tr></thead><tbody>${schedule(row).map(y => `<tr${y.fy === fyOf(today()) ? ' class="is-now"' : ''}><td>${y.fy}</td><td>${baht(y.year)}</td><td>${baht(y.total)}</td><td>${baht(y.net)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    renderIcons();
  };

  if (existing) {
    if (Number(existing.price)) price.value = baht(Number(existing.price));
    if (custom) life.value = existing.useful_life_years;
    ['acquisition_doc', 'vendor'].forEach(k => { el[k].value = existing[k] || ''; });
  }
  price.addEventListener('input', paint);
  price.addEventListener('blur', () => { const n = parsePrice(price.value); if (n) price.value = baht(n); });
  life.addEventListener('input', () => { life.value = life.value.replace(/\D/g, ''); custom = Boolean(life.value); if (custom) paint(); else { note.textContent = 'ว่างไว้ ระบบจะใช้อายุตามเกณฑ์ของหมวด'; } });
  life.addEventListener('blur', paint);
  // ใส่วันที่ได้รับแล้ว main.js เติมปีงบประมาณให้ จึงวาดใหม่ทั้งสองช่อง
  ['input', 'change'].forEach(type => [el.received_date, el.fiscal_year].forEach(input => input.addEventListener(type, paint)));
  el.category.addEventListener('change', paint);
  el.acquisition_method.addEventListener('change', () => { form.querySelector('.ac-price-hint').textContent = el.acquisition_method.value === 'รับบริจาค' ? 'ของบริจาคใช้มูลค่ายุติธรรมในวันที่ได้รับ' : 'รวมภาษี ค่าขนส่ง และค่าติดตั้ง'; });
  form.addEventListener('click', e => {
    const step = e.target.closest('[data-ac-step]');
    if (step) { custom = true; life.value = Math.min(100, Math.max(1, (lifeValue() || standard()) + Number(step.dataset.acStep))); if (lifeValue() === standard()) custom = false; paint(); }
    else if (e.target.closest('[data-ac-reset]')) { custom = false; paint(); life.focus(); }
    else if (e.target.closest('[data-ac-more]')) { open = !open; paint(); form.querySelector('[data-ac-more]')?.focus(); }
    else if (e.target.closest('[data-ac-guide]')) openGuide(icon, renderIcons);
  });
  paint();

  // คืน { error, field } หรือ { values } ที่ส่งเฉพาะช่องที่มีข้อมูลหรือเคยมี
  return () => {
    const cost = parsePrice(price.value);
    if (Number.isNaN(cost)) return { error: 'ราคาทุนไม่ถูกต้อง ใส่เป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง', field: price };
    if (life.value && !lifeValue()) return { error: 'อายุที่ใช้คิดค่าเสื่อมต้องอยู่ระหว่าง 1–100 ปี', field: life };
    const values = {};
    if (cost || Number(existing?.price)) values.price = cost;
    const years = custom && lifeValue() !== standard() ? lifeValue() : null;
    if (years || existing?.useful_life_years) values.useful_life_years = years;
    Object.keys(ACQUISITION_FIELDS).forEach(k => { const v = String(el[k].value || '').trim() || null; if (v || existing?.[k]) values[k] = v; });
    return { values };
  };
}

// แถวเพิ่มในหน้ารายละเอียดครุภัณฑ์
export const costRows = a => [['ราคาทุน', Number(a.price) ? `${baht(Number(a.price))} บาท` : ''], ...Object.entries(ACQUISITION_FIELDS).map(([k, label]) => [label, a[k]])];
