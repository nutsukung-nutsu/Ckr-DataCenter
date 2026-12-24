// ช่องคงเหลือในตารางวัสดุ: จำนวนอยู่กลางวงแหวน วงเต็มเมื่อมีของ 3 เท่าของขั้นต่ำ
import './stock-cell.css';

const CIRCLE = 2 * Math.PI * 21;

// tone = good | low | out
export function stockCellHtml({ tone, quantity, minimum, unit, amount, h }) {
  const share = quantity <= 0 ? 0 : minimum > 0 ? Math.min(1, quantity / (minimum * 3)) : 1;
  const number = amount(quantity); const floor = minimum > 0 ? `ขั้นต่ำ ${amount(minimum)}` : 'ไม่กำหนดขั้นต่ำ';
  return `<div class="sc ${tone}"><span class="sc-ring"><svg viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="21"/><circle class="fill" cx="25" cy="25" r="21" stroke-dasharray="${(share * CIRCLE).toFixed(1)} 200"/></svg><strong class="${number.length > 4 ? 'long' : ''}">${number}</strong></span><span class="sc-text"><b>${h(unit)}</b><small>${floor}</small></span></div>`;
}
