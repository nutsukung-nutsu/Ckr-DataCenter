// คลังวัสดุ: เลือกหมวด/ประเภททางซ้าย รายการทางขวา มีโหมดนับยอดสำหรับกรอกทีละหลายรายการ
import { artFor } from './material-art.js';
import { photosOf, photoImg, joinPhotos, shrinkPhoto, galleryHtml, bindGallery, photoField } from './material-photos.js';
import './materials.css';
import { columnSort } from './column-sort.js';
import { prettySelects } from './pretty-select.js';
import { pageSlice, mountFooter } from './table-pager.js';
import { can } from './roles.js';
import { csvPreview } from './csv-preview.js';
import { MATERIAL_SEED } from './materials-seed.js';
import { isPrinterSupply, machinesFor } from './printer-match.js';
import { modelPicker } from './model-picker.js';
import { EXPIRY, addYears, bindDateFields, byExpiry, consumeLots, dateError, dateFieldsHtml, expiryKey, isDated, leftText, lotsOf, nextLots, thaiDate, today } from './material-lots.js';
import { openCount, openEasyIssue, openReceive, taskCardsHtml } from './material-easy.js';
import { SLIP_VIEWS, fiscalYear, inSlipStore, isWaiting, openIssue, openPicker, openSlip, printSlip, slipNumber, slipView, slipsHtml } from './material-issue.js';
import { notOpened, rowsForStores, sameInAllStores, sharedPart, splitRows, stockPart } from './material-shared.js';
import { actionMenuHtml, bindActionMenus } from './action-menu.js';
import { categoryLook, typeIcon } from './material-icons.js';
import { stockCellHtml } from './stock-cell.js';

const DEMO_KEY = 'bcn-ckr-demo-material-list-v3';
const STOCK_KEY = 'bcn-ckr-demo-material-stock-v3';
const MOVEMENT_KEY = 'bcn-ckr-demo-material-movements-v3';
const LOT_KEY = 'bcn-ckr-demo-material-lots-v3';
const SLIP_KEY = 'bcn-ckr-demo-material-slips-v3';
const LIVE_HOST = 'ckr-datacenter.pages.dev';
const DEMO = location.hostname !== LIVE_HOST && new URLSearchParams(location.search).has('demo'); // เว็บตัวอย่าง ?demo ใช้ข้อมูลสมมุติเสมอ
const ALL = 'ทั้งหมด';
const OTHER = 'ไม่ระบุประเภท';
let materials = [];
let movements = [];
let lots = []; // รอบรับเข้าที่มีวันที่รับและวันหมดอายุ
let lotsReady = true; // ฐานข้อมูลมีตารางของ migration 202612240003 แล้ว
let slips = []; // ใบเบิก
let allocReady = false; // จัดสรรให้หน่วยงานได้ (migration 202612240006)
let slipKind = ''; // กรองใบ: '' = ทุกแบบ หรือ waiting, issue, sent, received
let storesReady = false; // แยกคลังตามหน่วยงานและมีใบเบิก (migration 202612240004)
let shared = false; // ทุกคลังใช้รายการและภาพจากรายการกลาง (migration 202612240005)
let viewAsStore = false; // หน้าตัวอย่าง: ลองดูแบบผู้ลงข้อมูลหน่วยงานของคลังที่เปิดอยู่
let store = ''; // คลังของหน่วยงานที่เปิดอยู่
const chosen = new Set(); // รหัสวัสดุที่เลือกไว้เพื่อเบิก
let ownOnly = false; // แสดงเฉพาะวัสดุที่คลังนี้เคยมียอด ยกเว้นตอนนับยอดและแท็บรายการกลาง
const listedInStore = () => (storesReady ? materials.filter(item => item.department === store) : materials);
const inStore = () => (ownOnly ? listedInStore().filter(item => statusOf(item) !== 'none') : listedInStore());
let tab = 'items'; // items = รายการวัสดุ, lots = วันที่รับและวันหมดอายุ, slips = ใบเบิก, catalog = รายการกลาง (เฉพาะผู้ดูแลรายการ)
let expiry = ''; // กรองจากการ์ดวันหมดอายุ
let query = '';
let picked = { category: ALL, type: '' }; // ที่เลือกในแถบซ้าย
let status = ''; // กรองจากการ์ดสรุป
let draft = null; // โหมดนับยอด: Map ของ id -> { counted, unit, minimum }
let mode = 'db'; // db = ฐานข้อมูลจริง, sample = ข้อมูลตัวอย่างในเบราว์เซอร์
let ready = true; // ฐานข้อมูลมีคอลัมน์ของ migration 202612240001 แล้ว
let activeContext;

