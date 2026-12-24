// ภาพวัสดุหลายภาพ เก็บในช่องเดิม คั่นด้วยการขึ้นบรรทัดใหม่ ภาพแรกคือภาพหลัก
export const MAX_PHOTOS = 5;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const split = value => String(value || '').split('\n').map(text => text.trim()).filter(Boolean);
export const joinPhotos = list => list.join('\n') || null;
export function photosOf(item) {
  const local = split(item?.image_data);
  return local.length ? local.map(data => ({ data })) : split(item?.image_path).map(path => ({ path }));
}
export function photoImg(photo, h) {
  return `<img class="material-thumb" ${photo.path ? `data-image-path="${h(photo.path)}"` : `src="${h(photo.data || photo.url)}"`} alt="" />`;
}

// ย่อภาพก่อนเก็บในเบราว์เซอร์ (หน้าตัวอย่าง) เพราะพื้นที่เก็บมีจำกัด
export async function shrinkPhoto(file, side = 900) {
  const bitmap = await createImageBitmap(file); const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const paint = canvas.getContext('2d'); paint.fillStyle = '#fff'; paint.fillRect(0, 0, canvas.width, canvas.height); paint.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

// ---------- ภาพใหญ่ในหน้ารายละเอียด: ปัดหรือกดลูกศรเพื่อเลื่อน กดภาพเพื่อดูเต็มจอ ----------
export function galleryHtml(item, { icon, h }) {
  const photos = photosOf(item); const many = photos.length > 1;
  return `<div class="ms-gallery"><div class="ms-photo"><div class="ms-track">${photos.map((photo, n) => `<button type="button" class="ms-slide" data-slide="${n}" aria-label="ดูภาพขนาดเต็ม ${many ? `ภาพที่ ${n + 1}` : ''} ${h(item.name)}">${photoImg(photo, h)}</button>`).join('')}</div>${many ? `<button type="button" class="ms-nav prev" aria-label="ภาพก่อนหน้า">${icon('chevron-left', 22)}</button><button type="button" class="ms-nav next" aria-label="ภาพถัดไป">${icon('chevron-right', 22)}</button><span class="ms-photo-n">1 / ${photos.length}</span>` : ''}<span class="ms-photo-zoom">${icon('maximize-2', 15)} ดูภาพเต็ม</span></div>${many ? `<div class="ms-strip">${photos.map((photo, n) => `<button type="button" data-go="${n}" class="${n ? '' : 'on'}" aria-label="ไปภาพที่ ${n + 1}">${photoImg(photo, h)}</button>`).join('')}</div>` : ''}</div>`;
}
export function bindGallery(root, viewPhoto) {
  const track = root.querySelector('.ms-track'); if (!track) return;
  const slides = [...track.children]; const strip = [...root.querySelectorAll('.ms-strip [data-go]')]; let at = 0;
  const mark = n => { at = n; strip.forEach((button, k) => button.classList.toggle('on', k === n)); const count = root.querySelector('.ms-photo-n'); if (count) count.textContent = `${n + 1} / ${slides.length}`; };
  const go = n => { const next = (n + slides.length) % slides.length; track.scrollTo({ left: next * track.clientWidth, behavior: 'smooth' }); mark(next); };
  let settle; track.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(() => mark(Math.round(track.scrollLeft / track.clientWidth)), 90); }, { passive: true });
  root.querySelector('.ms-nav.prev')?.addEventListener('click', () => go(at - 1)); root.querySelector('.ms-nav.next')?.addEventListener('click', () => go(at + 1));
  strip.forEach((button, n) => button.addEventListener('click', () => go(n)));
  slides.forEach((slide, n) => slide.addEventListener('click', () => {
    const sources = slides.map(entry => entry.querySelector('img').src); if (sources[n]) viewPhoto?.(sources.filter(Boolean), sources.slice(0, n).filter(Boolean).length);
  }));
}

// ---------- ช่องภาพในฟอร์ม ----------
export function photoField({ box, item, icon, renderIcons, h, toast, afterDraw }) {
  const photos = photosOf(item);
  box.innerHTML = `<div class="image-actions"><button type="button" class="image-action image-action-camera" data-camera>${icon('camera', 16)} ถ่ายรูปใหม่</button><button type="button" class="image-action" data-choose>${icon('images', 16)} เลือกจากเครื่อง</button></div><input type="file" id="material-image" accept="${TYPES.join(',')}" multiple hidden /><input type="file" id="material-camera" accept="${TYPES.join(',')}" capture="environment" hidden /><div class="mph" tabindex="0"></div><small class="mph-help"></small>`;
  const area = box.querySelector('.mph'); const [choose, camera] = box.querySelectorAll('input');
  const drop = photo => { if (photo.url) URL.revokeObjectURL(photo.url); };
  function draw() {
    area.innerHTML = photos.map((photo, n) => `<figure class="${n ? '' : 'main'}">${photoImg(photo, h)}${n ? `<button type="button" class="mph-main" data-main="${n}">ตั้งเป็นภาพหลัก</button>` : '<figcaption>ภาพหลัก</figcaption>'}<button type="button" class="mph-remove" data-remove="${n}" aria-label="นำภาพที่ ${n + 1} ออก">${icon('x', 15)}</button></figure>`).join('') || `<span class="mph-empty">${icon('clipboard', 16)} วางรูปด้วย Ctrl+V หรือเลือกรูป JPG, PNG, WebP ไม่เกิน 10 MB</span>`;
    box.querySelector('.mph-help').textContent = `ใส่แล้ว ${photos.length} จาก ${MAX_PHOTOS} ภาพ`;
    box.querySelectorAll('.image-action').forEach(button => { button.disabled = photos.length >= MAX_PHOTOS; });
    renderIcons(); afterDraw?.();
  }
  function add(files) {
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) { toast(`ใส่ได้สูงสุด ${MAX_PHOTOS} ภาพ`, true); break; }
      if (!TYPES.includes(file.type) || file.size > 10 * 1024 * 1024) { toast('เลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB', true); continue; }
      photos.push({ file, url: URL.createObjectURL(file) });
    }
    draw();
  }
  box.querySelector('[data-choose]').addEventListener('click', () => choose.click()); box.querySelector('[data-camera]').addEventListener('click', () => camera.click());
  [choose, camera].forEach(input => input.addEventListener('change', () => { add([...input.files]); input.value = ''; }));
  area.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove]'); const main = event.target.closest('[data-main]');
    if (remove) drop(photos.splice(Number(remove.dataset.remove), 1)[0]); else if (main) photos.unshift(photos.splice(Number(main.dataset.main), 1)[0]); else return;
    draw();
  });
  draw();
  return { photos, add, destroy: () => photos.forEach(drop) };
}
