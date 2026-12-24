// จับคู่หมึกและดรัมในคลังกับเครื่องพิมพ์ในทะเบียนครุภัณฑ์
// รหัสที่ใช้แทนกันได้: ความจุต่างกันหรือชื่อเรียกต่างกัน แต่ใส่เครื่องชุดเดียวกัน
const SAME = { TN2130: 'TN2150', TN2360: 'TN2380', TN2460: 'TN2480', TN263: 'TN267', DR2380: 'DR2355' };
const RETIRED = ['แทงจำหน่าย', 'จำหน่ายแล้ว'];
const compact = value => String(value || '').toUpperCase().replace(/[\s-]+/g, '');

export const isPrinterSupply = type => /หมึกพิมพ์|ดรัม/.test(String(type || ''));

// รหัสหมึก/ดรัมที่อยู่ในข้อความ เช่น "หมึก Hp CE2 85A" และ "85A (CE285A)" ได้ 85A เหมือนกัน
export function supplyCodes(text) {
  const source = compact(text); const codes = new Set();
  for (const [, prefix, digits] of source.matchAll(/(TN|DR|GT|GL|CL|PG|CT|T)(\d{2,6})/g)) codes.add(SAME[prefix + digits] || prefix + digits);
  for (const [, digits] of source.matchAll(/W(1\d{2})\dA/g)) codes.add(`${digits}A`);
  for (const [, digits, kind] of source.matchAll(/C[BEF]\d(\d{2})([AX])/g)) codes.add(digits + kind);
  for (const [, digits, kind] of String(text || '').toUpperCase().matchAll(/(?<![A-Z\d])(\d{2,3})([AX])(?![A-Z\d])/g)) codes.add(digits + kind);
  return codes;
}

export const modelList = text => String(text || '').split(/[,\n]+/).map(name => name.trim()).filter(Boolean);
// รหัสรุ่นท้ายชื่อ เช่น "HP LaserJet Pro P1102" ได้ P1102 (สั้นเกินไปจะไม่ใช้เทียบ เพราะอาจตรงกับเครื่องอื่น)
const modelKey = name => { const key = compact(String(name).split(/\s+/).filter(word => /\d/.test(word)).at(-1)); return key.length >= 4 ? key : ''; };
// "HP Smart Tank 500 series" คือทุกรุ่น 5xx
function inSeries(assetName, name) {
  const [, base, digit, zeros] = /^(.*?)(\d)(0+) series$/i.exec(name) || [];
  return Boolean(base) && new RegExp(`${compact(base)}${digit}\\d{${zeros.length}}(?!\\d)`).test(compact(assetName));
}
function nameHasModel(assetName, key) {
  const source = compact(assetName); const at = key ? source.indexOf(key) : -1;
  return at >= 0 && !/\d/.test(source[at + key.length] || '') && !(/^\d/.test(key) && /\d/.test(source[at - 1] || ''));
}
const nameOf = asset => `${asset.name || ''} ${asset.brand || ''}`;

// เครื่องที่ใช้วัสดุนี้: ดูช่องหมึกและดรัมในทะเบียนก่อน ถ้าทะเบียนยังไม่ได้กรอก จึงเทียบจากชื่อรุ่น
export function machinesFor(item, assets) {
  const codes = supplyCodes(item.name); const names = modelList(item.compatible_models);
  const fits = (asset, name) => inSeries(nameOf(asset), name) || nameHasModel(nameOf(asset), modelKey(name));
  const found = assets.filter(asset => {
    const recorded = `${asset.ink_model || ''} | ${asset.drum_model || ''}`;
    if (asset.ink_model || asset.drum_model) return [...supplyCodes(recorded)].some(code => codes.has(code));
    return names.some(name => fits(asset, name));
  });
  const active = found.filter(asset => !RETIRED.includes(asset.status));
  const groups = new Map();
  active.forEach(asset => { const name = asset.department || 'ไม่ระบุหน่วยงาน'; groups.set(name, [...(groups.get(name) || []), asset]); });
  return {
    active, retired: found.filter(asset => RETIRED.includes(asset.status)),
    departments: [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'th')),
    models: names.map(name => ({ name, owned: active.filter(asset => fits(asset, name)).length })).sort((a, b) => (b.owned > 0) - (a.owned > 0)),
  };
}