function readLocal(key) {
  try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : null; }
  catch { return null; }
}
// รายการจริงจากไฟล์ Excel แต่ยอดและขั้นต่ำสมมุติขึ้นเพื่อให้เห็นทุกสถานะ
function sampleData() {
  const now = Date.now(); const samples = [18, 6, 2, 0, 24, null, 9, 3, null, 12];
  const rows = MATERIAL_SEED.map(([sku, name, category, material_type, unit, reserved_for, compatible_models], index) => {
    const quantity = samples[(index * 7 + Math.floor(index / 10)) % samples.length];
    const at = new Date(now - (index % 9) * 86400000).toISOString();
    return { id: `mat-${sku}`, sku, name, category, material_type, unit, reserved_for, compatible_models, quantity: quantity ?? 0, minimum_quantity: quantity === null ? 0 : 5, counted_at: quantity === null ? null : at, location: quantity === null ? null : 'ห้องคลังวัสดุ', description: '', created_at: at, updated_at: at };
  });
  // ยอดตั้งต้น = ยอดคงเหลือ + ที่เบิกไป เพื่อให้ประวัติตรงกับยอด
  const opening = (sku, issued) => { const row = rows.find(item => item.sku === sku); if (!row.counted_at) Object.assign(row, { quantity: 8, minimum_quantity: 5, counted_at: row.updated_at, location: 'ห้องคลังวัสดุ' }); return row.quantity + issued; };
  const moves = [['OFF-001', 'issue', 3, 'งานสารบรรณ'], ['COM-002', 'issue', 1, 'งานการเงินและบัญชี'], ['OFF-057', 'issue', 4, 'งานการศึกษา'], ['OFF-001', 'receive', opening('OFF-001', 3), 'ยอดตั้งต้น'], ['COM-002', 'receive', opening('COM-002', 1), 'ยอดตั้งต้น'], ['OFF-057', 'receive', opening('OFF-057', 4), 'ยอดตั้งต้น']]
    .map(([sku, transaction_type, quantity, recipient], index) => ({ id: `mv-${index}`, material_id: `mat-${sku}`, transaction_type, quantity, recipient, created_at: new Date(now - index * 5400000).toISOString() }));
  return { rows, moves };
}
// วันที่สมมุติให้เห็นครบทุกสถานะ
function sampleLots(rows) {
  const ages = [[-700, 1], [-300, 1], [-320, 1], [-60, 2], [-15, 3], [-200, 0]]; const now = new Date();
  return rows.filter(item => isDated(item.category) && item.quantity > 0).flatMap((item, index) => {
    const lot = (quantity, [ago, years], part) => { const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ago); const received_on = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`; return { id: `lot-${item.id}-${part}`, material_id: item.id, received_on, expires_on: years ? addYears(received_on, years) : null, quantity, remaining: quantity }; };
    if (index % 6 === 5) return []; // บางรายการยังไม่ระบุวันที่
    const first = item.quantity >= 9 ? Math.floor(item.quantity / 3) : item.quantity; const list = [lot(first, ages[index % ages.length], 1)];
    if (first < item.quantity) list.push(lot(item.quantity - first, ages[(index + 3) % ages.length], 2));
    return list;
  });
}
// Supabase Storage รับเฉพาะอักษรอังกฤษและตัวเลขในชื่อไฟล์ ตัวอักษรไทยจึงถูกตัดออก
function safePath(value) {
  return String(value || '').normalize('NFKC').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item';
}
async function loadMaterialImages(context) {
  if (!context.supabase) return;
  const images = [...document.querySelectorAll('.material-thumb[data-image-path]')];
  await Promise.all(images.map(async image => {
    if (image.src) return;
    const { data, error } = await context.supabase.storage.from('inventory-material-images').createSignedUrl(image.dataset.imagePath, 1800);
    if (!error && data?.signedUrl && image.isConnected) image.src = data.signedUrl;
  }));
}
function saveLocal() {
  const { list, stock } = splitRows(materials);
  localStorage.setItem(DEMO_KEY, JSON.stringify(list));
  localStorage.setItem(STOCK_KEY, JSON.stringify(stock));
  localStorage.setItem(MOVEMENT_KEY, JSON.stringify(movements));
  localStorage.setItem(LOT_KEY, JSON.stringify(lots));
  localStorage.setItem(SLIP_KEY, JSON.stringify(slips));
}
const amount = value => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const stamp = value => value ? `${new Date(value).toLocaleDateString('th-TH', { dateStyle: 'medium' })} เวลา ${new Date(value).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : '—';
// Supply staff manage every store; department staff and IT only the store of a department assigned to them.
const OWN_STORE_ROLES = ['it_staff', 'dept_staff'];
const canManage = ({ supabase, userRole, userDepartments }) => viewAsStore || can('manageMaterials', userRole, Boolean(supabase))
  && (!supabase || !OWN_STORE_ROLES.includes(userRole) || (storesReady && Boolean(store) && (userDepartments || []).includes(store)));
// Moving stock to another department's store: the same roles that keep the shared list, from a store they manage.
const canAllocate = context => allocReady && shared && !viewAsStore && canManage(context) && can('allocateMaterials', context.userRole, Boolean(context.supabase));
// ผู้ที่จัดสรรได้ใช้การจัดสรรอย่างเดียว ส่วนหน่วยงานเบิกใช้จากคลังของตนเอง
const canIssue = context => canManage(context) && !canAllocate(context);
const allocationOnly = context => allocReady && canEditList(context);
// หน่วยงานใช้หน้าแบบง่าย: ปุ่มงานหลัก และเลือกวัสดุจากภาพ
const isEasy = context => shared && canManage(context) && !canEditList(context);
// The shared list (names, photos, details) belongs to administrators, IT and supply staff only.
const canEditList = context => (shared ? !viewAsStore && can('manageMaterialList', context.userRole, Boolean(context.supabase)) : canManage(context));
// คลังสมมุติในหน้าตัวอย่าง: วัสดุคอมพิวเตอร์อยู่กับไอที ที่เหลืออยู่กับพัสดุหรือหน่วยงานที่สงวนไว้ให้
const IT = 'งานเทคโนโลยีสารสนเทศ';
const sampleStore = item => (isDated(item.category) || Number(item.sku?.slice(4)) % 4 === 1 ? IT : item.reserved_for || 'งานพัสดุ');
const inThisStore = () => (storesReady ? { department: store } : {}); // วัสดุใหม่เป็นของคลังที่เปิดอยู่
// ยอดสมมุติ: ไอทีและพัสดุมีของตามไฟล์ หน่วยงานอื่นมีบางรายการ
function sampleStock(rows, departments) {
  const main = rows.filter(row => row.counted_at).map(row => ({ list_id: row.id, department: sampleStore(row), ...stockPart(row) }));
  const others = departments.filter(name => ![IT, 'งานพัสดุ'].includes(name)).flatMap((department, turn) => rows.filter((row, index) => index % 9 === turn % 9 && (!row.reserved_for || row.reserved_for === department))
    .map((row, index) => ({ list_id: row.id, department, quantity: [6, 3, 12, 0, 8][(index + turn) % 5], minimum_quantity: 3, location: 'ตู้วัสดุ', counted_at: row.created_at })));
  return [...main, ...others.filter(row => !main.some(held => held.list_id === row.list_id && held.department === row.department))];
}
// หน้าตัวอย่าง: ใบจัดสรรที่รอหน่วยงานกดรับ สร้างเมื่อคลังนั้นยังไม่เคยได้รับการจัดสรร
function addSampleInbox() {
  if (mode === 'db' || slips.some(slip => slip.kind === 'allocate' && slip.department === store)) return;
  const make = (from, turn, note, amounts) => {
    const rows = materials.filter(item => item.department === from && Number(item.quantity) > 0 && !item.reserved_for).filter((item, index) => index % 5 === turn).slice(0, amounts.length);
    const lines = rows.map((item, index) => ({ material_id: item.id, sku: item.sku, name: item.name, unit: item.unit, quantity: amounts[index] }));
    return { id: `slip-sample-${store}-${turn}`, kind: 'allocate', status: 'pending', number: slipNumber(turn + 1, today(), 'allocate'), store: from, department: store, requester: 'เจ้าหน้าที่ตัวอย่าง', issued_on: today(), purpose: note, created_at: new Date().toISOString(), lines, lots: rows.flatMap((item, index) => (isDated(item.category) ? [{ material_id: item.id, received_on: today(), expires_on: addYears(today(), 2), quantity: amounts[index] }] : [])) };
  };
  const other = store === IT ? 'งานพัสดุ' : IT; const main = store === 'งานพัสดุ' ? IT : 'งานพัสดุ';
  slips.unshift(...[make(main, 0, 'จัดสรรประจำเดือน', [5, 10, 2, 4]), make(other, 1, '', [2, 1])].filter(slip => slip.lines.length)); saveLocal();
}
const usesDb = context => mode === 'db' && Boolean(context.supabase && context.session?.user);
const typeOf = item => item.material_type || item.ink_type || OTHER;
const uniqueTh = values => [...new Set(values.filter(Boolean))].sort((a, b) => (a === 'อื่น ๆ') - (b === 'อื่น ๆ') || a.localeCompare(b, 'th'));
// เรียงตามลำดับในหน้าตั้งค่า ค่าที่มีเฉพาะในรายการวัสดุต่อท้าย
const inOrder = (reference, values) => { const list = reference || []; return [...list, ...uniqueTh(values.filter(value => !list.includes(value)))]; };
const categoryNames = () => inOrder(activeContext?.catalogs?.material_categories, materials.map(item => item.category));
const typeNames = category => inOrder(activeContext?.typesOf?.(category), materials.filter(item => item.category === category).map(item => item.material_type));
const unitNames = () => inOrder(activeContext?.catalogs?.material_units, materials.map(item => item.unit));
const locationNames = () => inOrder(activeContext?.catalogs?.material_locations, materials.map(item => item.location));
const usedCategories = () => categoryNames().filter(name => inStore().some(item => item.category === name));
const usedTypes = (category, list) => { const present = new Set(list.map(typeOf)); return inOrder(typeNames(category).filter(name => present.has(name)), [...present]); };

// จำนวนวัสดุที่ใช้ตัวเลือกแต่ละค่า และการเปลี่ยนชื่อตามหน้าตั้งค่าระบบ
const OPTION_COLUMNS = { material_categories: 'category', material_types: 'material_type', material_units: 'unit', material_locations: 'location' };
export async function loadMaterialsOnce(context) { await fetchMaterials(context); }
export const materialUseCount = (type, value) => new Set(materials.filter(item => item[OPTION_COLUMNS[type]] === value).map(item => item.list_id || item.id)).size;
export async function renameInMaterials(context, type, previous, next) {
  const column = OPTION_COLUMNS[type]; await fetchMaterials(context);
  if (usesDb(context)) { const { error } = await context.supabase.from(shared && column !== 'location' ? 'inventory_material_list' : 'inventory_materials').update({ [column]: next }).eq(column, previous); if (error) return error.message; }
  materials.forEach(item => { if (item[column] === previous) item[column] = next; });
  if (!usesDb(context)) saveLocal();
  if (type === 'material_categories' && picked.category === previous) picked.category = next;
  if (type === 'material_types' && picked.type === previous) picked.type = next;
  return '';
}

// <option> สำหรับรายการเลือกของระบบ (pretty-select)
function optionsHtml(h, values, selected, { icon = null, color = null, placeholder = '', count = null } = {}) {
  const list = selected && !values.includes(selected) ? [selected, ...values] : values;
  return `${placeholder ? `<option value="" data-placeholder>${h(placeholder)}</option>` : ''}${list.map(value => `<option value="${h(value)}" ${value === selected ? 'selected' : ''} ${icon ? `data-icon="${icon(value)}"` : ''} ${color ? `data-color="${color(value)}"` : ''} ${count ? `data-count="${count(value)}"` : ''}>${h(value)}</option>`).join('')}`;
}
// ค้นหาไม่สนช่องว่าง: พิมพ์ CE285A แล้วเจอ "CE2 85A"
const squash = value => String(value || '').toLocaleLowerCase().replace(/\s+/g, '');

const STATUS = {
  good: { label: 'เพียงพอ', icon: 'circle-check' },
  low: { label: 'ใกล้หมด', icon: 'triangle-alert' },
  out: { label: 'หมด', icon: 'package-x' },
  none: { label: 'ยังไม่ลงยอด', icon: 'clipboard-list' },
};
function statusOf(item) {
  const quantity = Number(item.quantity);
  if (ready && !item.counted_at && quantity === 0) return 'none';
  if (quantity === 0) return 'out';
  return quantity <= Number(item.minimum_quantity) ? 'low' : 'good';
}

// สีของวัสดุอ่านจากชื่อ เพื่อแยกรายการที่ต่างกันแค่สีได้เร็ว
const COLOURS = [[/แดงม่วง| M$/, '#d4318c'], [/น้ำเงิน/, '#2456b8'], [/สีฟ้า| C$/, '#2ea8e0'], [/สีเขียว/, '#2f9e5b'], [/สีชมพู/, '#f191b5'], [/สีเหลือง| Y$/, '#f3c81c'], [/สีแดง/, '#d93636'], [/สีม่วง/, '#7d4bc0'], [/สีส้ม/, '#ef8a2c'], [/สีครีม/, '#efe0b8'], [/สีดำ| BK$|Black/, '#22282b'], [/สีขาว/, '#ffffff']];
// ที่ตั้งเครื่อง เช่น "ห้องวิชาการ ชั้น 2 อาคารวิชญเวศม์" (บางรายการบันทึกคำนำหน้าไว้แล้ว)
const withPrefix = (prefix, value) => { const text = String(value || '').trim(); return !text || text === '-' || text.startsWith(prefix) ? text.replace(/^-$/, '') : `${prefix}${prefix === 'ชั้น' ? ' ' : ''}${text}`; };
const placeOf = asset => [String(asset.location || '').trim(), withPrefix('ชั้น', asset.floor), withPrefix('อาคาร', asset.building)].filter(Boolean).join(' ');
const colourOf = name => COLOURS.find(([pattern]) => pattern.test(name))?.[1];
async function fetchMaterials(context) {
  const { supabase, session } = context;
  mode = 'db'; ready = true; lotsReady = true; storesReady = false; shared = false; allocReady = false; lots = []; slips = [];
  if (supabase && session?.user && !DEMO) {
    const probe = await supabase.from('inventory_materials').select('id,material_type,reserved_for,counted_at,compatible_models').limit(1);
    ready = probe.error?.code !== '42703';
    // เว็บตัวอย่างก่อนรัน SQL: แสดงรายการจากไฟล์ Excel แทน ไม่แตะฐานข้อมูลจริง
    const lotResult = await supabase.from('inventory_material_lots').select('*').gt('remaining', 0).order('expires_on');
    lotsReady = !['42P01', 'PGRST205'].includes(lotResult.error?.code); lots = lotResult.data || [];
    const slipResult = await supabase.from('inventory_issue_slips').select('*').order('created_at', { ascending: false }).limit(1000);
    storesReady = !['42P01', 'PGRST205'].includes(slipResult.error?.code); slips = slipResult.data || [];
    if (storesReady) allocReady = !(await supabase.from('inventory_issue_slips').select('id,kind').limit(1)).error;
    const listResult = await allRows(() => supabase.from('inventory_material_list').select('*').order('sku'));
    shared = !['42P01', 'PGRST205'].includes(listResult.error?.code);
    if (!(ready && lotsReady && storesReady && shared && allocReady) && location.hostname !== LIVE_HOST) mode = 'sample';
    else if (shared) return fetchShared(context, listResult);
  } else mode = 'sample';
  if (mode === 'sample') {
    ready = true; lotsReady = true; storesReady = true; shared = true; allocReady = true;
    let list = readLocal(DEMO_KEY); let stock = readLocal(STOCK_KEY); movements = readLocal(MOVEMENT_KEY); lots = readLocal(LOT_KEY);
    const names = knownDepartments(context); const fresh = !list || !stock || !movements || !lots; let seedMoves;
    if (fresh) { const sample = sampleData(); list = sample.rows; stock = sampleStock(sample.rows, names); seedMoves = sample.moves; }
    materials = rowsForStores(list, stock, [...new Set([IT, 'งานพัสดุ', ...names, ...stock.map(row => row.department)])]);
    if (fresh) { movements = seedMoves.map(move => ({ ...move, material_id: `${move.material_id}@${sampleStore(list.find(row => row.id === move.material_id))}` })); lots = sampleLots(materials); }
    slips = (!fresh && readLocal(SLIP_KEY)) || []; if (fresh) saveLocal();
    return null;
  }
  const [materialResult, movementResult] = await Promise.all([
    supabase.from('inventory_materials').select('*').order('sku'),
    supabase.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(storesReady ? 300 : 12),
  ]);
  if (materialResult.error) return materialResult.error;
  materials = materialResult.data || [];
  movements = movementResult.error ? [] : movementResult.data || [];
  return movementResult.error;
}
const knownDepartments = context => [...new Set([...(context.catalogs?.departments || []), ...(context.userDepartments || [])])];
// Supabase ส่งให้ครั้งละไม่เกิน 1,000 แถว
async function allRows(query) {
  const data = [];
  for (let from = 0; ; from += 1000) {
    const page = await query().range(from, from + 999); if (page.error) return page;
    data.push(...page.data); if (page.data.length < 1000) return { data, error: null };
  }
}
async function fetchShared({ supabase, ...context }, listResult) {
  if (listResult.error) return listResult.error;
  const [stockResult, movementResult] = await Promise.all([
    allRows(() => supabase.from('inventory_materials').select('id,list_id,department,quantity,minimum_quantity,location,counted_at').order('id')),
    supabase.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(300),
  ]);
  if (stockResult.error) return stockResult.error;
  const departments = [...new Set([...knownDepartments(context), ...stockResult.data.map(row => row.department)])];
  materials = rowsForStores(listResult.data, stockResult.data, departments.length ? departments : ['']);
  movements = movementResult.data || [];
  return movementResult.error;
}
// รหัสแถวในฐานข้อมูลของวัสดุในคลังนี้ สร้างแถวให้เมื่อคลังใช้วัสดุนี้เป็นครั้งแรก
async function openedId(context, item) {
  if (!notOpened(item)) return { id: item.id };
  const { data, error } = await context.supabase.rpc('open_store_material', { p_list_id: item.list_id, p_department: item.department });
  return { id: data, error };
}
// บันทึกขั้นต่ำ สถานที่ และยอดตั้งต้นของคลังที่เปิดอยู่
async function saveStoreValues(context, item, values) {
  const { id, error } = await openedId(context, item); if (error) return { error };
  const saved = await context.supabase.from('inventory_materials').update(values).eq('id', id).select('id').single();
  return { id, error: saved.error };
}
// ฐานข้อมูลที่ยังไม่ได้รัน migration จะไม่มีคอลัมน์ใหม่
const forDb = record => { if (ready) return record; const { material_type: _t, reserved_for: _r, compatible_models: _c, ...rest } = record; return rest; };

const materialSort = columnSort(); // เรียงลำดับที่หัวคอลัมน์
const COLUMNS = [{ label: 'วัสดุ', get: item => item.name }, { label: 'ประเภท', get: typeOf }, { label: 'คงเหลือ', get: item => (statusOf(item) === 'none' ? null : Number(item.quantity)) }, { label: 'สถานที่จัดเก็บ', get: item => item.location }, { label: 'สถานะ', get: item => STATUS[statusOf(item)].label }, null];

const LOT_COLUMNS = [{ label: 'วัสดุ', get: row => row.item.name }, { label: 'วันที่รับ', get: row => row.received_on }, { label: 'วันหมดอายุ', get: row => row.expires_on }, { label: 'คงเหลือ', get: row => Number(row.remaining) }, { label: 'อายุที่เหลือ', get: row => row.expires_on }, null];
const lotSort = columnSort();

export async function renderMaterialsPage(context) {
  activeContext = context;
  const { content, icon, renderIcons, toast } = context;
  const h = context.escapeHtml; const tools = { icon, h, renderIcons, toast, thumb, loadImages: () => loadMaterialImages(context) };
  // ชื่อระบบตามด้วยหน่วยงานของผู้ที่เข้าใช้งาน (กำหนดในหน้าผู้ใช้งาน)
  const ownDepartments = context.userDepartments || [];
  const addOption = () => (mode === 'sample' && context.supabase ? null : context.addOption); // หน้าตัวอย่างไม่บันทึกลงหน้าตั้งค่าจริง
  const seesAll = !context.supabase || ['super_admin', 'supply_staff', 'it_staff', 'asset_manager'].includes(context.userRole);
  draft = null;
  if (!content.childElementCount) content.innerHTML = '<div class="materials-loading">กำลังโหลดคลังวัสดุ…</div>';
  const loadError = await fetchMaterials(context);
  if (!content.isConnected) return;
  if (loadError) toast(`โหลดข้อมูลคลังวัสดุไม่ครบ: ${loadError.message}`, true);
  pickStore();
  renderPage();

  // หน่วยงานเห็นเฉพาะคลังของตนเอง ผู้ดูแลเลือกดูได้ทุกคลัง
  function storeList() {
    if (viewAsStore) return [store];
    const own = ownDepartments; const rest = seesAll || !own.length ? inOrder(context.catalogs?.departments, materials.map(item => item.department)) : [];
    return [...new Set([...own, ...rest])];
  }
  function pickStore() {
    if (!storesReady) { store = ''; return; }
    const list = storeList(); if (list.includes(store)) return;
    const stocked = name => materials.some(item => item.department === name && statusOf(item) !== 'none');
    store = list.find(name => ownDepartments.includes(name) && (stocked(name) || !seesAll)) || (list.includes(IT) && stocked(IT) ? IT : list.find(stocked)) || list[0] || ''; chosen.clear();
  }
  function scoped() {
    return inStore().filter(item => (picked.category === ALL || item.category === picked.category) && (!picked.type || typeOf(item) === picked.type));
  }
  function visibleRows() {
    const base = shared ? scoped().sort((a, b) => (statusOf(a) === 'none') - (statusOf(b) === 'none')) : scoped(); // รายการที่มียอดในคลังนี้ขึ้นก่อน
    const words = query.trim().split(/\s+/).map(squash).filter(Boolean); const whole = squash(query);
    return base.filter(item => {
      if (status && statusOf(item) !== status) return false;
      if (!whole) return true;
      const text = squash([item.sku, item.name, item.category, typeOf(item), item.location, item.reserved_for, item.compatible_models].join(' '));
      return text.includes(whole) || words.every(word => text.includes(word));
    });
  }

  function thumb(item) {
    const [photo] = photosOf(item); const art = photo ? '' : artFor(item); const picture = photo ? photoImg(photo, h) : art ? `<img class="material-thumb" src="${art}" alt="" />` : icon(typeIcon(typeOf(item)), 18);
    const colour = colourOf(item.name);
    return `<span class="ms-thumb">${picture}${colour ? `<i class="ms-dot" style="background:${colour}"></i>` : ''}</span>`;
  }
  // ภาพใหญ่ในหน้ารายละเอียด กดเพื่อดูเต็มจอ
  function photoHtml(item, manage) {
    const add = manage ? `<button type="button" class="button secondary" data-edit>${icon('image-plus', 16)} เพิ่มภาพจริง</button>` : '';
    const art = photosOf(item).length ? '' : artFor(item);
    if (art) return `<div class="ms-photo ms-drawn"><img class="material-thumb" src="${art}" alt="" /><span>ภาพวาดเริ่มต้น ไม่ใช่ภาพสินค้าจริง</span>${add}</div>`;
    if (!photosOf(item).length) return `<div class="ms-photo empty">${icon(typeIcon(typeOf(item)), 64)}<span>ยังไม่มีภาพ</span>${add}</div>`;
    return galleryHtml(item, { icon, h });
  }
  function nameCell(item, open = true) {
    return `<div class="ms-name">${open ? `<button type="button" class="ms-thumb-open" data-open="${h(item.id)}" title="ดูข้อมูล" aria-label="ดูข้อมูล ${h(item.name)}">${thumb(item)}</button>` : thumb(item)}<div>${open ? `<button type="button" class="ms-open" data-open="${h(item.id)}">${h(item.name)}</button>` : `<strong>${h(item.name)}</strong>`}<small>${h(item.sku || 'ไม่มีรหัส')}${item.reserved_for ? `<span class="ms-reserved">${icon('lock', 11)} เฉพาะ${h(item.reserved_for)}</span>` : ''}</small></div></div>`;
  }
  function badge(item) { const key = statusOf(item); return `<span class="ms-badge ${key}">${STATUS[key].label}</span>`; }
  function datedItems() { return lotsReady ? inStore().flatMap(item => lotsOf(item, lots).map(lot => ({ ...lot, item, key: expiryKey(lot) }))) : []; }
  function expiryBadge(lot) { const key = expiryKey(lot); return `<span class="ms-badge ${EXPIRY[key].tone}">${key === 'unset' ? 'ไม่ระบุ' : leftText(lot)}</span>`; }
  function expiryAlert(item) { const worst = lotsReady && lotsOf(item, lots).find(lot => ['expired', 'soon'].includes(expiryKey(lot))); return worst ? `<small class="ml-alert ${expiryKey(worst)}">${icon('calendar-clock', 13)} ${leftText(worst).replace('เหลือ', 'หมดอายุใน')}</small>` : ''; }
  // ปุ่มไอคอนในช่องจัดการ ชื่อปุ่มแสดงเมื่อชี้หรือเลื่อนโฟกัสไปที่ปุ่ม
  function actionIcon(tone, name, label, item, attributes) {
    return `<span class="ms-act"><button type="button" class="stock-action ${tone}" aria-label="${label} ${h(item.name)}" ${attributes}>${icon(name, 18)}</button><span class="ms-tip" aria-hidden="true">${label}</span></span>`;
  }
  function rowActions(item, manage) {
    const id = h(item.id); const none = !(Number(item.quantity) > 0);
    const list = [
      manage && !isEasy(context) && { tone: 'receive', icon: 'package-plus', label: 'รับเข้า', attributes: `data-movement="receive" data-id="${id}"` },
      canIssue(context) && { tone: 'issue', icon: 'package-minus', label: 'เบิก', attributes: `data-movement="issue" data-id="${id}"`, disabled: none, reason: 'ไม่มียอดให้เบิก' },
      canAllocate(context) && { tone: 'send', icon: 'send', label: 'จัดสรรให้หน่วยงาน', attributes: `data-allocate="${id}"`, disabled: none, reason: 'ไม่มียอดให้จัดสรร' },
      { tone: 'view', icon: 'eye', label: 'ดูข้อมูล', attributes: `data-open="${id}"` },
      canEditList(context) && { tone: 'edit', icon: 'pencil', label: 'แก้ไข', attributes: `data-edit-item="${id}"` },
    ].filter(Boolean);
    return list.length > 1 ? actionMenuHtml(item.id, item.name, list, tools) : actionIcon('view', 'eye', 'ดูข้อมูล', item, list[0].attributes);
  }
  function stockCell(item) {
    const key = statusOf(item);
    if (key === 'none') return '<span class="ms-nostock">ยังไม่ลงยอด</span>';
    const minimum = Number(item.minimum_quantity); const full = Math.max(minimum * 3, 1);
    return `<div class="ms-stock ${key}"><strong>${amount(item.quantity)} <small>${h(item.unit)}</small></strong>${minimum > 0 ? `<span class="ms-bar"><i style="width:${Math.min(100, Number(item.quantity) / full * 100)}%"></i><u></u></span><small>ขั้นต่ำ ${amount(minimum)}</small>` : ''}</div>`;
  }

  function sideHtml() {
    const count = list => `<b>${list.length}</b>`;
    const alert = list => { const n = list.filter(item => ['low', 'out'].includes(statusOf(item))).length; return n ? `<em title="ใกล้หมดหรือหมด">${n}</em>` : ''; };
    const button = (category, type, label, ic, list) => `<button type="button" class="${type ? 'ms-type' : 'ms-cat'} ${picked.category === category && picked.type === type ? 'active' : ''}" data-cat="${h(category)}" data-type="${h(type)}">${icon(ic, type ? 15 : 17)}<span>${h(label)}</span>${alert(list)}${count(list)}</button>`;
    const groups = usedCategories().map(category => {
      const list = inStore().filter(item => item.category === category); const types = usedTypes(category, list);
      return `<div class="ms-group">${button(category, '', category, categoryLook(category).icon, list)}${types.length > 1 ? types.map(type => button(category, type, type, typeIcon(type), list.filter(item => typeOf(item) === type))).join('') : ''}</div>`;
    }).join('');
    const options = [`<option value="${ALL}|">วัสดุทั้งหมด (${inStore().length})</option>`, ...usedCategories().flatMap(category => { const list = inStore().filter(item => item.category === category); return [`<option value="${h(category)}|" ${picked.category === category && !picked.type ? 'selected' : ''}>${h(category)} (${list.length})</option>`, ...usedTypes(category, list).map(type => `<option value="${h(category)}|${h(type)}" ${picked.category === category && picked.type === type ? 'selected' : ''}>— ${h(type)} (${list.filter(item => typeOf(item) === type).length})</option>`)]; })].join('');
    return `<nav class="ms-side" aria-label="หมวดหมู่วัสดุ">${button(ALL, '', 'วัสดุทั้งหมด', 'boxes', inStore())}${groups}</nav><div class="ms-side-small"><select id="ms-pick" aria-label="หมวดหมู่และประเภท">${options}</select></div>`;
  }

  function lotRows() {
    const whole = squash(query);
    return datedItems().filter(row => (!expiry || row.key === expiry) && (!whole || squash([row.item.name, row.item.sku, typeOf(row.item)].join(' ')).includes(whole))).sort((a, b) => byExpiry(a, b));
  }
  function lotStatsHtml() {
    const list = datedItems(); const card = (key, label, ic, tone, value) => `<button type="button" class="ms-stat ${tone} ${expiry === key ? 'active' : ''}" data-expiry="${key}" aria-pressed="${expiry === key}">${icon(ic, 20)}<span>${label}</span><strong>${value}<small> รายการ</small></strong></button>`;
    return card('', 'ทั้งหมด', 'calendar-days', 'all', list.length) + Object.entries(EXPIRY).map(([key, info]) => card(key, info.label, info.icon, info.tone, list.filter(row => row.key === key).length)).join('');
  }
  function lotTableHtml(rows) {
    if (!rows.length) return `<div class="ms-empty">${icon('calendar-check', 28)}<span>${query || expiry ? 'ไม่พบรายการที่ตรงกับเงื่อนไข' : 'ยังไม่มีวัสดุคอมพิวเตอร์ที่มียอดคงเหลือ'}</span></div>`;
    const manage = canManage(context);
    return `<table class="ms-table ml-table"><thead><tr>${LOT_COLUMNS.map(column => `<th>${column?.label || 'จัดการ'}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr><td>${nameCell(row.item)}</td><td data-label="วันที่รับ">${thaiDate(row.received_on) || '<span class="ms-nostock">ยังไม่ระบุ</span>'}</td><td data-label="วันหมดอายุ">${thaiDate(row.expires_on) || '<span class="ms-nostock">ยังไม่ระบุ</span>'}</td><td data-label="คงเหลือ"><strong>${amount(row.remaining)}</strong> ${h(row.item.unit)}</td><td data-label="อายุที่เหลือ">${expiryBadge(row)}</td><td><div class="ms-actions">${manage ? actionIcon('edit', row.id ? 'calendar-cog' : 'calendar-plus', row.id ? 'แก้ไขวันที่' : 'ระบุวันที่', row.item, `data-lot="${h(row.id)}" data-lot-item="${h(row.item.id)}"`) : ''}${actionIcon('view', 'eye', 'ดูข้อมูล', row.item, `data-open="${h(row.item.id)}"`)}</div></td></tr>`).join('')}</tbody></table>`;
  }
  function lotsHtml(item) {
    if (!lotsReady) return ''; const list = lotsOf(item, lots); if (!list.length && !isDated(item.category)) return ''; const manage = canManage(context);
    return `<h3 class="ms-sub">วันที่รับและวันหมดอายุ</h3>${list.length ? `<div class="ml-list">${list.map(lot => `<div class="ml-lot"><div><small>วันที่รับ</small><strong>${thaiDate(lot.received_on) || 'ยังไม่ระบุ'}</strong></div><div><small>วันหมดอายุ</small><strong>${thaiDate(lot.expires_on) || 'ยังไม่ระบุ'}</strong></div><div><small>คงเหลือ</small><strong>${amount(lot.remaining)} ${h(item.unit)}</strong></div>${expiryBadge(lot)}${manage ? `<button type="button" class="stock-action" data-lot="${h(lot.id)}">${icon(lot.id ? 'pencil' : 'calendar-plus', 14)} ${lot.id ? 'แก้ไข' : 'ระบุวันที่'}</button>` : ''}</div>`).join('')}</div>` : '<p class="ms-hint">ยังไม่มียอดคงเหลือ</p>'}`;
  }

  function statsHtml() {
    const list = scoped(); const n = key => list.filter(item => statusOf(item) === key).length;
    const card = (key, label, ic, value) => `<button type="button" class="ms-stat ${key || 'all'} ${status === key ? 'active' : ''}" data-status="${key}" aria-pressed="${status === key}">${icon(ic, 20)}<span>${label}</span><strong>${value}<small> รายการ</small></strong></button>`;
    return card('', 'ทั้งหมด', 'boxes', list.length) + Object.entries(STATUS).filter(([key]) => key !== 'none' || (ready && !ownOnly)).map(([key, info]) => card(key, info.label, info.icon, n(key))).join('');
  }

  function tableHtml(rows) {
    if (!rows.length) return `<div class="ms-empty">${icon('package-open', 28)}<span>${inStore().length ? 'ไม่พบวัสดุที่ตรงกับเงื่อนไข' : ownOnly ? `คลัง${h(store)}ยังไม่มีวัสดุ${canManage(context) ? (isEasy(context) ? ' วัสดุที่จัดสรรมาให้จะเข้าคลังเมื่อกดรับ' : ' กด รับวัสดุเข้าคลัง เพื่อเริ่มใช้งาน') : ''}` : `คลัง${h(store)}ยังไม่มีวัสดุ กดเพิ่มวัสดุหรือนำเข้า CSV เพื่อเริ่มใช้งาน`}</span></div>`;
    if (draft) return `<table class="ms-table ms-count"><thead><tr><th>วัสดุ</th><th>ยอดเดิม</th><th>นับได้</th><th>หน่วยนับ</th><th>ขั้นต่ำ</th><th>สถานที่จัดเก็บ</th></tr></thead><tbody>${rows.map(item => { const d = draft.get(String(item.id)) || {}; const input = (field, value, extra = '') => `<input data-id="${h(item.id)}" data-field="${field}" value="${h(value)}" ${extra}>`; const label = text => `aria-label="${text} ${h(item.name)}"`; return `<tr class="${d.counted !== undefined || d.unit !== undefined || d.minimum !== undefined || d.location !== undefined ? 'changed' : ''}"><td>${nameCell(item, false)}</td><td data-label="ยอดเดิม">${statusOf(item) === 'none' ? '<span class="ms-nostock">—</span>' : amount(item.quantity)}</td><td data-label="นับได้">${input('counted', d.counted ?? '', `type="number" min="0" step="any" inputmode="decimal" placeholder="จำนวน" ${label('นับได้')}`)}</td><td data-label="หน่วยนับ">${shared ? h(item.unit) : `<select data-id="${h(item.id)}" data-field="unit" data-find="ค้นหาหน่วยนับ" ${label('หน่วยนับ')}>${optionsHtml(h, unitNames(), d.unit ?? item.unit)}</select>`}</td><td data-label="ขั้นต่ำ">${input('minimum', d.minimum ?? Number(item.minimum_quantity), `type="number" min="0" step="any" inputmode="decimal" ${label('ขั้นต่ำ')}`)}</td><td data-label="สถานที่จัดเก็บ"><select data-id="${h(item.id)}" data-field="location" data-find="ค้นหาสถานที่จัดเก็บ" ${label('สถานที่จัดเก็บ')}><option value="">ยังไม่ระบุ</option>${optionsHtml(h, locationNames(), d.location ?? item.location ?? '')}</select></td></tr>`; }).join('')}</tbody></table>`;
    const manage = canManage(context); const picks = storesReady && manage;
    return `<table class="ms-table"><thead><tr>${picks ? '<th class="mi-pick"><label class="mi-tick"><input type="checkbox" id="pick-page" aria-label="เลือกทุกรายการในหน้านี้" /></label></th>' : ''}${COLUMNS.map(column => `<th>${column?.label || 'จัดการ'}</th>`).join('')}</tr></thead><tbody>${rows.map(item => `<tr class="${chosen.has(String(item.id)) ? 'picked' : ''}">${picks ? `<td class="mi-pick"><label class="mi-tick"><input type="checkbox" data-pick="${h(item.id)}" aria-label="เลือก ${h(item.name)}" ${chosen.has(String(item.id)) ? 'checked' : ''} ${Number(item.quantity) > 0 ? '' : 'disabled title="ไม่มียอดคงเหลือ"'} /></label></td>` : ''}<td>${nameCell(item)}</td><td data-label="ประเภท">${h(typeOf(item))}</td><td data-label="คงเหลือ">${statusOf(item) === 'none' ? stockCell(item) : stockCellHtml({ tone: statusOf(item), quantity: Number(item.quantity), minimum: Number(item.minimum_quantity), unit: item.unit, amount, h })}</td><td data-label="สถานที่จัดเก็บ">${h(item.location || '—')}</td><td data-label="สถานะ">${badge(item)}${expiryAlert(item)}</td><td><div class="ms-actions">${rowActions(item, manage)}</div></td></tr>`).join('')}</tbody></table>`;
  }

  function movementHtml(list, withName = true) { return list.map(move => {
    const item = materials.find(row => String(row.id) === String(move.material_id)); const incoming = move.transaction_type === 'receive'; const allocated = String(move.reference || '').startsWith('ใบจัดสรร');
    const label = allocated ? (!incoming ? 'จัดสรรออก' : String(move.recipient).startsWith('ยกเลิก') ? 'คืนยอด' : 'รับจัดสรร') : incoming ? 'รับเข้า' : 'เบิกจ่าย';
    const detail = [move.recipient, move.reference, withName ? '' : move.note].filter(Boolean).join(' · ') || 'ไม่ระบุผู้เบิกหรือเอกสาร';
    return `<div class="ms-move"><span class="movement-icon ${incoming ? 'incoming' : 'outgoing'}">${icon(incoming ? 'arrow-down-left' : 'arrow-up-right', 16)}</span><div><strong>${withName ? h(item?.name || 'วัสดุที่ถูกบันทึก') : label}</strong><small>${withName && !allocated ? `${label} · ` : ''}${h(detail)}</small><small>${stamp(move.created_at)}</small></div><b class="${incoming ? 'incoming' : 'outgoing'}">${incoming ? '+' : '−'}${amount(move.quantity)} <small>${h(item?.unit || '')}</small></b></div>`;
  }).join(''); }

  function setScope() {
    if (tab === 'catalog' && !(shared && canEditList(context))) tab = 'items';
    ownOnly = shared && !draft && tab !== 'catalog'; if (ownOnly && status === 'none') status = '';
    if (picked.category !== ALL && !scoped().length) picked = { category: ALL, type: '' };
  }
  function renderPage() {
    if (!content.isConnected) return;
    const manage = canManage(context); setScope();
    content.innerHTML = `<div class="page-heading materials-heading"><div><span class="section-kicker">MATERIALS CONTROL</span><h1>${h(['ระบบบริหารจัดการคลังวัสดุ', storesReady ? store : ownDepartments.join(' / ')].filter(Boolean).join(' '))}</h1><p>วัสดุคอมพิวเตอร์และวัสดุสำนักงาน แยกตามประเภท พร้อมยอดคงเหลือ การรับเข้า และ${allocationOnly(context) ? 'การจัดสรร' : 'การเบิกจ่าย'}</p></div><div class="heading-actions">${manage && !draft && !isEasy(context) ? `${ready ? `<button class="button secondary" id="start-count">${icon('clipboard-check', 16)} นับยอด</button>` : ''}` : ''}${canEditList(context) && !draft ? `<button class="button secondary" id="import-materials">${icon('file-up', 16)} นำเข้า CSV</button><button class="button ${shared && manage ? 'secondary' : 'primary'}" id="add-material">${icon('plus', 17)} เพิ่มวัสดุ</button>` : ''}${shared && manage && !draft && !isEasy(context) ? `<button class="button primary" id="receive-material">${icon('package-plus', 17)} รับวัสดุเข้าคลัง</button>` : ''}<input id="materials-file" type="file" accept=".csv,text/csv" hidden /></div></div>
      ${mode === 'sample' ? '' : context.noticeHtml || ''}
      ${mode === 'sample' ? `<div class="ms-sample">${icon('info', 17)}<span><b>หน้าตัวอย่าง</b> ชื่อวัสดุ ${MATERIAL_SEED.length} รายการมาจากไฟล์ Excel ส่วนยอดคงเหลือ ขั้นต่ำ และประวัติเป็นตัวเลขสมมุติ ลองกดได้ ไม่กระทบข้อมูลจริง</span><span class="mc-view" role="group" aria-label="ลองดูตามสิทธิ์"><button type="button" data-view="" aria-pressed="${!viewAsStore}">ผู้ดูแลรายการ</button><button type="button" data-view="store" aria-pressed="${viewAsStore}">หน่วยงาน</button></span><button type="button" id="reset-sample">เริ่มใหม่</button></div>` : ''}
      ${storesReady && !draft ? `<div class="mi-store"><span>${icon('warehouse', 19)} คลังของหน่วยงาน</span>${storeList().length > 1 ? `<select id="pick-store" data-find="ค้นหาหน่วยงาน" aria-label="เลือกคลังของหน่วยงาน">${optionsHtml(h, storeList(), store, { icon: () => 'landmark', count: name => materials.filter(item => item.department === name && (!shared || statusOf(item) !== 'none')).length })}</select>` : `<strong>${h(store)}</strong>`}<small>${shared ? `มีวัสดุในคลัง ${listedInStore().filter(item => statusOf(item) !== 'none').length} รายการ` : `${inStore().length} รายการในคลัง`}</small></div>` : ''}
      ${!draft && canManage(context) && !isEasy(context) && inbox().length ? `<div class="mi-inbox" role="status">${icon('package-check', 24)}<div><strong>มีวัสดุจัดสรรมารอรับ ${inbox().length} ใบ</strong><small>จาก${h([...new Set(inbox().map(slip => slip.store))].join(', '))} ยอดจะเข้าคลังเมื่อกดรับ</small></div><button type="button" class="button primary" id="open-inbox">${icon('package-check', 17)} รับการจัดสรร</button></div>` : ''}
      ${isEasy(context) && !draft ? taskCardsHtml(tools, listedInStore().filter(item => Number(item.quantity) > 0).length, inbox().length) : ''}
      ${lotsReady && !draft ? '<div class="ml-tabs" role="tablist" aria-label="มุมมองคลังวัสดุ"></div>' : ''}
      <section class="ms-stats" aria-label="สรุปคลังวัสดุ"></section>
      <section class="ms-layout"><div class="ms-sidebar"></div>
        <div class="panel asset-panel ms-panel"><div class="ms-head"><div><h3></h3><p></p></div><div class="materials-tools">${!shared || canEditList(context) ? `<button type="button" id="download-template" class="button secondary">${icon('download', 15)} แบบฟอร์ม CSV</button>` : ''}<button type="button" id="export-materials" class="button secondary">${icon('file-down', 15)} ส่งออก</button></div></div>
          <div class="ms-toolbar"><label class="search-box">${icon('search', 16)}<input id="material-search" type="search" placeholder="ค้นหาชื่อ รุ่น รหัส เช่น CE285A" value="${h(query)}" /></label><button type="button" class="filter-button" id="refresh-materials">${icon('rotate-cw', 15)} รีเฟรช</button></div>
          <div class="table-scroll ms-scroll"></div><div class="table-bottom"></div></div></section>
      ${storesReady && canManage(context) && !draft ? '<div class="mi-bar" hidden></div>' : ''}
      ${draft ? `<div class="ms-savebar" role="region" aria-label="บันทึกยอดนับ"><span></span><button type="button" class="button secondary" id="cancel-count">ยกเลิก</button><button type="button" class="button primary" id="save-count">${icon('check', 16)} บันทึกยอด</button></div>` : `<section class="panel movement-panel"><div class="panel-heading"><div><h3>ประวัติรับเข้าและ${allocationOnly(context) ? 'จัดสรร' : 'เบิกจ่าย'}</h3><p>รายการเคลื่อนไหวล่าสุด</p></div></div><div class="ms-moves">${movementHtml((storesReady ? movements.filter(move => inStore().some(item => String(item.id) === String(move.material_id))) : movements).slice(0, 8)) || '<div class="chart-empty">ยังไม่มีประวัติรับเข้าหรือเบิกจ่าย</div>'}</div></section>`}
      <footer class="app-footer"><span class="app-legal">© 2026 วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช · คณะพยาบาลศาสตร์ สถาบันพระบรมราชชนก</span><span>BCN Chakriraj Data Repository (CKR DATA CENTER)</span></footer>`;
    bindPageEvents(); drawBody(); renderIcons();
  }

  // วาดเฉพาะส่วนที่เปลี่ยนเมื่อเลือกหมวด กรอง หรือค้นหา เพื่อไม่ให้หน้ากะพริบ
  function drawBody() {
    const $ = selector => content.querySelector(selector); if (!$('.ms-layout')) return; setScope();
    content.querySelector('.ms-panel .cs-bar')?.remove(); // แต่ละมุมมองมีตัวเรียงของตัวเอง
    const byLot = tab === 'lots' && lotsReady && !draft; $('.ms-layout').classList.toggle('ml-on', byLot || (tab === 'slips' && storesReady && !draft));
    $('.ms-stats').hidden = tab === 'slips' && storesReady && !draft;  $('.ms-layout').classList.toggle('mi-slips-on', tab === 'slips' && storesReady && !draft);
    $('#material-search').placeholder = tab === 'slips' && storesReady && !draft ? `ค้นหาเลขที่ใบ ${allocationOnly(context) ? 'ผู้จัดสรร' : 'ชื่อผู้เบิก'} หน่วยงาน หรือวัสดุ` : 'ค้นหาชื่อ รุ่น รหัส เช่น CE285A';
    if ($('.ml-tabs')) {
      const alerts = datedItems().filter(row => ['expired', 'soon'].includes(row.key)).length;
      $('.ml-tabs').innerHTML = [['items', 'boxes', 'รายการวัสดุ', 0], ['lots', 'calendar-clock', 'วันที่รับและวันหมดอายุ', alerts], ...(storesReady ? [['slips', 'file-text', allocationOnly(context) ? 'การจัดสรร' : allocReady ? 'ใบเบิกและจัดสรร' : 'ใบเบิก', canManage(context) ? inbox().length : 0]] : []), ...(shared && canEditList(context) ? [['catalog', 'book-open', 'รายการกลาง', 0]] : [])].map(([key, ic, label, n]) => `<button type="button" role="tab" aria-selected="${tab === key}" data-tab="${key}">${icon(ic, 17)} ${label}${n ? `<b title="${key === 'slips' ? 'ใบจัดสรรที่รอรับ' : 'หมดอายุแล้วหรือใกล้หมดอายุ'}">${n}</b>` : ''}</button>`).join('');
      content.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => { tab = button.dataset.tab; drawBody(); content.querySelector(`[data-tab=${tab}]`).focus(); }));
    }
    if ($('.mi-bar')) drawBar(); if (tab === 'slips' && storesReady && !draft) return drawSlips($);
    if (byLot) return drawLots($);
    const visible = visibleRows(); const sorted = draft ? visible : materialSort.rows(storesReady && canManage(context) ? [null, ...COLUMNS] : COLUMNS, visible);
    const rows = pageSlice(sorted, JSON.stringify(['materials', picked, status, query, Boolean(draft), materialSort.signature]));
    $('.ms-stats').innerHTML = statsHtml(); $('.ms-sidebar').innerHTML = sideHtml();
    $('.ms-head h3').textContent = picked.type || (picked.category === ALL ? (tab === 'catalog' && !draft ? 'รายการกลาง' : 'วัสดุทั้งหมด') : picked.category);
    $('.ms-head p').textContent = draft ? 'กรอกเฉพาะรายการที่นับแล้ว กด Enter เพื่อไปรายการถัดไป' : tab === 'catalog' ? 'วัสดุทุกรายการที่ใช้ร่วมกันทุกหน่วยงาน แก้ไขชื่อและภาพได้ที่นี่' : picked.type ? picked.category : 'กดชื่อวัสดุเพื่อดูรายละเอียดและประวัติ';
    $('.ms-scroll').innerHTML = tableHtml(rows);
    mountFooter(sorted.length, icon, drawBody);
    if (!draft && rows.length) materialSort.mount({ table: $('.ms-table'), onChange: drawBody });
    content.querySelectorAll('[data-status]').forEach(button => button.addEventListener('click', () => { status = status === button.dataset.status ? '' : button.dataset.status; drawBody(); }));
    content.querySelectorAll('[data-cat]').forEach(button => button.addEventListener('click', () => { picked = { category: button.dataset.cat, type: button.dataset.type }; drawBody(); }));
    $('#ms-pick').addEventListener('change', event => { const [category, type] = event.target.value.split('|'); picked = { category, type }; drawBody(); });
    prettySelects($('.ms-layout'));
    content.querySelectorAll('[data-movement]').forEach(button => button.addEventListener('click', () => { const item = materials.find(row => String(row.id) === button.dataset.id); if (item && isEasy(context)) startTask(button.dataset.movement, [item]); else if (storesReady && button.dataset.movement === 'issue' && item) startIssue([item]); else openMovementForm(button.dataset.id, button.dataset.movement); }));
    content.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => openDetail(button.dataset.open)));
    bindActionMenus(content);
    content.querySelectorAll('[data-allocate]').forEach(button => button.addEventListener('click', () => { const item = materials.find(row => String(row.id) === button.dataset.allocate); if (item) startIssue([item], 'allocate'); }));
    content.querySelectorAll('[data-edit-item]').forEach(button => button.addEventListener('click', () => { const item = materials.find(row => String(row.id) === button.dataset.editItem); if (item) openMaterialForm({}, item); }));
    if (draft) bindCount(); else bindPicks();
    renderIcons(); loadMaterialImages(context);
  }

  // ---------- เบิกหลายรายการในใบเดียว ----------
  function drawBar() {
    const bar = content.querySelector('.mi-bar'); const list = inStore().filter(item => chosen.has(String(item.id))); bar.hidden = !list.length || Boolean(draft);
    bar.innerHTML = `<div role="status">เลือกแล้ว <b>${list.length}</b> รายการ<small>${h(list.map(item => item.name).join(', '))}</small></div><button type="button" class="mi-clear">ล้างที่เลือก</button>${canAllocate(context) ? `<button type="button" class="button mi-send">${icon('send', 17)} จัดสรรให้หน่วยงาน</button>` : `<button type="button" class="button primary">${icon('package-minus', 17)} เบิกวัสดุ</button>`}`;
    bar.querySelector('.mi-send')?.addEventListener('click', () => startIssue(list, 'allocate'));
    bar.querySelector('.mi-clear').addEventListener('click', () => { chosen.clear(); drawBody(); }); bar.querySelector('.primary')?.addEventListener('click', () => (isEasy(context) ? startTask('issue', list) : startIssue(list)));
  }
  function bindPicks() {
    const boxes = [...content.querySelectorAll('[data-pick]:not(:disabled)')]; const page = content.querySelector('#pick-page'); if (!page) return;
    const sync = () => { const on = boxes.filter(box => box.checked).length; page.checked = on > 0 && on === boxes.length; page.indeterminate = on > 0 && on < boxes.length; page.disabled = !boxes.length; boxes.forEach(box => box.closest('tr').classList.toggle('picked', box.checked)); };
    const keep = box => (box.checked ? chosen.add(box.dataset.pick) : chosen.delete(box.dataset.pick));
    boxes.forEach(box => box.addEventListener('change', () => { keep(box); sync(); drawBar(); renderIcons(); }));
    page.addEventListener('change', () => { boxes.forEach(box => { box.checked = page.checked; keep(box); }); sync(); drawBar(); renderIcons(); }); sync();
  }
  // kind: issue = เบิกไปใช้, allocate = ย้ายยอดไปเข้าคลังของหน่วยงานอื่น
  function startIssue(start, kind = 'issue') {
    const catalogs = context.getCatalogs?.() || context.catalogs || {};
    const inStoreOf = (item, department) => materials.find(row => row.list_id === item.list_id && row.department === department);
    openIssue({ kind, heldBy: (item, department) => Number(inStoreOf(item, department)?.quantity) || 0, store, start, pool: inStore(), departments: [...new Set([...(catalogs.departments || []), ...(mode === 'sample' ? materials.map(item => item.department) : [])])], people: context.peopleOf?.(store) || catalogs.assignees || [], userName: context.userName, note: expiryAlert, onSubmit: slip => saveSlip(slip, kind) }, tools);
  }
  async function saveSlip(slip, kind) {
    if (usesDb(context)) {
      const sent = { p_store: slip.store, p_department: slip.department, p_lines: slip.lines.map(line => ({ material_id: line.material_id, quantity: line.quantity })), p_issued_on: slip.issued_on, p_purpose: slip.purpose || null };
      const { data, error } = await (kind === 'allocate' ? context.supabase.rpc('allocate_materials', sent) : context.supabase.rpc('issue_materials', { ...sent, p_requester: slip.requester }));
      if (error) return `${kind === 'allocate' ? 'จัดสรร' : 'เบิก'}ไม่สำเร็จ: ${error.message}`;
      chosen.clear(); await refreshAndRender(); showSlip(data, true); return '';
    }
    const now = new Date().toISOString(); const year = fiscalYear(slip.issued_on);
    const order = slips.filter(row => row.store === store && (row.kind || 'issue') === kind && fiscalYear(row.issued_on) === year).length + 1;
    const saved = { ...slip, id: `slip-${Date.now()}`, number: slipNumber(order, slip.issued_on, kind), created_at: now }; if (kind === 'allocate') Object.assign(saved, { requester: saved.requester || 'ผู้จัดสรร (ตัวอย่าง)', status: 'pending', lots: [] });
    saved.lines.forEach(line => { const item = materials.find(row => row.id === line.material_id); item.quantity = Math.round((Number(item.quantity) - line.quantity) * 1000) / 1000; item.updated_at = now;
      if (kind === 'issue') return addLocalMovement(item, 'issue', line.quantity, [slip.requester, slip.department].join(' · '), `ใบเบิก ${saved.number}`, slip.purpose);
      saved.lots.push(...nextLots(lots, item.id, line.quantity)); addLocalMovement(item, 'issue', line.quantity, `จัดสรรให้${slip.department}`, `ใบจัดสรร ${saved.number}`, slip.purpose);
    });
    slips.unshift(saved); saveLocal(); chosen.clear(); await refreshAndRender(); showSlip(saved, true); return '';
  }
  // หน้าแบบง่ายของหน่วยงาน
  function startTask(kind, start = []) {
    const people = context.peopleOf?.(store) || []; const { userName } = context;
    if (kind === 'count') return openCount({ store, items: listedInStore().filter(item => statusOf(item) !== 'none'), typeOf, locations: locationNames(), onSubmit: saveCounts }, tools);
    if (kind === 'receive') return openReceive({ store, slips: inbox(), people, userName, itemOf: line => listedInStore().find(item => item.sku === line.sku) || line, onReceive: (slip, receiver) => closeSlip(slip, 'receive', receiver) }, tools);
    return openEasyIssue({ store, items: listedInStore().filter(item => Number(item.quantity) > 0), start, typeOf, note: expiryAlert, people, userName,
      onSubmit: data => saveSlip({ kind: 'issue', store, department: store, requester: data.person, issued_on: data.date, purpose: data.reason, lines: data.lines.map(({ item, quantity }) => ({ material_id: item.id, sku: item.sku, name: item.name, unit: item.unit, quantity })) }, 'issue') }, tools);
  }
  // ใบจัดสรรที่รอคลังนี้กดรับ
  function inbox() { return slips.filter(slip => isWaiting(slip) && slip.department === store); }
  function showSlip(slip, fresh = false) {
    const closing = { receive: slip.department === store && canManage(context), cancel: slip.store === store && canAllocate(context), people: context.peopleOf?.(slip.department) || [], userName: context.userName, onClose: (action, receiver) => closeSlip(slip, action, receiver) };
    openSlip(slip, tools, { fresh, closing });
  }
  // receive = ยอดเข้าคลังปลายทาง, cancel = ยอดกลับเข้าคลังต้นทาง
  async function closeSlip(slip, action, receiver) {
    const receiving = action === 'receive';
    if (usesDb(context)) {
      const { error } = await context.supabase.rpc('close_allocation', { p_slip_id: slip.id, p_action: action, p_receiver: receiver || null });
      if (error) return `${receiving ? 'รับการจัดสรร' : 'ยกเลิก'}ไม่สำเร็จ: ${error.message}`;
    } else {
      const now = new Date().toISOString(); const into = receiving ? slip.department : slip.store;
      slip.lines.forEach(line => {
        const from = materials.find(row => row.id === line.material_id); const target = materials.find(row => row.list_id === from.list_id && row.department === into);
        Object.assign(target, { quantity: Math.round((Number(target.quantity) + line.quantity) * 1000) / 1000, counted_at: target.counted_at || now, updated_at: now });
        slip.lots.filter(lot => lot.material_id === line.material_id).forEach(lot => addLocalLot(target, lot.quantity, lot));
        addLocalMovement(target, 'receive', line.quantity, receiving ? `รับจัดสรรจาก${slip.store}` : `ยกเลิกการจัดสรรให้${slip.department}`, `ใบจัดสรร ${slip.number}`, slip.purpose);
      });
      Object.assign(slips.find(row => row.id === slip.id), { status: receiving ? 'received' : 'cancelled', receiver: receiver || null, closed_at: now, closed_by: context.userName || '' }); saveLocal();
    }
    await refreshAndRender(); toast(receiving ? `รับเข้าคลังแล้ว ${slip.lines.length} รายการ` : 'ยกเลิกการจัดสรรแล้ว ยอดกลับเข้าคลังเดิม'); return '';
  }
  function drawSlips($) {
    const words = squash(query); const own = slips.filter(slip => inSlipStore(slip, store)); const hasIssues = own.some(slip => slipView(slip, store) === 'issue');
    const kinds = allocReady ? Object.entries(SLIP_VIEWS).filter(([key]) => key !== 'issue' || hasIssues || !allocationOnly(context)) : [];
    const list = own.filter(slip => (!kinds.length || !slipKind || (slipKind === 'waiting' ? isWaiting(slip) : slipView(slip, store) === slipKind)) && (!words || squash([slip.number, slip.requester, slip.receiver, slip.store, slip.department, ...slip.lines.map(line => line.name)].join(' ')).includes(words)));
    const rows = pageSlice(list, JSON.stringify(['material-slips', store, query, slipKind])); $('.ms-sidebar').innerHTML = '';
    $('.ms-head h3').textContent = allocationOnly(context) ? 'ประวัติการจัดสรร' : allocReady ? 'ประวัติการเบิกและจัดสรร' : 'ใบเบิกวัสดุ'; $('.ms-head p').textContent = `คลัง${store} เรียงจากใบล่าสุด`;
    const chip = (key, label, ic, count) => `<button type="button" data-slip-kind="${key}" aria-pressed="${slipKind === key}">${icon(ic, 16)} ${label} <b>${count}</b></button>`;
    const chips = kinds.length ? `<div class="mi-kinds" role="group" aria-label="กรองตามแบบของใบ">${chip('', 'ทั้งหมด', 'files', own.length)}${chip('waiting', 'รอรับ', 'hourglass', own.filter(isWaiting).length)}${kinds.map(([key, view]) => chip(key, view.label, view.icon, own.filter(slip => slipView(slip, store) === key).length)).join('')}</div>` : '';
    $('.ms-scroll').innerHTML = chips + slipsHtml(rows, store, tools, canManage(context), own.length ? 'ไม่พบใบที่ตรงกับเงื่อนไข' : allocationOnly(context) ? 'ยังไม่มีใบจัดสรรของคลังนี้' : allocReady ? 'ยังไม่มีใบเบิกหรือใบจัดสรรของคลังนี้' : undefined); mountFooter(list.length, icon, drawBody);
    content.querySelectorAll('[data-slip-kind]').forEach(button => button.addEventListener('click', () => { slipKind = button.dataset.slipKind; drawBody(); content.querySelector(`[data-slip-kind="${slipKind}"]`)?.focus(); }));
    const slipOf = id => slips.find(slip => slip.id === id);
    content.querySelectorAll('[data-slip]').forEach(button => button.addEventListener('click', () => showSlip(slipOf(button.dataset.slip))));
    content.querySelectorAll('[data-slip-print]').forEach(button => button.addEventListener('click', () => printSlip(slipOf(button.dataset.slipPrint), h))); renderIcons();
  }

  function drawLots($) {
    const all = lotSort.rows(LOT_COLUMNS, lotRows()); const rows = pageSlice(all, JSON.stringify(['material-lots', expiry, query, lotSort.signature]));
    $('.ms-stats').innerHTML = lotStatsHtml(); $('.ms-sidebar').innerHTML = '';
    $('.ms-head h3').textContent = expiry ? EXPIRY[expiry].label : 'วันที่รับและวันหมดอายุ';
    $('.ms-head p').textContent = `วัสดุคอมพิวเตอร์ แยกตามรอบที่รับเข้า เรียงจากรอบที่หมดอายุก่อน`;
    $('.ms-scroll').innerHTML = lotTableHtml(rows); mountFooter(all.length, icon, drawBody);
    if (rows.length) lotSort.mount({ table: $('.ms-table'), onChange: drawBody });
    content.querySelectorAll('[data-expiry]').forEach(button => button.addEventListener('click', () => { expiry = expiry === button.dataset.expiry ? '' : button.dataset.expiry; drawBody(); }));
    prettySelects($('.ms-layout'));
    content.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => openDetail(button.dataset.open)));
    content.querySelectorAll('[data-lot-item]').forEach(button => button.addEventListener('click', () => openLotForm(button.dataset.lotItem, button.dataset.lot)));
    renderIcons(); loadMaterialImages(context);
  }

  // แก้ไขวันที่ของรอบรับเข้า หรือระบุวันที่ให้ยอดที่มีอยู่แล้ว
  function openLotForm(itemId, lotId, done = () => {}) {
    const item = materials.find(row => String(row.id) === String(itemId)); const lot = item && lotsOf(item, lots).find(row => String(row.id) === String(lotId)); if (!lot) return;
    const others = lotsOf(item, lots).filter(row => row.id && row !== lot).reduce((sum, row) => sum + Number(row.remaining), 0); const max = Math.round((Number(item.quantity) - others) * 1000) / 1000;
    const modal = document.createElement('div'); modal.className = 'modal-backdrop';
    modal.innerHTML = `<section class="asset-modal materials-modal transaction-modal" role="dialog" aria-modal="true" aria-label="วันที่รับและวันหมดอายุ"><div class="modal-head"><div><h2>${lot.id ? 'แก้ไขวันที่รับและวันหมดอายุ' : 'ระบุวันที่รับและวันหมดอายุ'}</h2><p>${h(item.name)} · คงเหลือ ${amount(item.quantity)} ${h(item.unit)}</p></div><button class="icon-button" data-close aria-label="ปิด">${icon('x', 19)}</button></div><form><div class="form-grid">${dateFieldsHtml({ received_on: lot.received_on || today(), expires_on: lot.expires_on || '' })}<div class="field"><label>จำนวนในรอบนี้ (${h(item.unit)}) <b>*</b></label><input name="quantity" type="number" min="0.001" step="0.001" max="${max}" value="${Number(lot.remaining)}" required /><small class="ml-read">ไม่เกิน ${amount(max)} ยอดคงเหลือรวมไม่เปลี่ยน</small></div></div><div class="modal-actions"><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">${icon('check', 16)} บันทึก</button></div></form></section>`;
    document.body.append(modal); renderIcons(); bindDateFields(modal);
    modal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => modal.remove()));
    modal.addEventListener('click', event => { if (event.target === modal) modal.remove(); });
    modal.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); const submit = event.currentTarget.querySelector('[type=submit]'); const quantity = Number(data.quantity);
      const wrong = dateError(data) || (quantity > 0 && quantity <= max ? '' : `จำนวนต้องมากกว่าศูนย์และไม่เกิน ${amount(max)}`); if (wrong) return toast(wrong, true);
      submit.disabled = true;
      if (usesDb(context)) {
        const { error } = await context.supabase.rpc('save_material_lot', { p_id: lot.id || null, p_material_id: item.id, p_quantity: quantity, p_received_on: data.received_on, p_expires_on: data.expires_on || null });
        if (error) { submit.disabled = false; return toast(`บันทึกวันที่ไม่สำเร็จ: ${error.message}`, true); }
      } else {
        const values = { received_on: data.received_on, expires_on: data.expires_on || null, remaining: quantity };
        if (lot.id) Object.assign(lots.find(row => row.id === lot.id), values); else addLocalLot(item, quantity, data);
        saveLocal();
      }
      modal.remove(); await refreshAndRender(); done(); toast('บันทึกวันที่แล้ว');
    });
  }
  function addLocalLot(item, quantity, data) { lots.push({ id: `lot-${Date.now()}-${Math.random()}`, material_id: item.id, received_on: data.received_on, expires_on: data.expires_on || null, quantity, remaining: quantity }); }

  function bindPageEvents() {
    const $ = selector => content.querySelector(selector); const file = $('#materials-file');
    $('#import-materials')?.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => { const selected = file.files?.[0]; if (selected) await importCsv(selected); file.value = ''; });
    $('#add-material')?.addEventListener('click', () => openMaterialForm());
    content.querySelectorAll('[data-task]').forEach(button => button.addEventListener('click', () => { startTask(button.dataset.task); }));
    $('#receive-material')?.addEventListener('click', () => openPicker({ store, items: listedInStore(), held: item => (statusOf(item) === 'none' ? 'ยังไม่มีในคลัง' : `คงเหลือ ${amount(item.quantity)} ${item.unit}`), onPick: item => openMovementForm(item.id, 'receive') }, tools));
    $('#start-count')?.addEventListener('click', () => { draft = new Map(); renderPage(); });
    $('#cancel-count')?.addEventListener('click', () => { draft = null; renderPage(); });
    $('#save-count')?.addEventListener('click', saveCount);
    content.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { viewAsStore = button.dataset.view === 'store'; draft = null; if (viewAsStore) addSampleInbox(); renderPage(); content.querySelector('[data-view][aria-pressed=true]').focus(); }));
    $('#reset-sample')?.addEventListener('click', async () => { localStorage.removeItem(DEMO_KEY); localStorage.removeItem(STOCK_KEY); localStorage.removeItem(MOVEMENT_KEY); localStorage.removeItem(LOT_KEY); localStorage.removeItem(SLIP_KEY); chosen.clear(); draft = null; await refreshAndRender(); if (viewAsStore) { addSampleInbox(); renderPage(); } toast('คืนข้อมูลตัวอย่างแล้ว'); });
    $('#open-inbox')?.addEventListener('click', () => { const waiting = inbox(); if (waiting.length === 1) return showSlip(waiting[0]); tab = 'slips'; slipKind = 'waiting'; drawBody(); content.querySelector('.ml-tabs').scrollIntoView({ block: 'center' }); });
    const storePick = $('#pick-store'); if (storePick) { prettySelects(storePick.parentElement); storePick.addEventListener('change', () => { store = storePick.value; chosen.clear(); picked = { category: ALL, type: '' }; status = ''; expiry = ''; slipKind = ''; query = ''; renderPage(); }); }
    $('#download-template')?.addEventListener('click', downloadTemplate);
    $('#export-materials').addEventListener('click', () => {
      if (tab !== 'lots' || !lotsReady || draft) return exportMaterials();
      csvFile(`CKR-materials-expiry-${today()}.csv`, [['รหัสวัสดุ', 'ชื่อวัสดุ', 'ประเภท', 'วันที่รับ', 'วันหมดอายุ', 'คงเหลือ', 'หน่วย', 'สถานะ', 'อายุที่เหลือ'], ...lotRows().map(row => [row.item.sku, row.item.name, typeOf(row.item), thaiDate(row.received_on), thaiDate(row.expires_on), row.remaining, row.item.unit, EXPIRY[row.key].label, leftText(row)])]);
    });
    $('#material-search').addEventListener('input', event => { query = event.target.value; drawBody(); });
    $('#refresh-materials').addEventListener('click', async () => { const error = await fetchMaterials(context); drawBody(); toast(error ? `โหลดข้อมูลบางส่วนไม่ได้: ${error.message}` : 'อัปเดตคลังวัสดุแล้ว', Boolean(error)); });
  }

  // ---------- โหมดนับยอด ----------
  function bindCount() {
    const inputs = [...content.querySelectorAll('.ms-count input,.ms-count select')];
    const summary = () => { const n = draft.size; content.querySelector('.ms-savebar span').innerHTML = n ? `แก้ไขแล้ว <b>${n}</b> รายการ` : 'ยังไม่ได้กรอกยอด'; content.querySelector('#save-count').disabled = !n; };
    inputs.forEach(input => {
      input.addEventListener('input', () => {
        const item = materials.find(row => String(row.id) === input.dataset.id); const entry = { ...draft.get(input.dataset.id) }; const field = input.dataset.field;
        const same = field === 'counted' ? input.value === '' : field === 'unit' ? input.value.trim() === item.unit : field === 'location' ? input.value === (item.location || '') : Number(input.value) === Number(item.minimum_quantity);
        if (same) delete entry[field]; else entry[field] = input.value;
        if (Object.keys(entry).length) draft.set(input.dataset.id, entry); else draft.delete(input.dataset.id);
        input.closest('tr').classList.toggle('changed', draft.has(input.dataset.id)); summary();
      });
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return; event.preventDefault();
        const column = inputs.filter(other => other.dataset.field === input.dataset.field); column[column.indexOf(input) + 1]?.focus();
      });
    });
    summary();
  }
  async function saveCount() {
    const rows = [...draft].map(([id, entry]) => ({ id, ...(entry.counted !== undefined ? { counted: Number(entry.counted) } : {}), ...(entry.unit !== undefined ? { unit: entry.unit.trim() } : {}), ...(entry.location !== undefined ? { location: entry.location } : {}), ...(entry.minimum !== undefined ? { minimum: Number(entry.minimum) } : {}) }));
    const bad = rows.find(row => ['counted', 'minimum'].some(key => row[key] !== undefined && !(row[key] >= 0)) || row.unit === '');
    if (bad) return toast(`ตรวจจำนวนและหน่วยนับของ ${materials.find(item => String(item.id) === bad.id)?.name}`, true);
    const button = content.querySelector('#save-count'); button.disabled = true;
    const error = await saveCounts(rows); if (error) { button.disabled = false; toast(error, true); }
  }
  async function saveCounts(rows) {
    if (usesDb(context)) {
      const opened = await Promise.all(rows.map(row => openedId(context, materials.find(item => String(item.id) === row.id))));
      const failed = opened.find(result => result.error);
      const { error } = failed || await context.supabase.rpc('record_material_counts', { p_rows: rows.map((row, index) => ({ ...row, id: opened[index].id })) });
      if (error) return `บันทึกยอดไม่สำเร็จ: ${error.message}`;
    } else {
      const now = new Date().toISOString();
      rows.forEach(row => {
        const item = materials.find(entry => String(entry.id) === row.id);
        if (row.unit) item.unit = row.unit;
        if (row.location !== undefined) item.location = row.location || null;
        if (row.minimum !== undefined) item.minimum_quantity = row.minimum;
        if (row.counted !== undefined) {
          const change = row.counted - Number(item.quantity);
          if (change) addLocalMovement(item, change > 0 ? 'receive' : 'issue', Math.abs(change), item.counted_at ? 'ปรับตามยอดนับ' : 'ยอดตั้งต้น', '', `นับได้ ${row.counted} จากยอดเดิม ${Number(item.quantity)}`);
          item.quantity = row.counted; item.counted_at = now;
        }
        item.updated_at = now;
      });
      saveLocal();
    }
    draft = null; await refreshAndRender(); toast(`บันทึกยอดแล้ว ${rows.length} รายการ`); return '';
  }

  // ---------- รายละเอียดและประวัติของวัสดุ ----------
  async function openDetail(id) {
    const item = materials.find(row => String(row.id) === String(id)); if (!item) return;
    const modal = document.createElement('div'); modal.className = 'modal-backdrop'; const manage = canEditList(context);
    const line = (label, value) => `<div class="axd-row"><span>${label}</span><em>${value}</em></div>`;
    modal.innerHTML = `<section class="asset-modal materials-modal af axd ms-detail" role="dialog" aria-modal="true" aria-label="${h(item.name)}"><header class="af-head axd-head"><div class="axd-head-text"><h2 class="ms-title"><span>${h(item.name)}</span>${manage ? `<button type="button" data-rename title="แก้ไขชื่อวัสดุ" aria-label="แก้ไขชื่อวัสดุ">${icon('pencil', 15)}</button>` : ''}</h2><p>${h(item.sku || '')}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header><div class="af-body"><div class="ms-hero">${photoHtml(item, manage)}<div class="ms-hero-info"><div class="ms-hero-stock">${stockCell(item)}${statusOf(item) === 'none' ? '' : badge(item)}</div>${line('หมวดหมู่', h(item.category))}${line('ประเภท', h(typeOf(item)))}${line('หน่วยนับ', h(item.unit))}${line('จำนวนขั้นต่ำ', amount(item.minimum_quantity))}${line('สถานที่จัดเก็บ', h(item.location || '—'))}${line('ผู้เบิกได้', item.reserved_for ? `เฉพาะ${h(item.reserved_for)}` : 'ทุกหน่วยงาน')}</div></div>${machinesHtml(item)}<div class="axd-grid">${line('รายละเอียด', h(item.description || '—'))}${line('อัปเดตล่าสุด', stamp(item.updated_at))}</div>${lotsHtml(item)}<h3 class="ms-sub">ประวัติรับเข้าและเบิกจ่าย</h3><div class="ms-moves one">กำลังโหลด…</div></div><div class="modal-actions af-foot">${shared && !manage ? `<span class="mc-lock">${icon('lock', 14)} ชื่อและภาพใช้ร่วมกันทุกหน่วยงาน</span>` : ''}<button type="button" class="button secondary" data-close>ปิด</button>${manage ? `<button type="button" class="button primary" data-edit>${icon('pencil', 16)} แก้ไขข้อมูล</button>` : ''}</div></section>`;
    document.body.append(modal); renderIcons(); loadMaterialImages(context);
    const close = () => modal.remove();
    modal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', close));
    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    modal.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => { close(); openMaterialForm({}, item); }));
    bindGallery(modal, context.viewPhoto);
    modal.querySelector('[data-rename]')?.addEventListener('click', () => renameInPlace(modal, item));
    modal.querySelectorAll('[data-lot]').forEach(button => button.addEventListener('click', () => openLotForm(item.id, button.dataset.lot, () => { close(); openDetail(item.id); })));
    modal.querySelectorAll('[data-asset]').forEach(button => button.addEventListener('click', () => context.openAsset?.(button.dataset.asset)));
    let list = movements.filter(move => String(move.material_id) === String(item.id)); let failed = '';
    if (usesDb(context) && !notOpened(item)) { const { data, error } = await context.supabase.from('inventory_movements').select('*').eq('material_id', item.id).order('created_at', { ascending: false }).limit(50); list = data || []; failed = error?.message || ''; }
    modal.querySelector('.ms-moves').innerHTML = failed ? `<div class="chart-empty">โหลดประวัติไม่ได้: ${h(failed)}</div>` : movementHtml(list, false) || '<div class="chart-empty">ยังไม่มีการรับเข้าหรือเบิกจ่าย</div>';
    renderIcons();
  }

  // หมึกและดรัม: ใช้กับเครื่องรุ่นใดได้ และหน่วยงานใดมีเครื่องนั้นอยู่ในทะเบียนครุภัณฑ์
  function machinesHtml(item) {
    if (!isPrinterSupply(typeOf(item)) && !item.compatible_models) return '';
    const { active, retired, departments, models, differs } = machinesFor(item, context.getAssets?.() || []);
    const kind = typeOf(item) === 'ดรัม' ? 'ดรัม' : 'หมึก';
    const chips = models.map(model => `<li class="${model.owned ? 'owned' : ''}">${icon(model.owned ? 'circle-check' : 'printer', 18)}<span>${h(model.name)}${model.owned ? `<small>มีในทะเบียน ${model.owned} เครื่อง</small>` : ''}</span></li>`).join('');
    const machine = asset => `<button type="button" class="ms-machine" data-asset="${h(asset.id)}">${icon('printer', 17)}<span><strong>${h(asset.name || '—')}</strong><small>${h([asset.asset_code || 'ไม่มีเลขครุภัณฑ์', placeOf(asset)].filter(Boolean).join(' '))}</small>${asset.assignee ? `<small>ผู้รับผิดชอบ ${h(asset.assignee)}</small>` : ''}${differs(asset) ? `<small class="ms-differs">ทะเบียนบันทึกหมึก ${h(asset.ink_model || '—')} ดรัม ${h(asset.drum_model || '—')}</small>` : ''}</span><em>${h(context.statusOf?.(asset) || asset.status || '')}</em></button>`;
    return `<section class="ms-fit"><h3 class="ms-sub">${kind}รุ่นนี้ใช้กับเครื่องพิมพ์</h3>${chips ? `<ul class="ms-models">${chips}</ul>` : `<p class="ms-hint">ยังไม่ได้ระบุรุ่นเครื่อง${canEditList(context) ? ' เพิ่มได้ที่ปุ่มแก้ไขข้อมูล' : ''}</p>`}
      <h3 class="ms-sub">หน่วยงานที่มีเครื่องใช้${kind}รุ่นนี้ ${active.length ? `<small>${active.length} เครื่อง ใน ${departments.length} หน่วยงาน</small>` : ''}</h3>
      ${departments.map(([name, list]) => `<div class="ms-dept"><h4>${icon('landmark', 15)}<span>${h(name)}</span><b>${list.length} เครื่อง</b></h4>${list.map(machine).join('')}</div>`).join('') || '<p class="ms-hint">ไม่พบเครื่องที่ใช้รุ่นนี้ในทะเบียนครุภัณฑ์</p>'}
      ${retired.length ? `<p class="ms-hint">ไม่นับเครื่องที่แทงจำหน่ายแล้ว ${retired.length} เครื่อง</p>` : ''}</section>`;
  }

  // สรุปหน่วยงานที่มีเครื่องในฟอร์ม เปลี่ยนตามชื่อและรุ่นที่ใส่อยู่
  function departmentSummary(name, compatible_models, type) {
    const { active, retired, departments } = machinesFor({ name, compatible_models }, context.getAssets?.() || []);
    const kind = type === 'ดรัม' ? 'ดรัม' : 'หมึก'; const gone = retired.length ? `<p class="ms-hint">ไม่นับเครื่องที่แทงจำหน่ายแล้ว ${retired.length} เครื่อง</p>` : '';
    return `<h4>หน่วยงานที่มีเครื่องใช้${kind}รุ่นนี้ ${active.length ? `<small>${active.length} เครื่อง ใน ${departments.length} หน่วยงาน</small>` : ''}</h4>${departments.length ? `<ul>${departments.map(([department, list]) => `<li>${icon('landmark', 16)}<span><strong>${h(department)}</strong><small>${h([...new Set(list.map(asset => asset.name))].join(', '))}</small></span><b>${list.length} เครื่อง</b></li>`).join('')}</ul>` : '<p class="ms-hint">ไม่พบเครื่องที่ใช้รุ่นนี้ในทะเบียนครุภัณฑ์</p>'}${gone}`;
  }

  // แก้ชื่อที่หัวหน้าต่างรายละเอียดได้ทันที โดยไม่ต้องเปิดฟอร์ม
  function renameInPlace(modal, item) {
    const head = modal.querySelector('.axd-head-text'); const before = head.innerHTML;
    head.innerHTML = `<form class="ms-rename"><input name="name" value="${h(item.name)}" required maxlength="200" aria-label="ชื่อวัสดุ" /><button type="submit" class="button">บันทึก</button><button type="button" class="button ghost">ยกเลิก</button></form>`;
    const form = head.querySelector('form'); const input = form.elements.name; input.focus(); input.select();
    const restore = () => { head.innerHTML = before; head.querySelector('.ms-title span').textContent = item.name; head.querySelector('[data-rename]').addEventListener('click', () => renameInPlace(modal, item)); };
    form.querySelector('.ghost').addEventListener('click', restore);
    form.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); restore(); } });
    form.addEventListener('submit', async event => {
      event.preventDefault(); const name = input.value.trim(); if (!name) return toast('กรอกชื่อวัสดุ', true);
      if (name === item.name) return restore();
      if (materials.some(row => row !== item && (!shared || row.list_id !== item.list_id) && squash(row.name) === squash(name))) return toast('มีวัสดุชื่อนี้อยู่แล้ว', true);
      const submit = form.querySelector('[type=submit]'); submit.disabled = true;
      if (usesDb(context)) { const { error } = await (shared ? context.supabase.from('inventory_material_list').update({ name }).eq('id', item.list_id) : context.supabase.from('inventory_materials').update({ name }).eq('id', item.id)).select('id').single(); if (error) { submit.disabled = false; return toast(`แก้ไขชื่อไม่สำเร็จ: ${error.message}`, true); } }
      (shared ? sameInAllStores(materials, item) : [item]).forEach(row => { row.name = name; row.updated_at = new Date().toISOString(); }); if (!usesDb(context)) saveLocal();
      restore(); modal.querySelector('.ms-detail').setAttribute('aria-label', name); drawBody(); toast(shared ? 'แก้ไขชื่อแล้ว ทุกหน่วยงานเห็นชื่อใหม่นี้' : 'แก้ไขชื่อวัสดุแล้ว');
    });
  }

  function addToAllStores(listed) {
    const now = new Date().toISOString(); const departments = [...new Set(materials.map(row => row.department))];
    materials.unshift(...rowsForStores([{ created_at: now, updated_at: now, ...listed, id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }], [], departments));
  }
  function openMaterialForm(seed = {}, existing = null) {
    const canAdd = label => (addOption() ? `data-add="${label}"` : '');
    if (existing) seed = existing; else seed = { category: picked.category === ALL ? '' : picked.category, material_type: picked.type, ...seed };
    const stocks = !shared || canManage(context); // ไอทีที่ไม่ได้ดูแลคลังนี้แก้ได้เฉพาะรายการกลาง
    const saveLabel = existing ? `${icon('check', 16)} บันทึกการแก้ไข` : `${icon('plus', 16)} บันทึกวัสดุ`;
    const modal = document.createElement('div'); modal.className = 'modal-backdrop';
    modal.innerHTML = `<section class="asset-modal materials-modal af" role="dialog" aria-modal="true" aria-labelledby="mf-title"><header class="af-head"><div class="af-head-icon">${icon(existing ? 'pencil' : 'package-plus', 22)}</div><div class="af-head-text"><span class="section-kicker">MATERIALS REGISTRY</span><h2 id="mf-title">${existing ? 'แก้ไขข้อมูลวัสดุ' : shared ? 'เพิ่มวัสดุในรายการกลาง' : 'เพิ่มวัสดุเข้าคลัง'}</h2><p>กรอกข้อมูลวัสดุ ช่องที่มี <b>*</b> จำเป็นต้องกรอก</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">×</button></header><form class="af-form"><div class="af-body">${shared ? `<div class="mc-note">${icon('share-2', 16)}<span><b>ใช้ร่วมกันทุกหน่วยงาน</b> ${existing ? 'เมื่อบันทึก ชื่อ ภาพ และรายละเอียดจะเปลี่ยนในคลังของทุกหน่วยงาน' : 'เมื่อบันทึก วัสดุนี้จะแสดงในคลังของทุกหน่วยงาน'}</span></div>` : ''}<section class="af-section"><div class="af-section-title"><span class="af-step">1</span><div><h3>ข้อมูลวัสดุ</h3><p>รหัส ชื่อ หมวดหมู่ และประเภท</p></div></div><div class="form-grid af-grid"><div class="field"><label class="field-label">รหัสวัสดุ</label><input name="sku" value="${context.escapeHtml(seed.sku || '')}" placeholder="เช่น MAT-001" /></div><div class="field"><label class="field-label">ชื่อวัสดุ <b>*</b></label><input name="name" value="${context.escapeHtml(seed.name || '')}" required placeholder="ชื่อวัสดุหรืออุปกรณ์" /></div><div class="field"><label class="field-label">หมวดหมู่ <b>*</b></label><select name="category" data-soft data-find="ค้นหาหมวดหมู่" ${canAdd('เพิ่มหมวดหมู่')}>${optionsHtml(context.escapeHtml, categoryNames(), seed.category || '', { icon: name => categoryLook(name).icon, color: name => categoryLook(name).color, placeholder: 'เลือกหมวดหมู่' })}</select></div><div class="field"><label class="field-label">ประเภท</label><select name="material_type" data-soft data-find="ค้นหาประเภท" ${canAdd('เพิ่มประเภท')}></select></div><div class="field af-span-2"><label class="field-label">เบิกได้เฉพาะหน่วยงาน</label><select name="reserved_for" data-soft data-find="ค้นหาหน่วยงาน"><option value="">ทุกหน่วยงานเบิกได้</option>${optionsHtml(context.escapeHtml, inOrder(context.catalogs?.departments, []), seed.reserved_for || '', { icon: () => 'landmark' })}</select></div><div class="field af-span-2" data-models hidden><label class="field-label">ใช้กับเครื่องพิมพ์รุ่น</label><div class="mp"></div><div class="mp-use"></div></div><div class="field af-span-2"><label class="field-label">รายละเอียด</label><input name="description" value="${context.escapeHtml(seed.description || '')}" placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)" /></div></div></section><section class="af-section"><div class="af-section-title"><span class="af-step">2</span><div><h3>${stocks ? 'จำนวนและการจัดเก็บ' : 'หน่วยนับ'}</h3><p>${!shared ? 'หน่วยนับ ยอดตั้งต้น จุดแจ้งเตือน และสถานที่เก็บ' : stocks ? `หน่วยนับใช้ร่วมกันทุกหน่วยงาน ส่วนจำนวนและสถานที่เป็นของคลัง${h(store)}` : 'ใช้ร่วมกันทุกหน่วยงาน'}</p></div></div><div class="form-grid af-grid"><div class="field"><label class="field-label">หน่วยนับ <b>*</b></label><select name="unit" data-soft data-find="ค้นหาหน่วยนับ" ${canAdd('เพิ่มหน่วยนับ')}>${optionsHtml(context.escapeHtml, unitNames(), seed.unit || 'ชิ้น')}</select></div>${existing || !stocks ? '' : `<div class="field"><label class="field-label">จำนวนรับเข้าเริ่มต้น</label><input name="initial_quantity" type="number" min="0" step="0.001" value="0" /></div>`}${existing || !lotsReady || !stocks ? '' : `<div class="ml-dates af-span-2" data-dates hidden><div class="form-grid af-grid">${dateFieldsHtml()}</div></div>`}${stocks ? `<div class="field"><label class="field-label">จำนวนขั้นต่ำ (แจ้งเตือนเมื่อเหลือเท่านี้หรือน้อยกว่า)</label><input name="minimum_quantity" type="number" min="0" step="0.001" value="${Number(seed.minimum_quantity ?? 0)}" /></div><div class="field"><label class="field-label">สถานที่จัดเก็บ</label><select name="location" data-soft data-find="ค้นหาสถานที่จัดเก็บ" ${canAdd('เพิ่มสถานที่')}><option value="">ยังไม่ระบุ</option>${optionsHtml(context.escapeHtml, locationNames(), seed.location || '', { icon: () => 'map-pin' })}</select></div>` : ''}</div></section><section class="af-section"><div class="af-section-title"><span class="af-step">3</span><div><h3>ภาพวัสดุ</h3><p>แนบได้สูงสุด 5 ภาพ (ไม่บังคับ) ภาพแรกเป็นภาพหลักที่แสดงในตาราง</p></div></div><div class="form-grid af-grid"><div class="field image-field material-image-field af-span-2"></div></div></section></div><div class="modal-actions af-foot"><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button primary">${saveLabel}</button></div></form></section>`;
    document.body.append(modal); renderIcons();
    const categoryInput = modal.querySelector('[name=category]');
    const typeSelect = modal.querySelector('[name=material_type]');
    const fillTypes = () => { const names = typeNames(categoryInput.value); const now = typeSelect.dataset.ready ? typeSelect.value : seed.material_type || ''; typeSelect.innerHTML = `<option value="">ไม่ระบุประเภท</option>${optionsHtml(context.escapeHtml, names, !typeSelect.dataset.ready || names.includes(now) ? now : '', { icon: typeIcon, color: () => categoryLook(categoryInput.value).color })}`; typeSelect.dataset.ready = '1'; };
    const nameInput = modal.querySelector('[name=name]');
    const picker = modelPicker({ box: modal.querySelector('.mp'), value: seed.compatible_models, getAssets: () => context.getAssets?.() || [], icon, renderIcons, escapeHtml: context.escapeHtml, onChange: list => { modal.querySelector('.mp-use').innerHTML = departmentSummary(nameInput.value, list, typeSelect.value); renderIcons(); } });
    const showModels = () => { picker.update(nameInput.value); modal.querySelector('[data-models]').hidden = !isPrinterSupply(typeSelect.value) && !seed.compatible_models && !(picker.found && /หมึก|ดรัม|toner|drum/i.test(nameInput.value)); };
    let typing; nameInput.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(showModels, 300); }); nameInput.addEventListener('change', showModels);
    categoryInput.addEventListener('change', () => { fillTypes(); showModels(); }); typeSelect.addEventListener('change', showModels); fillTypes(); showModels(); prettySelects(modal);
    // วัสดุคอมพิวเตอร์เก็บวันที่รับและวันหมดอายุของยอดรับเข้าเริ่มต้นด้วย
    const dates = modal.querySelector('[data-dates]'); const showDates = () => { if (dates) dates.hidden = !isDated(categoryInput.value); };
    if (dates) bindDateFields(dates); categoryInput.addEventListener('change', showDates); showDates();
    const field = photoField({ box: modal.querySelector('.material-image-field'), item: existing, icon, renderIcons, h: context.escapeHtml, toast, afterDraw: () => loadMaterialImages(context) });
    const close = () => { modal.remove(); field.destroy(); };
    modal.addEventListener('paste', event => { const images = Array.from(event.clipboardData?.items || []).filter(entry => entry.type.startsWith('image/')).map(entry => entry.getAsFile()).filter(Boolean); if (images.length) { event.preventDefault(); field.add(images); } });
    modal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', close));
    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    modal.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault(); clearTimeout(typing); showModels(); picker.commit();
      const submit = event.currentTarget.querySelector('[type=submit]'); const data = Object.fromEntries(new FormData(event.currentTarget));
      const material = { sku: String(data.sku || '').trim() || existing?.sku || `MAT-${Date.now()}`, name: String(data.name || '').trim(), category: String(data.category || '').trim(), material_type: String(data.material_type || '').trim() || null, reserved_for: String(data.reserved_for || '').trim() || null, compatible_models: modal.querySelector('[data-models]').hidden ? null : String(data.compatible_models || '').trim() || null, unit: String(data.unit || '').trim(), quantity: 0, minimum_quantity: Number(data.minimum_quantity) || 0, location: String(data.location || '').trim() || null, description: String(data.description || '').trim() || null };
      if (!material.name || !material.category || !material.unit) return toast('กรอกชื่อวัสดุ หมวดหมู่ และหน่วยนับให้ครบ', true);
      const same = shared ? materials.filter(row => row.list_id !== existing?.list_id) : [];
      if (same.some(row => row.sku === material.sku)) return toast(`มีรหัส ${material.sku} ในรายการกลางแล้ว`, true);
      if (same.some(row => squash(row.name) === squash(material.name))) return toast('มีวัสดุชื่อนี้ในรายการกลางแล้ว', true);
      const dated = Boolean(dates && !dates.hidden);
      if (dated && Number(data.initial_quantity) > 0 && dateError(data)) return toast(dateError(data), true);
      if (dated && data.expires_on && !(Number(data.initial_quantity) > 0)) return toast('กรอกจำนวนรับเข้าเริ่มต้น เพื่อเก็บวันหมดอายุของรอบนี้', true);
      // ค่าที่พิมพ์เพิ่มในฟอร์มถูกบันทึกเป็นตัวเลือกในหน้าตั้งค่าระบบด้วย
      const settings = context.catalogs || {};
      submit.disabled = true;
      if (addOption()) {
        if (!(settings.material_categories || []).includes(material.category)) await addOption()('material_categories', material.category);
        if (material.material_type && !context.typesOf(material.category).includes(material.material_type)) await addOption()('material_types', material.material_type, material.category);
        if (!(settings.material_units || []).includes(material.unit)) await addOption()('material_units', material.unit);
        if (material.location && !(settings.material_locations || []).includes(material.location)) await addOption()('material_locations', material.location);
        context.catalogs = context.getCatalogs?.() || settings;
      }
      const startQty = existing ? 0 : Number(data.initial_quantity) || 0;
      let startMovementFailed = false;
      submit.disabled = true; submit.textContent = 'กำลังบันทึก…';
      if (usesDb(context)) {
        const bucket = context.supabase.storage.from('inventory-material-images'); const uploaded = []; const paths = [];
        const fail = async message => { if (uploaded.length) await bucket.remove(uploaded); submit.disabled = false; submit.innerHTML = saveLabel; renderIcons(); toast(message, true); };
        for (const [n, photo] of field.photos.entries()) {
          if (photo.path) { paths.push(photo.path); continue; }
          const extension = photo.file.type === 'image/jpeg' ? 'jpg' : photo.file.type === 'image/png' ? 'png' : 'webp';
          const path = `materials/${safePath(material.sku)}-${safePath(material.name)}-${Date.now()}-${n + 1}.${extension}`;
          const { error: uploadError } = await bucket.upload(path, photo.file, { contentType: photo.file.type, upsert: false });
          if (uploadError) return fail(`อัปโหลดภาพไม่สำเร็จ: ${uploadError.message}`);
          uploaded.push(path); paths.push(path);
        }
        const { quantity: _initialStock, ...newMaterial } = material; const listed = { ...sharedPart(material), image_path: joinPhotos(paths) };
        const { data: created, error } = shared
          ? await (existing ? context.supabase.from('inventory_material_list').update(listed).eq('id', existing.list_id) : context.supabase.from('inventory_material_list').insert({ ...listed, created_by: context.session.user.id })).select().single()
          : existing
          ? await context.supabase.from('inventory_materials').update(forDb({ ...newMaterial, image_path: joinPhotos(paths) })).eq('id', existing.id).select().single()
          : await context.supabase.from('inventory_materials').insert(forDb({ ...newMaterial, ...inThisStore(), image_path: joinPhotos(paths), created_by: context.session.user.id })).select().single();
        if (error) return fail(`บันทึกวัสดุไม่สำเร็จ: ${error.message}`);
        const removed = photosOf(existing).map(photo => photo.path).filter(path => path && !paths.includes(path));
        if (removed.length) await bucket.remove(removed);
        let stockId = created.id; let stockError = null; const values = { minimum_quantity: material.minimum_quantity, location: material.location };
        const changed = Number(values.minimum_quantity) !== Number(existing?.minimum_quantity || 0) || (values.location || '') !== (existing?.location || '');
        if (shared && stocks && (startQty > 0 || changed)) ({ id: stockId, error: stockError } = await saveStoreValues(context, existing || { id: '@', list_id: created.id, department: store }, values));
        if (stockError) { startMovementFailed = true; toast(`บันทึกรายการกลางแล้ว แต่บันทึกข้อมูลของคลังไม่สำเร็จ: ${stockError.message}`, true); }
        else if (startQty > 0) {
          const { error: moveError } = await context.supabase.rpc(...receiveCall(dated && data, { p_material_id: stockId, p_type: 'receive', p_quantity: startQty, p_recipient: 'ยอดรับเข้าตั้งต้น', p_reference: null, p_note: 'เพิ่มวัสดุเข้าคลังครั้งแรก' }));
          if (moveError) { startMovementFailed = true; toast(`สร้างวัสดุแล้ว แต่บันทึกยอดรับเข้าตั้งต้นไม่สำเร็จ: ${moveError.message}`, true); }
        }
      } else {
        const localImage = joinPhotos(await Promise.all(field.photos.map(photo => photo.data || shrinkPhoto(photo.file))));
        if (shared) {
          const now = new Date().toISOString(); const listed = { ...sharedPart(material), image_data: localImage, updated_at: now };
          if (existing) sameInAllStores(materials, existing).forEach(row => Object.assign(row, listed)); else addToAllStores(listed);
          if (stocks) {
            const row = existing || listedInStore().find(item => item.sku === material.sku); Object.assign(row, { minimum_quantity: material.minimum_quantity, location: material.location });
            if (startQty > 0) { row.quantity = startQty; row.counted_at = now; addLocalMovement(row, 'receive', startQty, 'ยอดรับเข้าตั้งต้น'); if (dated) addLocalLot(row, startQty, data); }
          }
        } else if (existing) { const { quantity: _keep, ...changes } = material; Object.assign(existing, changes, { image_data: localImage }, { updated_at: new Date().toISOString() }); }
        else {
        const local = { ...material, department: store, image_data: localImage, id: `mat-${Date.now()}`, quantity: startQty, counted_at: startQty > 0 ? new Date().toISOString() : null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        materials.unshift(local);
        if (startQty > 0) { addLocalMovement(local, 'receive', startQty, 'ยอดรับเข้าตั้งต้น'); if (dated) addLocalLot(local, startQty, data); }
        }
        saveLocal();
      }
      if (shared && !existing && !(startQty > 0)) tab = 'catalog'; // วัสดุใหม่ที่ยังไม่มียอดอยู่ในรายการกลาง
      close(); await refreshAndRender(); if (!startMovementFailed) toast(shared ? (existing ? 'บันทึกแล้ว ทุกหน่วยงานเห็นข้อมูลชุดนี้' : 'เพิ่มวัสดุให้ทุกหน่วยงานแล้ว') : existing ? 'บันทึกการแก้ไขแล้ว' : 'บันทึกวัสดุเข้าคลังแล้ว');
    });
  }

  function openMovementForm(id, type) {
    const item = materials.find(row => String(row.id) === String(id)); if (!item) return;
    const receive = type === 'receive'; const modal = document.createElement('div'); modal.className = 'modal-backdrop';
    modal.innerHTML = `<section class="asset-modal materials-modal transaction-modal"><div class="modal-head"><div><span class="section-kicker">STOCK MOVEMENT</span><h2>${receive ? 'รับวัสดุเข้าคลัง' : 'เบิกวัสดุออก'}</h2><p>${context.escapeHtml(item.name)} · คงเหลือ ${amount(item.quantity)} ${context.escapeHtml(item.unit)}</p>${!receive && item.reserved_for ? `<p class="ms-warn">${icon('lock', 14)} เบิกได้เฉพาะ${context.escapeHtml(item.reserved_for)}</p>` : ''}</div><button class="icon-button" data-close aria-label="ปิด">${icon('x', 19)}</button></div><form><div class="form-grid"><div class="field"><label>จำนวน ${receive ? 'รับเข้า' : 'เบิกจ่าย'} <b>*</b></label><input name="quantity" type="number" min="0.001" step="0.001" max="${receive ? '' : Number(item.quantity)}" required autofocus /></div><div class="field"><label>${receive ? 'ผู้ส่งมอบ / เอกสารอ้างอิง' : 'ผู้เบิก / หน่วยงาน'} <b>*</b></label>${receive ? '<input name="recipient" required placeholder="ชื่อร้าน ผู้ส่งมอบ หรือเอกสาร" />' : `<select name="recipient" data-soft data-find="ค้นหาหน่วยงานหรือพิมพ์ชื่อผู้เบิก" data-add="ใช้ชื่อผู้เบิก">${optionsHtml(context.escapeHtml, inOrder(context.catalogs?.departments, []), item.reserved_for || '', { icon: () => 'landmark', placeholder: 'เลือกหน่วยงานหรือพิมพ์ชื่อ' })}</select>`}</div>${receive && lotsReady && isDated(item.category) ? dateFieldsHtml() : ''}${!receive && lotsReady && lotsOf(item, lots).some(lot => lot.expires_on) ? `<p class="ml-next">${icon('calendar-clock', 16)}<span>ระบบตัดจากรอบที่หมดอายุก่อน: หมดอายุ ${thaiDate(lotsOf(item, lots)[0].expires_on)} มี ${amount(lotsOf(item, lots)[0].remaining)} ${h(item.unit)}</span>${expiryBadge(lotsOf(item, lots)[0])}</p>` : ''}<div class="field"><label>เลขที่เอกสารอ้างอิง</label><input name="reference" placeholder="ใบรับ / ใบเบิก (ถ้ามี)" /></div><div class="field"><label>หมายเหตุ</label><input name="note" placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)" /></div></div><div class="modal-actions"><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="submit" class="button ${receive ? 'primary' : 'stock-submit-issue'}">${icon(receive ? 'arrow-down-left' : 'arrow-up-right', 16)} ${receive ? 'ยืนยันรับเข้า' : 'ยืนยันการเบิก'}</button></div></form></section>`;
    document.body.append(modal); renderIcons(); prettySelects(modal); bindDateFields(modal);
    modal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => modal.remove()));
    modal.addEventListener('click', event => { if (event.target === modal) modal.remove(); });
    modal.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); const qty = Number(data.quantity);
      if (!Number.isFinite(qty) || qty <= 0) return toast('ระบุจำนวนให้ถูกต้อง', true);
      if (!String(data.recipient || '').trim()) return toast('เลือกหน่วยงานหรือพิมพ์ชื่อผู้เบิก', true);
      if (!receive && qty > Number(item.quantity)) return toast(`จำนวนคงเหลือมีเพียง ${amount(item.quantity)} ${item.unit}`, true);
      const dated = receive && data.received_on !== undefined; if (dated && dateError(data)) return toast(dateError(data), true);
      const nextQuantity = Number(item.quantity) + (receive ? qty : -qty);
      const submit = event.currentTarget.querySelector('[type=submit]'); submit.disabled = true; submit.textContent = 'กำลังบันทึก…';
      if (usesDb(context)) {
        const opened = await openedId(context, item);
        const { error } = opened.error ? opened : await context.supabase.rpc(...receiveCall(dated && data, { p_material_id: opened.id, p_type: type, p_quantity: qty, p_recipient: data.recipient, p_reference: data.reference || null, p_note: data.note || null }));
        if (error) { submit.disabled = false; submit.textContent = receive ? 'ยืนยันรับเข้า' : 'ยืนยันการเบิก'; return toast(`บันทึก${receive ? 'รับเข้า' : 'เบิกจ่าย'}ไม่สำเร็จ: ${error.message}`, true); }
      } else {
        item.quantity = Number(item.quantity) + (receive ? qty : -qty); item.updated_at = item.counted_at = new Date().toISOString();
        addLocalMovement(item, type, qty, data.recipient, data.reference, data.note); if (dated) addLocalLot(item, qty, data); saveLocal();
      }
      const warning = !receive && nextQuantity <= Number(item.minimum_quantity);
      modal.remove(); await refreshAndRender(); toast(warning && !receive ? `เบิกจ่ายสำเร็จ · ${item.name} เหลือน้อยกว่าเกณฑ์ขั้นต่ำ` : `${receive ? 'รับเข้า' : 'เบิกจ่าย'}วัสดุเรียบร้อย`);
    });
  }

  async function refreshAndRender() { const error = await fetchMaterials(context); if (error) toast(error.message, true); renderPage(); }

  // รับเข้าแบบมีวันที่ใช้ RPC ที่บันทึกรอบไปพร้อมกัน นอกนั้นใช้ RPC เดิม
  function receiveCall(dates, params) {
    if (!dates) return ['record_inventory_movement', params];
    const { p_type: _type, ...rest } = params; return ['receive_inventory_lot', { ...rest, p_received_on: dates.received_on, p_expires_on: dates.expires_on || null }];
  }
  function addLocalMovement(item, type, quantity, recipient, reference = '', note = '') {
    if (type === 'issue') consumeLots(lots, item.id, quantity);
    movements.unshift({ id: `move-${Date.now()}-${Math.random()}`, material_id: item.id, transaction_type: type, quantity, recipient, reference, note, created_at: new Date().toISOString() });
  }

  async function importCsv(file) {
    const text = (await file.text()).replace(/^\uFEFF/, ''); const rows = parseCsv(text);
    if (rows.length < 2) return toast('ไฟล์ CSV ไม่มีรายการข้อมูล', true);
    const rawHeaders = rows.shift();
    const headers = rawHeaders.map(header => header.trim().toLocaleLowerCase());
    const usedColumns = new Set();
    const get = (row, ...names) => { const index = headers.findIndex(header => names.includes(header)); if (index >= 0) usedColumns.add(index); return index < 0 ? '' : row[index]?.trim() || ''; };
    const knownSkus = new Set(listedInStore().map(item => String(item.sku || '').trim().toLocaleLowerCase()).filter(Boolean)); const fileSkus = new Set();
    const checks = rows.map(row => {
      const missing = [['ชื่อวัสดุ', get(row, 'ชื่อวัสดุ', 'ชื่อ', 'name')], ['หมวดหมู่', get(row, 'หมวดหมู่', 'category')], ['หน่วย', get(row, 'หน่วย', 'หน่วยนับ', 'unit')]].filter(([, value]) => !value).map(([label]) => label);
      ['รหัสวัสดุ', 'รหัส', 'sku', 'จำนวนรับเข้า', 'รับเข้า', 'quantity', 'จำนวนขั้นต่ำ', 'ขั้นต่ำ', 'minimum_quantity', 'ประเภท', 'ประเภทหมึก', 'ชนิดหมึก', 'ink_type', 'material_type', 'เฉพาะหน่วยงาน', 'reserved_for', 'ใช้กับเครื่องพิมพ์รุ่น', 'compatible_models', 'สถานที่จัดเก็บ', 'สถานที่', 'location', 'รายละเอียด', 'description'].forEach(name => get(row, name));
      if (missing.length) return { cells: row, status: 'skip', reason: `ไม่มี${missing.join(', ')}` };
      const sku = get(row, 'รหัสวัสดุ', 'รหัส', 'sku').toLocaleLowerCase(); const qtyText = get(row, 'จำนวนรับเข้า', 'รับเข้า', 'quantity');
      const note = qtyText && !Number.isFinite(Number(qtyText)) ? `จำนวนรับเข้า “${qtyText}” ไม่ใช่ตัวเลข · จะนับเป็น 0` : '';
      if (sku && (knownSkus.has(sku) || fileSkus.has(sku))) { const result = { cells: row, status: 'update', note: note || (fileSkus.has(sku) ? 'รหัสซ้ำในไฟล์ · จะอัปเดตทับแถวก่อนหน้า' : 'มีรหัสนี้แล้ว · จะอัปเดตข้อมูลและรับเข้าเพิ่ม') }; fileSkus.add(sku); return result; }
      if (sku) fileSkus.add(sku);
      return { cells: row, status: 'new', note };
    });
    if (!await csvPreview({ title: 'นำเข้าวัสดุจากไฟล์ CSV', fileName: file.name, headers: rawHeaders, rows: checks, usedColumns })) return;
    let imported = 0; let failed = 0;
    for (const [rowIndex, row] of rows.entries()) {
      if (checks[rowIndex].status === 'skip') { failed++; continue; }
      const name = get(row, 'ชื่อวัสดุ', 'ชื่อ', 'name'); const categoryName = get(row, 'หมวดหมู่', 'category');
      const unit = get(row, 'หน่วย', 'หน่วยนับ', 'unit');
      const sku = get(row, 'รหัสวัสดุ', 'รหัส', 'sku') || `MAT-${Date.now()}-${imported}`;
      const qty = Number(get(row, 'จำนวนรับเข้า', 'รับเข้า', 'quantity')) || 0;
      const min = Number(get(row, 'จำนวนขั้นต่ำ', 'ขั้นต่ำ', 'minimum_quantity')) || 0;
      const record = { sku, name, category: categoryName, material_type: get(row, 'ประเภท', 'ประเภทหมึก', 'ชนิดหมึก', 'ink_type', 'material_type') || null, reserved_for: get(row, 'เฉพาะหน่วยงาน', 'reserved_for') || null, unit, minimum_quantity: min, location: get(row, 'สถานที่จัดเก็บ', 'สถานที่', 'location') || null, description: get(row, 'รายละเอียด', 'description') || null };
      // ไฟล์รุ่นเก่าไม่มีคอลัมน์นี้ จึงไม่ล้างค่าที่มีอยู่
      const models = get(row, 'ใช้กับเครื่องพิมพ์รุ่น', 'compatible_models'); if (models) record.compatible_models = models;
      if (usesDb(context)) {
        const table = shared ? 'inventory_material_list' : 'inventory_materials';
        const { data: existing } = await context.supabase.from(table).select('id').match({ sku, ...(shared ? {} : inThisStore()) }).maybeSingle();
        const result = shared
          ? await (existing ? context.supabase.from(table).update(sharedPart(record)).eq('id', existing.id) : context.supabase.from(table).insert({ ...sharedPart(record), created_by: context.session.user.id })).select().single()
          : existing
          ? await context.supabase.from('inventory_materials').update(forDb(record)).eq('id', existing.id).select().single()
          : await context.supabase.from('inventory_materials').insert(forDb({ ...record, ...inThisStore(), created_by: context.session.user.id })).select().single();
        if (result.error) { failed++; continue; }
        let stockId = result.data.id;
        if (shared && canManage(context) && (qty > 0 || min > 0 || record.location)) {
          const row = listedInStore().find(item => item.list_id === result.data.id) || { id: '@', list_id: result.data.id, department: store };
          const saved = await saveStoreValues(context, row, { minimum_quantity: min, location: record.location }); if (saved.error) { failed++; continue; }
          stockId = saved.id;
        }
        if (qty > 0 && canManage(context)) {
          const { error } = await context.supabase.rpc('record_inventory_movement', { p_material_id: stockId, p_type: 'receive', p_quantity: qty, p_recipient: 'นำเข้าจากไฟล์ CSV', p_reference: file.name, p_note: 'นำเข้ารายการคลังวัสดุ' });
          if (error) { failed++; continue; }
        }
      } else {
        let existing = listedInStore().find(item => item.sku === sku);
        if (shared) {
          const listed = { ...sharedPart(record), updated_at: new Date().toISOString() };
          if (existing) sameInAllStores(materials, existing).forEach(row => Object.assign(row, listed)); else { addToAllStores(listed); existing = listedInStore().find(item => item.sku === sku); }
          if (canManage(context)) Object.assign(existing, { minimum_quantity: min, location: record.location });
        } else if (existing) Object.assign(existing, record);
        else { existing = { ...record, department: store, id: `mat-${Date.now()}-${imported}`, quantity: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; materials.push(existing); }
        if (qty > 0 && canManage(context)) { existing.counted_at = new Date().toISOString(); existing.quantity = Number(existing.quantity) + qty; addLocalMovement(existing, 'receive', qty, 'นำเข้าจากไฟล์ CSV', file.name); }
      }
      imported++;
    }
    if (!usesDb(context)) saveLocal();
    await refreshAndRender();
    toast(`นำเข้าสำเร็จ ${imported} รายการ${failed ? ` · ข้าม/ผิดพลาด ${failed} รายการ` : ''}`, failed > 0);
  }
}

