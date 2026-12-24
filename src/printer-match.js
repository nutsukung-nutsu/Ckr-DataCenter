// จับคู่หมึกและดรัมในคลังกับเครื่องพิมพ์ในทะเบียนครุภัณฑ์
import { PRINTER_MODELS } from './printer-models.js';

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
  if (/DUPLO/.test(source)) for (const [, digits] of source.matchAll(/G(\d{2})(?!\d)/g)) codes.add(`G${digits}`);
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

const fits = (asset, name) => inSeries(nameOf(asset), name) || nameHasModel(nameOf(asset), modelKey(name));
const usesCode = (asset, codes) => [...supplyCodes(`${asset.ink_model || ''} | ${asset.drum_model || ''}`)].some(code => codes.has(code));

export const sameModel = (a, b) => compact(a) === compact(b);
// รุ่นที่ควรเติมให้จากรหัสในชื่อวัสดุ: ตารางรุ่นก่อน ตามด้วยเครื่องในทะเบียนที่บันทึกว่าใช้รหัสนี้
export function suggestModels(itemName, assets) {
  const codes = supplyCodes(itemName); const result = [];
  const add = (name, from) => { if (!result.some(model => sameModel(model.name, name))) result.push({ name, from }); };
  codes.forEach(code => (PRINTER_MODELS[code] || []).forEach(name => add(name, 'guide')));
  const guide = result.map(model => model.name);
  assets.filter(asset => !RETIRED.includes(asset.status) && usesCode(asset, codes) && !guide.some(name => fits(asset, name)))
    .forEach(asset => { const name = [asset.name, asset.brand].find(text => /\d/.test(text || '')); if (name) add(name.replace(/,/g, ' ').trim(), 'register'); });
  return result;
}

// เครื่องที่ใช้วัสดุนี้: ทะเบียนบันทึกว่าใช้รหัสนี้ หรือเป็นรุ่นที่ระบุไว้ว่าใช้ได้
export function machinesFor(item, assets) {
  const codes = supplyCodes(item.name); const names = modelList(item.compatible_models);
  const found = assets.filter(asset => {
    return usesCode(asset, codes) || names.some(name => fits(asset, name));
  });
  const active = found.filter(asset => !RETIRED.includes(asset.status));
  const groups = new Map();
  active.forEach(asset => { const name = asset.department || 'ไม่ระบุหน่วยงาน'; groups.set(name, [...(groups.get(name) || []), asset]); });
  // รุ่นตรงกัน แต่ทะเบียนบันทึกหมึกหรือดรัมเป็นรหัสอื่น ให้ผู้ใช้ตรวจ
  const differs = asset => codes.size > 0 && supplyCodes(`${asset.ink_model || ''} | ${asset.drum_model || ''}`).size > 0 && !usesCode(asset, codes);
  return {
    differs, active, retired: found.filter(asset => RETIRED.includes(asset.status)),
    departments: [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'th')),
    models: names.map(name => ({ name, owned: active.filter(asset => fits(asset, name)).length })).sort((a, b) => (b.owned > 0) - (a.owned > 0)),
  };
}
