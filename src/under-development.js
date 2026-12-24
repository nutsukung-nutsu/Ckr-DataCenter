// เมนูที่อยู่ระหว่างการพัฒนา: ผู้ใช้เห็นหน้าแจ้งสถานะ ส่วนผู้ทดสอบยังเปิดใช้งานได้
// เปิดให้ทุกคนใช้ตามปกติโดยลบชื่อเมนูออกจาก PAUSED (ซ่อนที่หน้าเว็บเท่านั้น สิทธิ์ข้อมูลเป็นไปตาม RLS)
import './under-development.css';

const PAUSED = ['materials'];
const TESTERS = ['super_admin', 'it_staff'];

export const isPaused = view => PAUSED.includes(view);
export const isTester = role => TESTERS.includes(role === 'asset_manager' ? 'it_staff' : role);
export const pausedTag = view => (isPaused(view) ? '<em class="ud-tag">กำลังพัฒนา</em>' : '');

export const testerNoteHtml = icon => `<div class="ud-note" role="status">${icon('construction', 20)}<span><strong>อยู่ระหว่างการพัฒนา</strong> ผู้ดูแลระบบและเจ้าหน้าที่ไอทีเปิดทดสอบได้ ผู้ใช้อื่นเห็นหน้าแจ้งสถานะ ข้อมูลที่บันทึกเป็นข้อมูลจริง</span></div>`;

export function renderPaused({ content, title, icon, renderIcons, goHome }) {
  content.innerHTML = `<section class="ud-page"><span class="ud-icon">${icon('construction', 46)}</span><span class="ud-status">อยู่ระหว่างการพัฒนา</span><h1>${title}</h1><p>ขณะนี้กำลังปรับปรุงระบบให้พร้อมใช้งาน เมื่อเปิดให้บริการแล้วจะใช้งานได้จากเมนูเดิม</p><button type="button" class="button primary">${icon('house', 18)} กลับหน้าแรก</button></section>`;
  content.querySelector('button').addEventListener('click', goHome); renderIcons();
}
