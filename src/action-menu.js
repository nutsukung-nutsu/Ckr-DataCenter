// ปุ่ม "จัดการ" ที่เปิดรายการคำสั่งของแถว ใช้ popover ของเบราว์เซอร์ เมนูจึงไม่ถูกตารางตัดขอบ
// items = [{ tone, icon, label, attributes, disabled, reason }] โดย attributes คือ data-* ที่หน้านั้นผูกคำสั่งไว้
import './action-menu.css';

export function actionMenuHtml(id, name, items, { icon, h }) {
  const menu = `am-${h(id)}`;
  return `<button type="button" class="am-button" popovertarget="${menu}" aria-haspopup="menu" aria-label="จัดการ ${h(name)}">จัดการ ${icon('chevron-down', 17)}</button><div class="am-menu" id="${menu}" popover role="menu" aria-label="จัดการ ${h(name)}">${items.map(item => `<button type="button" role="menuitem" class="am-item ${item.tone}" ${item.attributes} ${item.disabled ? 'disabled' : ''}><i>${icon(item.icon, 18)}</i><span>${item.label}${item.disabled && item.reason ? `<small>${item.reason}</small>` : ''}</span></button>`).join('')}</div>`;
}

export function bindActionMenus(root) {
  root.querySelectorAll('.am-menu').forEach(menu => {
    const button = menu.previousElementSibling; const items = [...menu.querySelectorAll('.am-item:not(:disabled)')];
    const hide = () => { if (menu.isConnected && menu.matches(':popover-open')) menu.hidePopover(); };
    menu.addEventListener('toggle', event => {
      const open = event.newState === 'open'; button.classList.toggle('open', open);
      if (!open) { menu.classList.remove('placed'); window.removeEventListener('scroll', hide, true); window.removeEventListener('resize', hide); return; }
      const at = button.getBoundingClientRect(); const below = innerHeight - at.bottom >= menu.offsetHeight + 14 || at.top < menu.offsetHeight + 14;
      menu.style.top = `${below ? at.bottom + 6 : at.top - menu.offsetHeight - 6}px`; menu.style.left = `${Math.max(10, Math.min(at.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 10))}px`;
      menu.classList.add('placed'); items[0]?.focus({ preventScroll: true });
      window.addEventListener('scroll', hide, { capture: true, passive: true }); window.addEventListener('resize', hide);
    });
    menu.addEventListener('click', event => { if (event.target.closest('.am-item')) hide(); }, true);
    menu.addEventListener('keydown', event => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (!step) return; event.preventDefault();
      items[(items.indexOf(document.activeElement) + step + items.length) % items.length]?.focus();
    });
  });
}
