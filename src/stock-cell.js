// ช่องคงเหลือในตารางวัสดุ (หน้าตัวอย่าง: เลือกแบบด้วย ?st=a|b|c)
import './stock-cell.css';

const STYLE = { a: 'a', b: 'b', c: 'c' }[new URLSearchParams(location.search).get('st')] || 'a';
const STEPS = 5; const CIRCLE = 2 * Math.PI * 21;

// tone = ok | low | out, เกจเต็มเมื่อมีของ 3 เท่าของขั้นต่ำ
export function stockCellHtml({ tone, quantity, minimum, unit, amount, h }) {
  const share = quantity <= 0 ? 0 : minimum > 0 ? Math.min(1, quantity / (minimum * 3)) : 1;
  const number = amount(quantity); const floor = minimum > 0 ? `ขั้นต่ำ ${amount(minimum)}` : 'ไม่กำหนดขั้นต่ำ';
  if (STYLE === 'b') {
    const on = quantity > 0 ? Math.max(1, Math.round(share * STEPS)) : 0;
    return `<div class="sc sc-b ${tone}"><span class="sc-line"><strong>${number}</strong> ${h(unit)}</span><span class="sc-steps" aria-hidden="true">${Array.from({ length: STEPS }, (_, index) => `<i class="${index < on ? 'on' : ''}"></i>`).join('')}</span><small>${floor}</small></div>`;
  }
  if (STYLE === 'c') return `<div class="sc sc-c ${tone}"><span class="sc-ring"><svg viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="21"/><circle class="fill" cx="25" cy="25" r="21" stroke-dasharray="${(share * CIRCLE).toFixed(1)} 200"/></svg><strong class="${number.length > 4 ? 'long' : ''}">${number}</strong></span><span class="sc-text"><b>${h(unit)}</b><small>${floor}</small></span></div>`;
  return `<div class="sc sc-a ${tone}"><span class="sc-box"><strong>${number}</strong><b>${h(unit)}</b></span><small>${floor}</small></div>`;
}
