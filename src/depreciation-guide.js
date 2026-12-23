// เนื้อหา Pop-up คู่มือค่าเสื่อมราคา อายุและตัวอย่างอ่านจากสูตรจริงใน reports-data.js เพื่อไม่ให้คู่มือกับผลคำนวณต่างกัน
import { thDate } from './borrow-store.js';
import { LIFE_YEARS, lifeOf, depreciation, schedule } from './reports-data.js';

const MANUAL = 'https://opdc.prd.go.th/th/file/get/file/20210715e4faffcb8e5c16f5d32b2619c939ac40125252.pdf';
const baht = n => n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const link = (href, title, sub, icon) => `<a class="rp-link" href="${href}" target="_blank" rel="noopener noreferrer">${icon('file-text', 20)}<span><b>${title}</b><small>${sub}</small></span>${icon('external-link', 16)}</a>`;

export function guideHtml(icon) {
  const demo = depreciation({ price: 24000, received_date: '2024-10-24' }, 'คอมพิวเตอร์', '2025-09-30');
  const lives = [...Object.entries(LIFE_YEARS), ['หมวดอื่น ๆ', lifeOf('')]];
  return `<div class="rp-guide">
    <h3>วิธีคำนวณ</h3>
    <p class="rp-formula">ค่าเสื่อมต่อเดือน = (ราคาทุน − 1 บาท) ÷ (อายุการใช้งาน × 12 เดือน)</p>
    <ul>
      <li><b>เริ่มคิดเมื่อใด:</b> ได้รับวันที่ 1–15 คิดเต็มเดือนนั้น ได้รับตั้งแต่วันที่ 16 เริ่มคิดเดือนถัดไป ถ้ายังไม่มีวันที่ได้รับ ระบบประมาณจากวันที่ 1 ต.ค. ของปีงบประมาณที่บันทึก</li>
      <li><b>เมื่อคิดครบอายุ:</b> คงมูลค่าไว้ 1 บาท เพื่อให้ยังอยู่ในทะเบียนจนกว่าจะแทงจำหน่าย</li>
      <li><b>ราคาขั้นต่ำต่อหน่วย:</b> ได้มาตั้งแต่ปีงบประมาณ 2563 ต้องมีราคา 10,000 บาทขึ้นไป (ปี 2546–2562 ใช้ 5,000 บาท ปี 2540–2545 ใช้ 30,000 บาท ก่อนปี 2540 ไม่คิดค่าเสื่อม) ต่ำกว่านี้ไม่คิดค่าเสื่อม แต่ยังบันทึกในทะเบียน</li>
    </ul>
    <h3>อายุการใช้งานตามหมวด</h3>
    <div class="ir-table-wrap"><table class="ir-table"><thead><tr><th>หมวดครุภัณฑ์</th><th>อายุ (ปี)</th><th>อัตราต่อปี</th></tr></thead><tbody>${lives.map(([name, years]) => `<tr><td>${name}</td><td class="ir-num">${years}</td><td class="ir-num">${(100 / years).toLocaleString('th-TH', { maximumFractionDigits: 2 })}%</td></tr>`).join('')}</tbody></table></div>
    <p class="rp-note">เป็นอายุขั้นต่ำ เครื่องจักรกลการเกษตรและโรงงานใช้ 3 ปี เครื่องกำเนิดไฟฟ้าใช้ 20 ปี และอาคารชั่วคราวใช้ 8 ปี งานพัสดุแก้อายุเป็นรายชิ้นได้ในฟอร์มครุภัณฑ์</p>
    <h3>ตัวอย่างการคำนวณ</h3>
    <p>เครื่องคอมพิวเตอร์ราคา ${baht(demo.cost)} บาท ได้รับวันที่ ${thDate(demo.got)} อายุ ${demo.life} ปี เริ่มคิดเดือน พ.ย. 2567 ค่าเสื่อมเดือนละ ${baht((demo.cost - 1) / demo.months)} บาท</p>
    <div class="ir-table-wrap"><table class="ir-table"><thead><tr><th>ปีงบประมาณ</th><th>ค่าเสื่อมประจำปี</th><th>ค่าเสื่อมสะสม</th><th>มูลค่าสุทธิ</th></tr></thead><tbody>${schedule(demo).map(y => `<tr><td class="ir-num">${y.fy}</td><td class="rp-r">${baht(y.year)}</td><td class="rp-r">${baht(y.total)}</td><td class="rp-r">${baht(y.net)}</td></tr>`).join('')}</tbody></table></div>
    <h3>เอกสารอ้างอิง</h3>
    ${link(MANUAL, 'คู่มือการบันทึกทะเบียนคุมทรัพย์สิน และการคำนวณค่าเสื่อมราคาสินทรัพย์ถาวร', 'กองคลัง กรมประชาสัมพันธ์ มิ.ย. 2562 · PDF · อ้างหนังสือ กค 0403.3/ว 238 (9 ก.ย. 2557) และ กค 0410.3/ว 43 (29 ม.ค. 2562)', icon)}
    <p class="rp-note">ควรให้งานพัสดุหรือการเงินยืนยันหลักเกณฑ์ของวิทยาลัยก่อนนำตัวเลขไปใช้</p>
  </div>`;
}
