// วันที่รับและวันหมดอายุของวัสดุ แยกตามรอบที่รับเข้า
const DAY = 86400000;
export const SOON_DAYS = 90;
export const EXPIRY = {
  expired: { label: 'หมดอายุแล้ว', icon: 'calendar-x', tone: 'out' },
  soon: { label: `หมดอายุใน ${SOON_DAYS} วัน`, icon: 'calendar-clock', tone: 'low' },
  fine: { label: 'ยังไม่ใกล้หมดอายุ', icon: 'calendar-check', tone: 'good' },
  unset: { label: 'ไม่ระบุวันหมดอายุ', icon: 'calendar-off', tone: 'none' },
};
// ใช้กับวัสดุคอมพิวเตอร์
export const isDated = category => /คอมพิวเตอร์/.test(String(category || ''));

// วันที่แบบ YYYY-MM-DD ตามเวลาเครื่อง ไม่แปลงเขตเวลา
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const daysLeft = iso => Math.round((utc(iso) - utc(today())) / DAY);
export function addYears(iso, years) {
  const [y, m, d] = iso.split('-').map(Number); const last = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return `${y + years}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
export const thaiDate = (iso, month = 'short') => (iso ? new Date(utc(iso)).toLocaleDateString('th-TH', { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' }) : '');
export function expiryKey(lot) {
  if (!lot.expires_on) return 'unset';
  const days = daysLeft(lot.expires_on);
  return days < 0 ? 'expired' : days <= SOON_DAYS ? 'soon' : 'fine';
}
export function leftText(lot) {
  if (!lot.expires_on) return 'ไม่ระบุ';
  const days = daysLeft(lot.expires_on); const size = Math.abs(days);
  if (days === 0) return 'หมดอายุวันนี้';
  const years = Math.floor(size / 365); const months = Math.floor((size % 365) / 30);
  const text = size <= SOON_DAYS ? `${size} วัน` : [years && `${years} ปี`, months && `${months} เดือน`].filter(Boolean).join(' ');
  return days < 0 ? `หมดอายุมาแล้ว ${text}` : `เหลือ ${text}`;
}

// ทุกรอบที่ยังมีของ และยอดที่ยังไม่ได้ระบุวันที่ (id ว่าง) เรียงตามวันที่หมดอายุก่อน
export function lotsOf(item, lots) {
  const own = lots.filter(lot => String(lot.material_id) === String(item.id) && Number(lot.remaining) > 0).sort(byExpiry);
  const rest = Math.round((Number(item.quantity) - own.reduce((sum, lot) => sum + Number(lot.remaining), 0)) * 1000) / 1000;
  return rest > 0 && (own.length || isDated(item.category)) ? [...own, { id: '', material_id: item.id, received_on: '', expires_on: '', remaining: rest }] : own;
}
export const byExpiry = (a, b) => (a.expires_on || '9999').localeCompare(b.expires_on || '9999') || (a.received_on || '9999').localeCompare(b.received_on || '9999');
// ตัดจากรอบที่หมดอายุก่อน แบบเดียวกับทริกเกอร์ในฐานข้อมูล
export function consumeLots(lots, materialId, quantity) {
  let left = quantity;
  lots.filter(lot => String(lot.material_id) === String(materialId) && lot.remaining > 0).sort(byExpiry)
    .forEach(lot => { const take = Math.min(left, lot.remaining); lot.remaining -= take; left -= take; });
}

// จัดสรร: วันที่รับและวันหมดอายุของจำนวนที่จะถูกตัดออก เก็บไว้กับใบจนกว่าปลายทางจะกดรับ เรียกก่อน consumeLots
export function nextLots(lots, materialId, quantity) {
  let left = quantity;
  return lots.filter(lot => String(lot.material_id) === String(materialId) && lot.remaining > 0).sort(byExpiry)
    .map(lot => { const take = Math.min(left, lot.remaining); left -= take; return { material_id: materialId, received_on: lot.received_on, expires_on: lot.expires_on, quantity: take }; })
    .filter(lot => lot.quantity > 0);
}

// ช่องวันที่รับและวันหมดอายุ ใช้ร่วมกันทุกฟอร์ม
export function dateFieldsHtml({ received_on = today(), expires_on = '' } = {}) {
  return `<div class="field"><label class="field-label">วันที่รับ <b>*</b></label><input name="received_on" type="date" value="${received_on}" max="${today()}" /><small class="ml-read" data-read="received_on"></small></div>
    <div class="field"><label class="field-label">วันหมดอายุ</label><input name="expires_on" type="date" value="${expires_on}" /><small class="ml-read" data-read="expires_on"></small><div class="ml-quick" role="group" aria-label="ตั้งวันหมดอายุนับจากวันที่รับ">${[1, 2, 3].map(year => `<button type="button" data-years="${year}">${year} ปี</button>`).join('')}<button type="button" data-years="0">ไม่ระบุ</button></div></div>`;
}
export function bindDateFields(root) {
  const received = root.querySelector('[name=received_on]'); const expires = root.querySelector('[name=expires_on]'); if (!received) return;
  const read = () => {
    expires.min = received.value;
    root.querySelector('[data-read=received_on]').textContent = received.value ? thaiDate(received.value, 'long') : 'เลือกวันที่รับ';
    root.querySelector('[data-read=expires_on]').textContent = expires.value ? `${thaiDate(expires.value, 'long')} (${leftText({ expires_on: expires.value })})` : 'ถ้าไม่มีให้เว้นว่าง หรือเลือกอายุนับจากวันที่รับ';
  };
  [received, expires].forEach(input => input.addEventListener('input', read));
  root.querySelectorAll('[data-years]').forEach(button => button.addEventListener('click', () => { const years = Number(button.dataset.years); expires.value = years && received.value ? addYears(received.value, years) : ''; read(); }));
  read();
}
// คืนข้อความผิดพลาด หรือค่าว่างเมื่อถูกต้อง
export function dateError({ received_on, expires_on }) {
  if (!received_on) return 'ระบุวันที่รับ';
  return expires_on && expires_on < received_on ? 'วันหมดอายุต้องไม่ก่อนวันที่รับ' : '';
}
