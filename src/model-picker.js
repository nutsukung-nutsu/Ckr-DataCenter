// ช่อง "ใช้กับเครื่องพิมพ์รุ่น": เติมรุ่นเครื่องเองจากรหัสในชื่อวัสดุ และยังเพิ่มหรือลบเองได้
import { modelList, sameModel, suggestModels, supplyCodes } from './printer-match.js';

export function modelPicker({ box, value, getAssets, icon, renderIcons, escapeHtml: h, onChange }) {
  let models = modelList(value).map(name => ({ name, from: '' }));
  const removed = new Set(); // รุ่นที่ผู้ใช้เอาออก จะไม่เติมกลับให้เอง
  let codes = null; let found = [];
  box.innerHTML = `<input type="hidden" name="compatible_models"><p class="mp-note" role="status" hidden></p><ul class="mp-list"></ul>
    <div class="mp-add"><input type="text" maxlength="120" placeholder="พิมพ์รุ่นอื่นเพิ่มเอง เช่น HP LaserJet Pro P1102" aria-label="เพิ่มรุ่นเครื่องพิมพ์"><button type="button" class="button secondary">${icon('plus', 15)} เพิ่ม</button></div>`;
  const hidden = box.querySelector('[type=hidden]'); const note = box.querySelector('.mp-note'); const rows = box.querySelector('.mp-list'); const input = box.querySelector('.mp-add input');
  const has = name => models.some(model => sameModel(model.name, name));
  const missing = () => found.filter(model => !has(model.name));

  function draw() {
    hidden.value = models.map(model => model.name).join(', ');
    const auto = models.filter(model => model.from).length; const more = missing().length; const code = [...(codes || [])].join(', ');
    note.hidden = !code; note.className = `mp-note ${found.length ? '' : 'none'}`;
    note.innerHTML = !found.length ? `${icon('info', 15)}<span>ยังไม่มีข้อมูลรุ่นเครื่องของรหัส ${h(code)} พิมพ์เพิ่มเองได้</span>`
      : `${icon('sparkles', 15)}<span>${auto ? `เติมให้ ${auto} รุ่นจากรหัส ${h(code)}` : more ? `พบเพิ่มอีก ${more} รุ่นจากรหัส ${h(code)}` : `ครบทุกรุ่นที่พบจากรหัส ${h(code)}`}</span>${more ? '<button type="button" data-fill>เติมให้ครบ</button>' : ''}`;
    rows.innerHTML = models.map((model, index) => `<li class="${model.from ? 'auto' : ''}">${icon('printer', 16)}<span>${h(model.name)}${model.from === 'register' ? '<small>จากทะเบียนครุภัณฑ์</small>' : ''}</span><button type="button" data-remove="${index}" aria-label="เอา ${h(model.name)} ออก">${icon('x', 14)}</button></li>`).join('');
    rows.hidden = !models.length;
    onChange?.(hidden.value); renderIcons();
  }
  function fill(all) {
    if (all) removed.clear();
    models.push(...missing().filter(model => !removed.has(model.name)));
  }
  function add() {
    modelList(input.value).forEach(name => { if (!has(name)) models.push({ name, from: '' }); });
    input.value = ''; draw(); input.focus();
  }
  box.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove]');
    if (remove) { const [model] = models.splice(Number(remove.dataset.remove), 1); removed.add(model.name); draw(); }
    else if (event.target.closest('[data-fill]')) { fill(true); draw(); }
    else if (event.target.closest('.mp-add button')) add();
  });
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); add(); } });

  return {
    // เรียกเมื่อเปิดฟอร์มและทุกครั้งที่ชื่อเปลี่ยน
    update(name) {
      const next = supplyCodes(name); const key = [...next].sort().join();
      if (codes && key === [...codes].sort().join()) return onChange?.(hidden.value);
      const opening = !codes; codes = next; found = suggestModels(name, getAssets());
      // รุ่นที่ระบบเติมจากรหัสเดิมไม่ใช้กับรหัสใหม่ ส่วนรุ่นที่ผู้ใช้ใส่เองคงไว้
      models = models.filter(model => !(model.from || model.known) || found.some(other => sameModel(other.name, model.name)));
      models.forEach(model => { model.known = found.some(other => sameModel(other.name, model.name)); });
      if (!opening || !models.length) fill(false);
      draw();
    },
    // ข้อความที่พิมพ์ค้างไว้โดยยังไม่กดเพิ่ม ให้นับด้วยตอนบันทึก
    commit() { if (input.value.trim()) { modelList(input.value).forEach(name => { if (!has(name)) models.push({ name, from: '' }); }); input.value = ''; draw(); } },
    get found() { return found.length > 0; },
  };
}
