// เมนูที่อยู่ระหว่างการพัฒนา: ทุกสิทธิ์เห็นหน้าแจ้งสถานะแทนหน้าใช้งาน ข้อมูลเดิมในฐานข้อมูลไม่ถูกแตะ
// เปิดใช้งานอีกครั้งโดยลบชื่อเมนูออกจาก PAUSED
import './under-development.css';

const PAUSED = ['materials'];
// สำหรับผู้พัฒนา: เว็บตัวอย่างหรือเครื่องตนเองเปิดเมนูที่ปิดไว้ได้ด้วย ?test=ชื่อเมนู ใช้กับเว็บจริงไม่ได้
const TESTING = location.hostname !== 'ckr-datacenter.pages.dev' && new URLSearchParams(location.search).get('test');

export const isPaused = view => PAUSED.includes(view) && view !== TESTING;
export const pausedTag = view => (isPaused(view) ? '<em class="ud-tag">กำลังพัฒนา</em>' : '');

export function renderPaused({ content, title, icon, renderIcons, goHome }) {
  content.innerHTML = `<section class="ud-page"><span class="ud-icon">${icon('construction', 46)}</span><span class="ud-status">อยู่ระหว่างการพัฒนา</span><h1>${title}</h1><p>ขณะนี้กำลังปรับปรุงระบบให้พร้อมใช้งาน เมื่อเปิดให้บริการแล้วจะใช้งานได้จากเมนูเดิม</p><button type="button" class="button primary">${icon('house', 18)} กลับหน้าแรก</button></section>`;
  content.querySelector('button').addEventListener('click', goHome); renderIcons();
}
