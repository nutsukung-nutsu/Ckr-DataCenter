// เปลี่ยนหน้าโดยไม่กระพริบ: ถ้าหน้าใหม่ยังรอข้อมูล ให้หน้าเดิมค้างไว้ก่อน แล้วสลับทันทีที่หน้าใหม่พร้อม
import './page-swap.css';

// หน้าใหม่ที่ยังรอข้อมูลต้องว่างอยู่ หรือมีข้อความกำลังโหลดที่ใช้ class เหล่านี้
const LOADING = '.materials-loading,.ir-loading,.page-loading';
const MAX_HOLD = 4000; // เน็ตช้ากว่านี้ให้เห็นข้อความกำลังโหลดแทน
const isLoading = content => !content.childElementCount || Boolean(content.querySelector(LOADING));

// เก็บเนื้อหาหน้าเดิมไว้ก่อนวาดโครงหน้าใหม่
export function takePage() {
  const old = document.querySelector('.page-hold') || document.querySelector('#content');
  if (!old?.childElementCount || (old.id === 'content' && isLoading(old))) return null;
  const hold = document.createElement('div');
  hold.className = 'content page-hold'; hold.inert = true; hold.setAttribute('aria-hidden', 'true');
  hold.append(...old.childNodes);
  return hold;
}

export function showPage(hold, scrollY) {
  const content = document.querySelector('#content');
  if (!hold || !isLoading(content)) { window.scrollTo(0, scrollY); return; }
  const before = window.scrollY;
  // วางหน้าเดิมไว้หลังหน้าใหม่ เพื่อให้การค้นหาด้วย id เจอของหน้าใหม่ก่อน
  content.after(hold); content.classList.add('is-waiting');
  window.scrollTo(0, before);
  const swap = () => {
    observer.disconnect(); clearTimeout(timer);
    if (!content.isConnected) return; // เปลี่ยนไปหน้าอื่นแล้ว
    hold.remove(); content.classList.remove('is-waiting');
    window.scrollTo(0, scrollY);
  };
  const observer = new MutationObserver(() => { if (!isLoading(content)) swap(); });
  observer.observe(content, { childList: true, subtree: true });
  const timer = setTimeout(swap, MAX_HOLD);
}