export function parseCsv(text) {
  const result = []; let row = []; let value = ''; let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') { value += '"'; index++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(value); value = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && text[index + 1] === '\n') index++; row.push(value); if (row.some(cell => cell.trim())) result.push(row); row = []; value = ''; }
    else value += char;
  }
  row.push(value); if (row.some(cell => cell.trim())) result.push(row);
  return result;
}

function csvFile(filename, rows) {
  const csv = '\ufeff' + rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const anchor = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: filename });
  anchor.click(); URL.revokeObjectURL(anchor.href);
}
function downloadTemplate() {
  csvFile('CKR-materials-template.csv', [['รหัสวัสดุ', 'ชื่อวัสดุ', 'หมวดหมู่', 'ประเภท', 'หน่วย', 'จำนวนรับเข้า', 'จำนวนขั้นต่ำ', 'สถานที่จัดเก็บ', 'เฉพาะหน่วยงาน', 'ใช้กับเครื่องพิมพ์รุ่น', 'รายละเอียด'], ['MAT-001', 'หมึกพิมพ์ตัวอย่าง', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', '20', '5', 'ห้องคลังวัสดุ', '', 'HP LaserJet Pro P1102, HP LaserJet Pro M1132', '']]);
}
function exportMaterials() {
  csvFile(`CKR-materials-${new Date().toISOString().slice(0, 10)}.csv`, [['รหัสวัสดุ', 'ชื่อวัสดุ', 'หมวดหมู่', 'ประเภท', 'หน่วย', 'จำนวนคงเหลือ', 'จำนวนขั้นต่ำ', 'สถานที่จัดเก็บ', 'เฉพาะหน่วยงาน', 'ใช้กับเครื่องพิมพ์รุ่น', 'รายละเอียด'], ...inStore().map(item => [item.sku, item.name, item.category, item.material_type || item.ink_type, item.unit, statusOf(item) === 'none' ? '' : item.quantity, item.minimum_quantity, item.location, item.reserved_for, item.compatible_models, item.description])]);
}
