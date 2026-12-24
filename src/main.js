import { createClient } from '@supabase/supabase-js';
import { createIcons, icons } from 'lucide';
import { isMenuVisible, loadMenuVisibility, renderMenuVisibility } from './menu-visibility.js';
import { isPaused, isTester, pausedTag, renderPaused, testerNoteHtml } from './under-development.js';
import { renderMaterialsPage, loadMaterialsOnce, materialUseCount, renameInMaterials } from './materials.js';
import { materialCategoriesCard, materialListCard, fillMaterialUse } from './material-settings.js';
import { MATERIAL_SEED } from './materials-seed.js';
import { prettySelects } from './pretty-select.js';
import { renderUserAccess } from './users.js';
import { renderProfile } from './profile.js';
import { can, roleInfo, roleLabel } from './roles.js';
import { renderDashboard, yearPicker, bindYearPicker, categoryCards, CATEGORY_CARDS } from './dashboard.js';
import './dashboard-fx.css';
import './style.css';
import './theme-topnav.css';
import './login.css';
import './asset-form.css';
import './asset-table.css';
import './settings-categories.css';
import './wide-layout.css';
import { takePage, showPage } from './page-swap.js';
import { csvPreview } from './csv-preview.js';
import { renderInspectionReport } from './inspection-report.js';
import { REPORTS, isReport, renderReport, reportTabs, signatures, printLandscape } from './reports.js';
import { renderAllocation, openAllocationRequests } from './allocation.js';
import * as Allocation from './allocation-store.js';
import { renderBorrow } from './borrow.js';
import { load as loadBorrow, lentAssets, lentInfo, thDate as loanDate } from './borrow-store.js';
import { bulkEdit } from './bulk-edit.js';
import './bulk-move.css';
import { pageSlice, mountFooter } from './table-pager.js';
import './table-pager.css';
import { columnSort } from './column-sort.js';
import './nav-dropdown.css';
import { renderQrLabels, renderScanPage, scanTargetId, clearScanTarget } from './qr-labels.js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const isConfigured = Boolean(supabaseUrl && supabaseKey && !supabaseUrl.includes('YOUR_PROJECT') && !supabaseKey.includes('YOUR_'));
const supabase = isConfigured ? createClient(supabaseUrl, supabaseKey) : null;
if (!supabase) loadMenuVisibility(null);
const demoAssets = [
  { id: 'a1', asset_code: 'IT-2568-001', name: 'เครื่องคอมพิวเตอร์สำนักงาน', category: 'คอมพิวเตอร์', brand: 'Dell OptiPlex 7010', serial_number: 'DL-OP7010-8821', location: 'ห้องปฏิบัติการคอมพิวเตอร์', department: 'งานเทคโนโลยีสารสนเทศ', status: 'ใช้งานปกติ', purchase_date: '2025-02-14' },
  { id: 'a2', asset_code: 'IT-2568-002', name: 'เครื่องคอมพิวเตอร์สำนักงาน', category: 'คอมพิวเตอร์', brand: 'HP ProDesk 400 G9', serial_number: 'HP-PD400-1342', location: 'ห้องธุรการ', department: 'งานบริหารและพัฒนาทรัพยากรบุคคล', status: 'ใช้งานปกติ', purchase_date: '2025-01-28' },
  { id: 'a3', asset_code: 'IT-2567-018', name: 'เครื่องพิมพ์เลเซอร์ขาวดำ', category: 'อุปกรณ์ต่อพ่วง', brand: 'Brother HL-L2375DW', serial_number: 'BR-L2375-7123', location: 'ห้องงานการเงิน', department: 'งานการเงินและบัญชี', status: 'รอซ่อม', purchase_date: '2024-08-05' },
  { id: 'a4', asset_code: 'IT-2567-011', name: 'จอภาพ LED 24 นิ้ว', category: 'อุปกรณ์ต่อพ่วง', brand: 'Dell P2422H', serial_number: 'DL-P2422-9918', location: 'ห้องเรียน 302', department: 'งานการศึกษา', status: 'ใช้งานปกติ', purchase_date: '2024-06-19' },
  { id: 'a5', asset_code: 'IT-2566-007', name: 'เครื่องสำรองไฟ 1000VA', category: 'อุปกรณ์เครือข่าย', brand: 'APC BX1100LI-MS', serial_number: 'APC-BX11-0201', location: 'ห้อง Server', department: 'งานเทคโนโลยีสารสนเทศ', status: 'ส่งซ่อม', purchase_date: '2023-11-12' },
  { id: 'a6', asset_code: 'IT-2566-003', name: 'เครื่องฉายภาพโปรเจคเตอร์', category: 'อุปกรณ์ต่อพ่วง', brand: 'Epson EB-FH52', serial_number: 'EP-FH52-4491', location: 'ห้องประชุมศรีจักรี', department: 'งานบริหาร', status: 'ใกล้ครบอายุ', purchase_date: '2023-04-21' },
];
let assets = loadDemoAssets();
let session = null;
let userRole = null;
let userDepartmentIds = [];
let userFullName = '';
const defaultCatalogs = {
  asset_categories: ['คอมพิวเตอร์', 'ไฟฟ้าและวิทยุ', 'โฆษณาและเผยแพร่', 'อื่น ๆ'], asset_types: ['เครื่องคอมพิวเตอร์', 'โน้ตบุ๊ก', 'จอภาพ', 'เครื่องพิมพ์', 'สแกนเนอร์', 'เครื่องสำรองไฟ (UPS)', 'อุปกรณ์เครือข่าย', 'อื่น ๆ'], asset_statuses: ['พร้อมใช้งาน', 'กำลังใช้งาน', 'เครื่องสำรอง', 'ซ่อมบำรุง', 'รอแทงจำหน่าย', 'แทงจำหน่าย', 'ใกล้ครบอายุ'], locations: [], departments: [], buildings: [], floors: [], assignees: [],
  material_categories: ['วัสดุสำนักงาน', 'วัสดุคอมพิวเตอร์', 'อุปกรณ์โสตทัศนูปกรณ์', 'วัสดุทำความสะอาด'],
  material_types: [], material_locations: [], ink_types: ['หมึกอิงค์เจ็ท', 'หมึกเลเซอร์ (Toner)', 'ดรัม/ชุดสร้างภาพ', 'ตลับหมึก'], material_units: ['ชิ้น', 'กล่อง', 'ตลับ', 'ขวด', 'รีม', 'ม้วน', 'ชุด', 'เส้น']
};
let systemOptions = loadDemoSystemOptions();
let catalogs = deriveCatalogs(systemOptions);
let assetCategories = catalogs.asset_categories;
let activeNav = 'ภาพรวม';
let searchTerm = '';
const selectedAssetIds = new Set(); // rows ticked for bulk edit (asset register page only)
let categoryFilter = 'ทั้งหมด';
let statusFilter = 'ทั้งหมด';
let view = 'dashboard';
let dashboardYear = localStorage.getItem('bcn-ckr-dashboard-year') || 'ทั้งหมด';
let dashboardDept = localStorage.getItem('bcn-ckr-dashboard-dept') || 'ทั้งหมด';
const AGE_BANDS = [['ไม่ถึง 3 ปี', 3, '#26b39a'], ['3–5 ปี', 5, '#2f8fe0'], ['5–7 ปี', 7, '#f2a541'], ['เกิน 7 ปี', Infinity, '#ef6f8a']];
function assetAgeYears(asset) {
  const raw = asset.received_date || asset.purchase_date;
  const date = raw ? new Date(`${raw}T00:00:00`) : null;
  if (date && !Number.isNaN(date.getTime())) return Math.max(0, (Date.now() - date.getTime()) / (365.25 * 864e5));
  const fy = Number(asset.fiscal_year);
  if (fy) { const d = new Date(); return Math.max(0, d.getFullYear() + 543 + (d.getMonth() >= 9 ? 1 : 0) - fy); }
  return null;
}
// Calendar time since วันที่ได้รับ. Both texts below are calculated from it and never stored
// (the it_assets.useful_life_years column from migration 202612230001 is unused).
function usedFor(value, today = new Date()) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (new Date(y, mo, d) > end) return { future: true };
  // The same day n months later, or that month's last day when it is shorter (31 ม.ค. → 28 ก.พ.).
  const anniversary = n => new Date(y, mo + n, Math.min(d, new Date(y, mo + n + 1, 0).getDate()));
  let months = (end.getFullYear() - y) * 12 + end.getMonth() - mo;
  if (anniversary(months) > end) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12, days: Math.round((end - anniversary(months)) / 864e5) };
}
function usedForText(value) { const u = usedFor(value); return !u ? '' : u.future ? 'ยังไม่ถึงวันที่ได้รับ' : `${u.years} ปี ${u.months} เดือน ${u.days} วัน`; }
// อายุการใช้งาน (ปี): completed years only.
function ageYearsText(value) { const u = usedFor(value); return !u ? '' : u.future ? 'ยังไม่ถึงวันที่ได้รับ' : u.years ? `${u.years} ปี` : 'ไม่ถึง 1 ปี'; }
function ageSummary(list) {
  const ages = list.map(assetAgeYears); const known = ages.filter(a => a !== null);
  const bands = AGE_BANDS.map(([name, , color]) => ({ name, color, count: 0 }));
  known.forEach(a => { bands[AGE_BANDS.findIndex(([, lim]) => a < lim)].count += 1; });
  return { bands, total: list.length, known: known.length, unknown: list.length - known.length, avg: known.length ? known.reduce((x, y) => x + y, 0) / known.length : 0 };
}
const fxStyle = 'c'; // in-place animated updates + click charts to cross-filter (user picked option C)
let dashPick = null; // { type: 'cat' | 'status' | 'bld', key, label }
const thumbUrls = new Map(); // storage path -> { url, at }
let menuChanged = false;
let shownView = '';
let openDropdown = '';
let mobileMenuOpen = false;
const thaiDateLabel = (date = new Date()) => date.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const thaiTimeLabel = (date = new Date()) => `เวลา ${date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} น.`;
setInterval(() => { const time = document.querySelector('#header-time'); if (!time) return; const now = new Date(); time.textContent = thaiTimeLabel(now); const date = document.querySelector('#header-date'); if (date) date.textContent = thaiDateLabel(now); }, 1000);
const closeDropdowns = () => { openDropdown = ''; document.querySelectorAll('.nav-dropdown.open').forEach(dropdown => { dropdown.classList.remove('open'); dropdown.querySelector('.nav-parent')?.setAttribute('aria-expanded', 'false'); }); };
document.addEventListener('click', event => { if (!openDropdown || event.target.closest?.('.nav-dropdown')) return; closeDropdowns(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && openDropdown) closeDropdowns(); });
let settingsTab = localStorage.getItem('bcn-ckr-settings-tab') || 'assets';
let pickedTypeCategory = '';
let pickedMaterialCategory = '';
// Preview switcher for the departments settings panel (?dp=a|b|c).
let pickedDepartment = '';
// settings: department shown in the right-hand pane
const icon = (name, size = 18) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const dateThai = value => value ? new Date(value).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '—';

function renderIcons() {
  createIcons({ icons });
}

function loadDemoAssets() {
  try { return JSON.parse(localStorage.getItem('bcn-ckr-demo-assets') || localStorage.getItem('bcjr-demo-assets')) || [...demoAssets]; }
  catch { return [...demoAssets]; }
}
function saveDemoAssets() {
  if (!supabase) localStorage.setItem('bcn-ckr-demo-assets', JSON.stringify(assets));
}
function loadDemoSystemOptions() {
  try {
    const saved = JSON.parse(localStorage.getItem('bcn-ckr-system-options') || 'null');
    if (Array.isArray(saved)) {
      const present = new Set(saved.map(option => option.option_type));
      return [...saved, ...Object.entries(defaultCatalogs).filter(([type]) => !present.has(type)).flatMap(([option_type, values]) => values.map((value, sort_order) => ({ id: `default-${option_type}-${sort_order}`, option_type, value, is_active: true, sort_order })))];
    }
  } catch { /* use defaults */ }
  return Object.entries(defaultCatalogs).flatMap(([option_type, values]) => values.map((value, sort_order) => ({ id: `default-${option_type}-${sort_order}`, option_type, value, is_active: true, sort_order })));
}
// "อื่น ๆ" (other) always goes to the bottom of every dropdown.
function isOtherOption(value) { return /^(ครุภัณฑ์)?\s*อื่น\s*ๆ?[\s.…]*$/.test(String(value || '').trim()); }
function otherLast(values) { return [...(values || [])].sort((a, b) => Number(isOtherOption(a)) - Number(isOtherOption(b))); }
function deriveCatalogs(options) {
  return Object.fromEntries(Object.keys(defaultCatalogs).map(type => [type, otherLast(options.filter(option => option.option_type === type && option.is_active !== false).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(option => option.value))]));
}
const printerTypePattern = /เครื่องพิมพ์|ปริ้นเตอร์|พริ้นเตอร์|printer/i;
function isPrinterType(value) { return printerTypePattern.test(String(value || '')); }
const printerColumns = ['asset_type', 'ink_model', 'drum_model'];
// Until migration 202612150003 is run, it_assets lacks these columns: keep the data in notes instead of failing.
function isMissingPrinterColumnError(error) { return Boolean(error) && (error.code === 'PGRST204' || error.code === '42703') && printerColumns.some(column => String(error.message || '').includes(column)); }
const saveErrorText = error => (String(error.message || '').includes('gfmis_code') && ['PGRST204', '42703'].includes(error.code) ? 'ยังบันทึกเลข GFMIS ไม่ได้ · ต้องรันไฟล์ SQL เลข GFMIS ใน Supabase ก่อน' : 'บันทึกไม่สำเร็จ: ' + error.message);
function withoutPrinterColumns(record) {
  const { asset_type, ink_model, drum_model, ...rest } = record;
  const extra = [asset_type && `ประเภทอุปกรณ์: ${asset_type}`, ink_model && `หมึก: ${ink_model}`, drum_model && `ดรัม/ชุดสร้างภาพ: ${drum_model}`].filter(Boolean).join(' · ');
  return extra ? { ...rest, notes: [rest.notes, extra].filter(Boolean).join(' · ') } : rest;
}
function assetTypeOptions() { return catalogs.asset_types?.length ? catalogs.asset_types : defaultCatalogs.asset_types; }
// Asset types sit under an asset category: system_options.department_id holds the parent category option's id (same self-reference that assignees use for departments).
function categoryOption(name) { const key = normalizeAssetCategory(name); return key ? systemOptions.find(option => option.option_type === 'asset_categories' && normalizeAssetCategory(option.value) === key) : null; }
function categoryAssetTypes(name) { const parent = categoryOption(name); return parent ? systemOptions.filter(option => option.option_type === 'asset_types' && option.is_active !== false && String(option.department_id || '') === String(parent.id)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(option => option.value) : []; }
function normalizeAssetCategory(value) { return String(value || '').trim().replace(/^ครุภัณฑ์\s*/, '').trim(); }
// ตัวเลือกคลังวัสดุบนเว็บตัวอย่างก่อนรัน SQL (ยังไม่มี material_types): เก็บในเบราว์เซอร์ ไม่แตะฐานข้อมูลจริง
const MATERIAL_OPTION_TYPES = ['material_categories', 'material_types', 'material_units', 'material_locations'];
const MATERIAL_OPTIONS_KEY = 'bcn-ckr-preview-material-options';
let materialOptionsLocal = !supabase;
const savesToDb = type => Boolean(supabase && session?.user) && !(materialOptionsLocal && MATERIAL_OPTION_TYPES.includes(type));
function seedMaterialOptions(existing) {
  const list = [...existing]; const find = (type, value) => list.find(o => o.option_type === type && o.value === value);
  const add = (option_type, value, department_id = null) => { if (!find(option_type, value)) list.push({ id: `seed-${option_type}-${list.length}`, option_type, value, department_id, is_active: true, sort_order: list.filter(o => o.option_type === option_type).length }); };
  MATERIAL_SEED.forEach(([, , category, type, unit]) => { add('material_categories', category); add('material_types', type, find('material_categories', category).id); add('material_units', unit); });
  add('material_locations', 'ห้องคลังวัสดุ');
  return list;
}
function useLocalMaterialOptions() {
  if (systemOptions.some(o => o.option_type === 'material_types')) { materialOptionsLocal = !supabase; return; }
  if (supabase && location.hostname === 'ckr-datacenter.pages.dev') { materialOptionsLocal = false; return; }
  materialOptionsLocal = true;
  let saved = null; try { saved = supabase ? JSON.parse(localStorage.getItem(MATERIAL_OPTIONS_KEY)) : null; } catch { /* ใช้ค่าตั้งต้น */ }
  const isMaterial = o => MATERIAL_OPTION_TYPES.includes(o.option_type);
  systemOptions = [...systemOptions.filter(o => !isMaterial(o)), ...(Array.isArray(saved) ? saved : seedMaterialOptions(systemOptions.filter(isMaterial)))];
}
if (!supabase) { useLocalMaterialOptions(); catalogs = deriveCatalogs(systemOptions); }
function materialTypesOf(category) {
  const parent = systemOptions.find(o => o.option_type === 'material_categories' && o.value === category);
  return parent ? otherLast(systemOptions.filter(o => o.option_type === 'material_types' && o.is_active !== false && String(o.department_id || '') === String(parent.id)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(o => o.value)) : [];
}
// เพิ่มตัวเลือกจากฟอร์มวัสดุเมื่อพิมพ์ชื่อที่ยังไม่มี
async function addMaterialOption(type, value, category = '') {
  const parent = type === 'material_types' ? systemOptions.find(o => o.option_type === 'material_categories' && o.value === category)?.id : null;
  return addSystemOption(type, value, parent, '', { keepCurrentView: true });
}
function applySystemOptions() {
  catalogs = deriveCatalogs(systemOptions); assetCategories = [...new Set(catalogs.asset_categories.map(normalizeAssetCategory).filter(Boolean))];
  if (typeof statusMetrics !== 'undefined') {
    const templates = defaultStatusMetrics;
    statusMetrics = catalogs.asset_statuses.map((name, index) => {
      const template = templates.find(item => item.name === name || item.matches.includes(name));
      return template ? { ...template, name, matches: [...new Set([name, ...template.matches])] } : { name, icon: 'circle-dot', tone: ['blue', 'mint', 'amber', 'violet'][index % 4], matches: [name] };
    });
  }
}
function saveDemoSystemOptions() {
  if (!supabase) localStorage.setItem('bcn-ckr-system-options', JSON.stringify(systemOptions));
  else if (materialOptionsLocal) localStorage.setItem(MATERIAL_OPTIONS_KEY, JSON.stringify(systemOptions.filter(o => MATERIAL_OPTION_TYPES.includes(o.option_type))));
}
async function refreshSystemOptionType(type) {
  if (!savesToDb(type)) return true;
  const { data, error } = await supabase.from('system_options').select('*').eq('option_type', type).order('sort_order').order('value');
  if (error) { toast(`ตรวจสอบรายการ${catalogGroups.find(group => group[0] === type)?.[1] || ''}ไม่ได้: ${error.message}`, true); return false; }
  systemOptions = [...systemOptions.filter(option => option.option_type !== type), ...(data || [])];
  applySystemOptions();
  return true;
}
async function loadSystemOptions() {
  if (!supabase || !session?.user) { systemOptions = loadDemoSystemOptions(); useLocalMaterialOptions(); applySystemOptions(); return; }
  const { data, error } = await supabase.from('system_options').select('*').order('option_type').order('sort_order').order('value');
  if (error) { toast(`โหลดค่าตั้งค่าไม่ได้: ${error.message}`, true); return; }
  systemOptions = data || []; useLocalMaterialOptions(); applySystemOptions();
}
const catalogGroups = [
  ['asset_categories', 'หมวดหมู่ครุภัณฑ์', 'ใช้แบ่งหมวดในทะเบียนและสรุปภาพรวม'], ['asset_types', 'ประเภทอุปกรณ์', 'เช่น เครื่องคอมพิวเตอร์ จอภาพ เครื่องพิมพ์ · ประเภท “เครื่องพิมพ์” จะให้กรอกข้อมูลหมึกและดรัม'], ['asset_statuses', 'สถานะครุภัณฑ์', 'ตัวเลือกสถานะที่ใช้ในทะเบียนและสรุปภาพรวม'], ['locations', 'สถานที่ใช้งาน/จัดเก็บ', 'เช่น ห้องปฏิบัติการหรือห้องทำงาน'],
  ['departments', 'หน่วยงาน', 'หน่วยงานเจ้าของหรือรับผิดชอบครุภัณฑ์'], ['buildings', 'อาคาร', 'ชื่ออาคารภายในวิทยาลัย'], ['floors', 'ชั้น', 'ชั้นหรือระดับของอาคาร'],
  ['assignees', 'ผู้รับผิดชอบ', 'รายชื่อผู้ดูแลครุภัณฑ์'], ['material_categories', 'หมวดหมู่วัสดุ', 'หมวดหมู่สำหรับคลังวัสดุ'], ['material_types', 'ประเภทวัสดุ', 'ประเภทในแต่ละหมวดหมู่วัสดุ'], ['material_locations', 'สถานที่จัดเก็บวัสดุ', 'ห้อง ตู้ หรือชั้นวางที่เก็บวัสดุ'],
  ['ink_types', 'ประเภทของหมึก', 'เช่น หมึกอิงค์เจ็ท หมึกเลเซอร์ หรือดรัม'], ['material_units', 'หน่วยนับวัสดุ', 'เช่น ชิ้น กล่อง ตลับ หรือรีม']
];
function canManageSettings() { return can('manageSettings', userRole, Boolean(supabase)); }
// ผู้ลงข้อมูลหน่วยงาน works only on assets of the departments assigned to the account; other editors work on all of them.
function isDepartmentScoped() { return Boolean(supabase) && userRole === 'dept_staff'; }
function editableDepartments() { return isDepartmentScoped() ? systemOptions.filter(o => o.option_type === 'departments' && userDepartmentIds.includes(String(o.id))).map(o => o.value) : catalogs.departments; }
function canEditDepartment(name) { return !isDepartmentScoped() || editableDepartments().includes(String(name || '').trim()); }
// Departments of the signed-in account (user_roles.department_ids, set on the users page).
function accountDepartments() {
  if (!supabase) { const sample = dashboardDepts().find(d => d !== 'ไม่ระบุหน่วยงาน'); return sample ? [sample] : []; }
  return systemOptions.filter(o => o.option_type === 'departments' && userDepartmentIds.includes(String(o.id))).map(o => o.value);
}
// Borrowers a top administrator can pick: the names under ตั้งค่าระบบ › หน่วยงานและผู้รับผิดชอบ.
// A name that matches an account's full name keeps that account's id, so the loan shows up as theirs.
async function listPeople() {
  const departments = new Map(systemOptions.filter(o => o.option_type === 'departments' && o.is_active !== false).map(o => [String(o.id), o.value]));
  const tidy = name => String(name || '').trim().replace(/\s+/g, ' ');
  const people = new Map();
  for (const option of systemOptions.filter(o => o.option_type === 'assignees' && o.is_active !== false).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))) {
    const name = tidy(option.value); if (!name) continue;
    const person = people.get(name) || people.set(name, { id: '', name, depts: [] }).get(name);
    const dept = departments.get(String(option.department_id || ''));
    if (dept && !person.depts.includes(dept)) person.depts.push(dept);
  }
  if (supabase) {
    const { data } = await supabase.rpc('list_app_users');
    for (const user of data || []) { const person = people.get(tidy(user.full_name)); if (person && user.user_id) person.id = user.user_id; }
  }
  return [...people.values()];
}
function canEditAsset(asset) { return canManageAssets() && canEditDepartment(asset?.department); }
const DEPARTMENT_DENIED = 'เลือกได้เฉพาะหน่วยงานที่บัญชีนี้รับผิดชอบ';
function canManageMenus() { return can('manageMenus', userRole, Boolean(supabase)); }
// รายงานย่อยเปิดปิดพร้อมเมนูรายงานและเอกสาร ยกเว้นตรวจนับประจำปีที่มีสวิตช์ของตัวเอง
function menuVisible(key) { return isMenuVisible(key.startsWith('report-') ? 'reports' : key, supabase ? userRole : 'super_admin'); }
function canManageUsers() { return can('manageUsers', userRole, Boolean(supabase)); }
function canDeleteAssets() { return can('deleteAssets', userRole, Boolean(supabase)); }
function canImportAssignees() { return can('importAssignees', userRole, Boolean(supabase)); }
function canImportCatalog(type) { return type === 'assignees' ? canImportAssignees() : canManageSettings(); }
async function addSystemOption(type, rawValue, departmentId = null, assigneeType = '', { keepCurrentView = false } = {}) {
  const value = String(rawValue || '').trim().replace(/\s+/g, ' ');
  if (!canManageSettings()) return toast('บัญชีนี้ไม่มีสิทธิ์แก้ไขรายการตั้งค่า', true);
  if (!value || value.length > 100) return toast('กรอกชื่อรายการไม่เกิน 100 ตัวอักษร', true);
  if (!await refreshSystemOptionType(type)) return;
  const existing = systemOptions.find(option => option.option_type === type && option.value.toLocaleLowerCase() === value.toLocaleLowerCase());
  if (existing && existing.is_active !== false) {
    if (!keepCurrentView) { renderApp(); toast('มีรายการนี้อยู่แล้ว · รายการปัจจุบันแสดงอยู่ในหน้านี้', true); }
    return existing;
  }
  if (existing) {
    const nested = ['asset_types', 'material_types'].includes(type);
    const moveParent = nested && departmentId ? { department_id: departmentId } : {};
    if (savesToDb(type)) { const { error } = await supabase.from('system_options').update({ is_active: true, ...moveParent }).eq('id', existing.id); if (error) return toast(`เปิดใช้รายการไม่ได้: ${error.message}`, true); }
    existing.is_active = true; Object.assign(existing, moveParent);
  } else {
    const record = { option_type: type, value, is_active: true, sort_order: Math.max(-1, ...systemOptions.filter(option => option.option_type === type).map(option => Number(option.sort_order) || 0)) + 1, ...(type === 'assignees' ? { ...(departmentId ? { department_id: departmentId } : {}), ...(assigneeType ? { assignee_type: assigneeType } : {}) } : {}), ...(['asset_types', 'material_types'].includes(type) && departmentId ? { department_id: departmentId } : {}) };
    if (savesToDb(type)) {
      const { data, error } = await supabase.from('system_options').upsert({ ...record, created_by: session.user.id }, { onConflict: 'option_type,value' }).select().single();
      if (error) {
        if (error.code === '23505') { await loadSystemOptions(); if (!keepCurrentView) renderApp(); toast('มีรายการนี้อยู่แล้ว · อัปเดตรายการจากฐานข้อมูลแล้ว', true); return systemOptions.find(option => option.option_type === type && option.value.toLocaleLowerCase() === value.toLocaleLowerCase()); }
        return toast(`เพิ่มรายการไม่ได้: ${error.message}`, true);
      }
      systemOptions.push(data);
    }
    else systemOptions.push({ ...record, id: `local-${type}-${Date.now()}` });
  }
  saveDemoSystemOptions(); applySystemOptions(); if (!keepCurrentView) renderApp(); toast('เพิ่มรายการตั้งค่าแล้ว');
  return systemOptions.find(option => option.option_type === type && option.value.toLocaleLowerCase() === value.toLocaleLowerCase());
}
const catalogCsvTypes = new Set(['locations', 'departments', 'buildings', 'floors', 'assignees', 'asset_types']);
const serviceHealth = { cloudflare: null, github: null, supabase: null, checkedAt: null };
let serviceHealthTimer = null;
async function checkServiceHealth() {
  const checks = [
    ['cloudflare', 'https://www.cloudflarestatus.com/api/v2/status.json'],
    ['github', 'https://www.githubstatus.com/api/v2/status.json']
  ];
  await Promise.all(checks.map(async ([name, url]) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      serviceHealth[name] = { ok: data.status?.indicator === 'none', label: data.status?.description || 'ไม่ทราบสถานะ' };
    } catch (error) { serviceHealth[name] = { ok: false, label: error.name === 'TimeoutError' ? 'หมดเวลาตรวจสอบ' : 'เชื่อมต่อไม่ได้' }; }
  }));
  if (!supabase || !session?.user) serviceHealth.supabase = { ok: false, label: isConfigured ? 'ยังไม่ได้เข้าสู่ระบบ' : 'ยังไม่ได้ตั้งค่า' };
  else {
    try {
      const { error } = await supabase.from('system_options').select('id').limit(1);
      serviceHealth.supabase = error ? { ok: false, label: error.message } : { ok: true, label: 'เชื่อมต่อฐานข้อมูลได้' };
    } catch { serviceHealth.supabase = { ok: false, label: 'เชื่อมต่อไม่ได้' }; }
  }
  serviceHealth.checkedAt = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}
function startBackgroundServiceHealthChecks() {
  if (serviceHealthTimer) return;
  void checkServiceHealth();
  serviceHealthTimer = window.setInterval(() => { void checkServiceHealth(); }, 5 * 60 * 1000);
}
function parseCatalogCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  const source = String(text || '').replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell); if (row.some(value => value.trim())) rows.push(row);
      row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); if (row.some(value => value.trim())) rows.push(row);
  return rows;
}
function catalogCsvRows(text, type) {
  const rows = parseCatalogCsv(text);
  if (!rows.length) return { entries: [], invalidCount: 0, duplicateCount: 0, missingColumns: false };
  const normalizeHeader = value => value.trim().toLocaleLowerCase().replace(/[\s_-]/g, '');
  const headers = rows[0].map(normalizeHeader);
  const findColumn = aliases => headers.findIndex(value => aliases.includes(value));
  const seen = new Set(), entries = [];
  let invalidCount = 0, duplicateCount = 0;
  let dataRows, valueColumn = 0, departmentColumn = -1, typeColumn = -1;
  if (type === 'assignees') {
    valueColumn = findColumn(['ชื่อผู้รับผิดชอบ', 'ผู้รับผิดชอบ', 'assignee', 'name', 'value']);
    departmentColumn = findColumn(['หน่วยงาน', 'department', 'unit']);
    typeColumn = findColumn(['ประเภท', 'ตำแหน่ง', 'ประเภทผู้รับผิดชอบ', 'assigneetype', 'position', 'title']);
    if (valueColumn < 0 || departmentColumn < 0) return { entries, invalidCount, duplicateCount, missingColumns: true };
    dataRows = rows.slice(1);
  } else if (type === 'asset_types') {
    valueColumn = findColumn(['ประเภทอุปกรณ์', 'ประเภท', 'assettype', 'type', 'name', 'value']);
    departmentColumn = findColumn(['หมวดหมู่ครุภัณฑ์', 'หมวดหมู่', 'หมวด', 'category']);
    if (valueColumn < 0 || departmentColumn < 0) return { entries, invalidCount, duplicateCount, missingColumns: true };
    dataRows = rows.slice(1);
  } else {
    const recognized = new Set(['value', 'name', 'รายการ', 'ชื่อ', 'ชื่อรายการ', 'สถานที่', 'สถานที่ใช้งาน/จัดเก็บ', 'หน่วยงาน', 'อาคาร', 'ชั้น', 'floor']);
    const column = headers.findIndex(value => recognized.has(value));
    dataRows = column >= 0 ? rows.slice(1) : rows;
    valueColumn = column >= 0 ? column : 0;
  }
  const previewRows = [];
  const previewHeaders = dataRows === rows ? ['รายการ'] : rows[0];
  const usedColumns = new Set([valueColumn, departmentColumn, typeColumn].filter(index => index >= 0));
  for (const item of dataRows) {
    const value = String(item[valueColumn] || '').trim().replace(/\s+/g, ' ');
    const preview = { cells: item, status: 'new' }; previewRows.push(preview);
    const skip = reason => { preview.status = 'skip'; preview.reason = reason; };
    if (!value || value.length > 100) { if (value) invalidCount += 1; skip(value ? 'ชื่อยาวเกิน 100 ตัวอักษร' : 'ไม่มีชื่อรายการ'); continue; }
    const normalized = value.toLocaleLowerCase();
    if (seen.has(normalized)) { duplicateCount += 1; skip('ซ้ำกับแถวก่อนหน้าในไฟล์'); continue; }
    let departmentId = null, assigneeType = '';
    if (type === 'assignees') {
      const departmentName = String(item[departmentColumn] || '').trim();
      const department = systemOptions.find(option => option.option_type === 'departments' && option.is_active !== false && option.value.toLocaleLowerCase() === departmentName.toLocaleLowerCase());
      if (!department) { invalidCount += 1; skip(departmentName ? `ไม่พบหน่วยงาน “${departmentName}” ในตั้งค่าระบบ` : 'ไม่ระบุหน่วยงาน'); continue; }
      departmentId = department.id;
      assigneeType = typeColumn >= 0 ? String(item[typeColumn] || '').trim().replace(/\s+/g, ' ').slice(0, 100) : '';
    } else if (type === 'asset_types') {
      const category = categoryOption(item[departmentColumn]);
      if (!category || category.is_active === false) { invalidCount += 1; const categoryName = String(item[departmentColumn] || '').trim(); skip(categoryName ? `ไม่พบหมวดหมู่ “${categoryName}” ในตั้งค่าระบบ` : 'ไม่ระบุหมวดหมู่'); continue; }
      departmentId = category.id;
    }
    seen.add(normalized); entries.push({ value, departmentId, assigneeType, preview });
  }
  return { entries, invalidCount, duplicateCount, missingColumns: false, previewRows, previewHeaders, usedColumns };
}
function downloadCatalogCsvTemplate(type) {
  if (!catalogCsvTypes.has(type)) return;
  const csv = type === 'assignees' ? '\ufeffหน่วยงาน,ชื่อผู้รับผิดชอบ,ประเภท\r\n' : type === 'asset_types' ? '\ufeffหมวดหมู่ครุภัณฑ์,ประเภทอุปกรณ์\r\nคอมพิวเตอร์,เครื่องพิมพ์เลเซอร์\r\nคอมพิวเตอร์,iPad\r\nไฟฟ้าและวิทยุ,เครื่องขยายเสียง\r\n' : `\ufeff${type === 'departments' ? 'หน่วยงาน' : type === 'floors' ? 'ชั้น' : 'value'}\r\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `CKR-${type}-template.csv` });
  link.click(); URL.revokeObjectURL(url); toast('ดาวน์โหลดแบบฟอร์ม CSV แล้ว');
}
async function importCatalogCsv(type, file) {
  if (!catalogCsvTypes.has(type) || !file || !canImportCatalog(type)) return;
  if (file.size > 2 * 1024 * 1024) return toast('ไฟล์ CSV ต้องมีขนาดไม่เกิน 2 MB', true);
  if (!await refreshSystemOptionType(type)) return;
  const { entries, invalidCount, duplicateCount, missingColumns, previewRows, previewHeaders, usedColumns } = catalogCsvRows(await file.text(), type);
  if (missingColumns) return toast(type === 'asset_types' ? 'ใช้แบบฟอร์มประเภทอุปกรณ์ CSV ซึ่งมีคอลัมน์ หมวดหมู่ครุภัณฑ์ และประเภทอุปกรณ์' : 'ใช้แบบฟอร์มผู้รับผิดชอบ CSV ซึ่งมีคอลัมน์ หน่วยงาน, ชื่อผู้รับผิดชอบ และประเภท', true);
  if (!entries.length && !previewRows.length) return toast(type === 'asset_types' ? 'ไม่พบประเภทอุปกรณ์ที่นำเข้าได้ · ตรวจสอบชื่อหมวดหมู่ในไฟล์ให้ตรงกับตั้งค่าระบบ' : type === 'assignees' ? 'ไม่พบผู้รับผิดชอบที่นำเข้าได้ · ตรวจสอบชื่อหน่วยงานในไฟล์ให้ตรงกับตั้งค่าระบบ' : 'ไม่พบรายการที่นำเข้าได้ · ใช้คอลัมน์ value หรือชื่อรายการ', true);
  const existingByValue = new Map(systemOptions.filter(option => option.option_type === type).map(option => [option.value.toLocaleLowerCase(), option]));
  let alreadyActiveCount = 0;
  const pending = [], toReactivate = [];
  for (const entry of entries) {
    const { value } = entry;
    const existing = existingByValue.get(value.toLocaleLowerCase());
    if (existing?.is_active !== false && existing) {
      if (type === 'assignees' && (String(existing.department_id || '') !== String(entry.departmentId || '') || (existing.assignee_type || '') !== entry.assigneeType)) { pending.push({ ...entry, existing }); Object.assign(entry.preview, { status: 'update', note: 'มีชื่อนี้แล้ว · จะปรับหน่วยงาน/ประเภทตามไฟล์' }); }
      else if (type === 'asset_types' && String(existing.department_id || '') !== String(entry.departmentId || '')) { pending.push({ ...entry, existing }); Object.assign(entry.preview, { status: 'update', note: 'มีประเภทนี้แล้ว · จะย้ายไปหมวดตามไฟล์' }); }
      else { alreadyActiveCount += 1; Object.assign(entry.preview, { status: 'skip', reason: 'มีรายการนี้ในระบบแล้ว' }); }
    } else if (existing) { toReactivate.push({ ...entry, existing }); Object.assign(entry.preview, { status: 'update', note: 'เคยลบ/ปิดไว้ · จะเปิดใช้อีกครั้ง' }); }
    else pending.push(entry);
  }
  const catalogTitles = { assignees: 'ผู้รับผิดชอบ', asset_types: 'ประเภทอุปกรณ์', departments: 'หน่วยงาน', locations: 'สถานที่', buildings: 'อาคาร', floors: 'ชั้น' };
  if (!await csvPreview({ title: `นำเข้า${catalogTitles[type] || 'รายการ'}จากไฟล์ CSV`, fileName: file.name, headers: previewHeaders, rows: previewRows, usedColumns })) return;
  if (!pending.length && !toReactivate.length) {
    renderApp(); return toast(`รายการในไฟล์มีอยู่แล้ว ${alreadyActiveCount} รายการ · อัปเดตหน้าจอแล้ว`, true);
  }
  const nextOrder = Math.max(-1, ...systemOptions.filter(option => option.option_type === type).map(option => Number(option.sort_order) || 0)) + 1;
  const records = [...toReactivate.map(entry => ({ option_type: type, value: entry.value, is_active: true, sort_order: entry.existing.sort_order, ...(type === 'assignees' ? { department_id: entry.departmentId, assignee_type: entry.assigneeType || null } : type === 'asset_types' ? { department_id: entry.departmentId } : {}) })), ...pending.map((entry, index) => ({ option_type: type, value: entry.value, is_active: true, sort_order: entry.existing?.sort_order ?? nextOrder + index, ...(type === 'assignees' ? { department_id: entry.departmentId, assignee_type: entry.assigneeType || null } : type === 'asset_types' ? { department_id: entry.departmentId } : {}), ...(session?.user?.id ? { created_by: session.user.id } : {}) }))];
  let imported = 0, reactivated = 0;
  if (supabase && session?.user) {
    const inactiveValues = new Set(systemOptions.filter(option => option.option_type === type && option.is_active === false).map(option => option.value.toLocaleLowerCase()));
    for (let offset = 0; offset < records.length; offset += 500) {
      const { data, error } = await supabase.from('system_options').upsert(records.slice(offset, offset + 500), { onConflict: 'option_type,value' }).select();
      if (error) return toast(`นำเข้า CSV ไม่สำเร็จ: ${error.message}`, true);
      for (const item of data || []) {
        const index = systemOptions.findIndex(existing => existing.option_type === item.option_type && existing.value === item.value);
        if (index >= 0) { const wasInactive = systemOptions[index].is_active === false; systemOptions[index] = item; if (wasInactive) reactivated += 1; }
        else { systemOptions.push(item); imported += 1; }
      }
    }
  } else {
    for (const record of records) {
      const existingIndex = systemOptions.findIndex(option => option.option_type === type && option.value.toLocaleLowerCase() === record.value.toLocaleLowerCase());
      if (existingIndex >= 0) {
        const wasInactive = systemOptions[existingIndex].is_active === false;
        Object.assign(systemOptions[existingIndex], record);
        if (wasInactive) reactivated += 1;
      } else { systemOptions.push({ ...record, id: `local-${type}-${Date.now()}-${imported}` }); imported += 1; }
    }
  }
  saveDemoSystemOptions(); applySystemOptions(); renderApp();
  const skipped = alreadyActiveCount + invalidCount + duplicateCount;
  toast(`นำเข้าแล้ว ${imported} รายการ${reactivated ? ` · เปิดใช้อีกครั้ง ${reactivated}` : ''}${skipped ? ` · ข้าม ${skipped}` : ''}`);
}
async function deleteSystemOption(id) {

  const option = systemOptions.find(item => String(item.id) === String(id));
  if (!option || !canManageSettings()) return;
  const materialUse = MATERIAL_OPTION_TYPES.includes(option.option_type) ? materialUseCount(option.option_type, option.value) : 0;
  const children = option.option_type === 'material_categories' ? materialTypesOf(option.value).length : 0;
  if (!confirm(`ยืนยันลบรายการ “${option.value}” หรือไม่?${materialUse ? `\nมีวัสดุใช้อยู่ ${materialUse} รายการ วัสดุเหล่านั้นจะยังคงใช้ชื่อเดิม` : ''}${children ? `\nประเภท ${children} รายการในหมวดนี้จะต้องย้ายไปหมวดอื่น` : ''}`)) return;
  if (savesToDb(option.option_type)) {
    const { error } = await supabase.from('system_options').delete().eq('id', id);
    if (error) {
      if (error.code === '23503') return toast('ลบไม่ได้ เนื่องจากมีข้อมูลครุภัณฑ์อ้างอิงสถานะนี้อยู่', true);
      return toast(`ลบรายการไม่ได้: ${error.message}`, true);
    }
  }
  systemOptions = systemOptions.filter(item => String(item.id) !== String(id));
  saveDemoSystemOptions(); applySystemOptions(); renderApp(); toast('ลบรายการตั้งค่าแล้ว');
}
// Renaming a settings value also renames it on every asset that uses it, so old records stay in sync.
const assetColumnByOptionType = { assignees: 'assignee', departments: 'department', locations: 'location', buildings: 'building', floors: 'floor', asset_types: 'asset_type', asset_categories: 'category' };
async function renameOnAssets(type, previousValue, value) {
  if (MATERIAL_OPTION_TYPES.includes(type) && previousValue !== value) {
    const message = await renameInMaterials({ supabase, session }, type, previousValue, value);
    if (message) toast(`เปลี่ยนชื่อในคลังวัสดุไม่ครบ: ${message}`, true);
    return;
  }
  const column = assetColumnByOptionType[type];
  if (!column || previousValue === value) return;
  const matches = type === 'asset_categories' ? [...new Set([previousValue, normalizeAssetCategory(previousValue), `ครุภัณฑ์${normalizeAssetCategory(previousValue)}`])] : [previousValue];
  const next = type === 'asset_categories' ? normalizeAssetCategory(value) : value;
  if (supabase && session?.user) {
    const { error } = await supabase.from('it_assets').update({ [column]: next }).in(column, matches);
    if (error) toast(`เปลี่ยนชื่อในรายการครุภัณฑ์ไม่ครบ: ${error.message}`, true);
  }
  assets = assets.map(asset => matches.includes(asset[column]) ? { ...asset, [column]: next } : asset);
  saveDemoAssets();
}
async function editSystemOption(id, rawValue, rawAssigneeType, { keepCurrentView = false } = {}) {
  const option = systemOptions.find(item => String(item.id) === String(id));
  const value = String(rawValue || '').trim().replace(/\s+/g, ' ');
  const assigneeType = option?.option_type === 'assignees' ? String(rawAssigneeType || '').trim().replace(/\s+/g, ' ').slice(0, 100) : option?.assignee_type;
  if (!option || !canManageSettings()) return;
  if (!value || value.length > 100) return toast('กรอกชื่อรายการไม่เกิน 100 ตัวอักษร', true);
  if (systemOptions.some(item => item.id !== option.id && item.option_type === option.option_type && item.value.toLocaleLowerCase() === value.toLocaleLowerCase())) { toast('มีรายการชื่อนี้อยู่แล้ว', true); return false; }
  if (savesToDb(option.option_type)) {
    const { error } = await supabase.from('system_options').update({ value, ...(option.option_type === 'assignees' ? { assignee_type: assigneeType || null } : {}) }).eq('id', id);
    if (error) { toast(`แก้ไขรายการไม่ได้: ${error.message}`, true); return false; }
  }
  const previousValue = option.value;
  await renameOnAssets(option.option_type, previousValue, value);
  if (option.option_type === 'asset_statuses') {
    assets = assets.map(asset => asset.status === previousValue ? { ...asset, status: value } : asset);
    saveDemoAssets();
  }
  option.value = value; if (option.option_type === 'assignees') option.assignee_type = assigneeType || null; saveDemoSystemOptions(); applySystemOptions(); if (!keepCurrentView) renderApp(); toast(`แก้ไขชื่อแล้ว · ${MATERIAL_OPTION_TYPES.includes(option.option_type) ? 'วัสดุ' : 'ครุภัณฑ์'}ที่ใช้ชื่อเดิมถูกเปลี่ยนตามด้วย`);
  return true;
}
// Drag to reorder: grab the grip, or press and hold a row (~0.35 s), then drag up/down. Order is saved to system_options.sort_order.
function enableReorder(list) {
  let drag = null, timer = null, suppressClick = false;
  const rows = () => [...list.querySelectorAll(':scope > [data-order-id]')];
  const start = (row, event) => {
    drag = { row, pointerId: event.pointerId, before: rows().map(item => item.dataset.orderId) };
    row.classList.add('ck-dragging'); list.classList.add('ck-reordering');
    try { row.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    navigator.vibrate?.(15);
  };
  list.addEventListener('pointerdown', event => {
    const row = event.target.closest('[data-order-id]');
    if (!row || row.parentElement !== list || event.button > 0) return;
    if (event.target.closest('[data-drag-handle]')) { event.preventDefault(); start(row, event); return; }
    if (event.target.closest('button, input, select, form, a') && !event.target.closest('[data-ck-pick]')) return;
    const x = event.clientX, y = event.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => start(row, event), 350);
    const cancel = moveEvent => { if (Math.hypot(moveEvent.clientX - x, moveEvent.clientY - y) > 6) { clearTimeout(timer); list.removeEventListener('pointermove', cancel); } };
    list.addEventListener('pointermove', cancel);
    list.addEventListener('pointerup', () => { clearTimeout(timer); list.removeEventListener('pointermove', cancel); }, { once: true });
  });
  window.addEventListener('pointermove', event => {
    if (!list.isConnected || !drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const target = rows().find(item => { if (item === drag.row) return false; const box = item.getBoundingClientRect(); return event.clientY > box.top && event.clientY < box.bottom; });
    if (!target) return;
    const box = target.getBoundingClientRect();
    list.insertBefore(drag.row, event.clientY < box.top + box.height / 2 ? target : target.nextSibling);
  });
  const finish = () => {
    if (!drag) return;
    const { row, before } = drag; drag = null;
    row.classList.remove('ck-dragging'); list.classList.remove('ck-reordering');
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
    const after = rows().map(item => item.dataset.orderId);
    if (after.join() !== before.join()) saveOptionOrder(after);
  };
  // Listen on window: the pointer can be released outside the list once the row moves.
  window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish);
  // A long-press drag must not also count as a click on the row.
  list.addEventListener('click', event => { if (suppressClick) { event.stopPropagation(); event.preventDefault(); } }, true);
}
async function saveOptionOrder(ids) {
  if (!canManageSettings()) return;
  const changed = ids.map((id, index) => ({ option: systemOptions.find(item => String(item.id) === String(id)), index })).filter(({ option, index }) => option && Number(option.sort_order) !== index);
  if (!changed.length) return;
  if (savesToDb(changed[0].option.option_type)) {
    const results = await Promise.all(changed.map(({ option, index }) => supabase.from('system_options').update({ sort_order: index }).eq('id', option.id)));
    const failed = results.find(result => result.error);
    if (failed) { toast(`บันทึกลำดับไม่ได้: ${failed.error.message}`, true); await loadSystemOptions(); renderApp(); return; }
  }
  changed.forEach(({ option, index }) => { option.sort_order = index; });
  systemOptions.sort((a, b) => String(a.option_type).localeCompare(String(b.option_type)) || (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
  saveDemoSystemOptions(); applySystemOptions(); toast('บันทึกลำดับแล้ว');
}
async function moveAssetType(id, categoryId) {
  const option = systemOptions.find(item => String(item.id) === String(id));
  if (!option || !canManageSettings()) return;
  if (savesToDb(option.option_type)) {
    const { error } = await supabase.from('system_options').update({ department_id: categoryId }).eq('id', id);
    if (error) return toast(`ย้ายประเภทอุปกรณ์ไม่ได้: ${error.message}`, true);
  }
  option.department_id = categoryId; saveDemoSystemOptions(); applySystemOptions(); renderApp(); toast('ย้ายประเภทอุปกรณ์เข้าหมวดแล้ว');
}
async function renderSettings(content) {
  const canEdit = canManageSettings();

  const tabGroups = {
    assets: { label: 'ครุภัณฑ์', icon: 'boxes', description: 'หมวดหมู่ (พร้อมประเภทอุปกรณ์ในแต่ละหมวด) และสถานะที่ใช้ในทะเบียนครุภัณฑ์', types: ['asset_categories', 'asset_statuses'] },
    places: { label: 'สถานที่และหน่วยงาน', icon: 'map-pin', description: 'กำหนดผู้รับผิดชอบภายในหน่วยงาน พร้อมสถานที่ อาคาร และชั้น', types: ['departments', 'locations', 'buildings', 'floors'] },
    materials: { label: 'คลังวัสดุ', icon: 'warehouse', description: 'หมวดหมู่ ประเภทในแต่ละหมวด สถานที่จัดเก็บ และหน่วยนับที่ใช้ในคลังวัสดุ', types: ['material_categories', 'material_locations', 'material_units'] },
    ...(canManageMenus() ? { menus: { label: 'เมนูของผู้ใช้งาน', icon: 'eye', description: 'เลือกว่าผู้ลงข้อมูลหน่วยงานและผู้ใช้งานทั่วไปเห็นเมนูใดได้บ้าง', types: [] } } : {})
  };
  if (!tabGroups[settingsTab]) settingsTab = 'assets';
  const cardHtml = type => {
    const shared = { options: systemOptions, canEdit, icon, h: escapeHtml };
    if (type === 'material_categories') return materialCategoriesCard({ ...shared, picked: pickedMaterialCategory });
    if (type === 'material_units' || type === 'material_locations') return materialListCard({ ...shared, type });
    const [, title, description] = catalogGroups.find(group => group[0] === type);
    const options = systemOptions.filter(option => option.option_type === type);
    const optionRow = option => `<div class="catalog-option ${option.is_active === false ? 'inactive' : ''}" data-catalog-row="${escapeHtml(option.id)}"><span class="catalog-option-value">${escapeHtml(option.value)}${type === 'assignees' && option.assignee_type ? `<small class="assignee-type-tag">${escapeHtml(option.assignee_type)}</small>` : ''}</span>${canEdit ? `<div class="catalog-option-actions"><button type="button" class="catalog-edit" data-option-id="${escapeHtml(option.id)}">แก้ไข</button><button type="button" class="catalog-delete" data-option-id="${escapeHtml(option.id)}" aria-label="ลบ ${escapeHtml(option.value)}">ลบ</button></div>` : ''}</div>`;
    if (type === 'asset_categories') {
      const typeOptions = systemOptions.filter(option => option.option_type === 'asset_types');
      const typeRow = item => `<div class="catalog-option ${item.is_active === false ? 'inactive' : ''}" data-catalog-row="${escapeHtml(item.id)}"><span class="catalog-option-value">${escapeHtml(item.value)}${isPrinterType(item.value) ? '<small class="assignee-type-tag">กรอกหมึก/ดรัม</small>' : ''}</span>${canEdit ? `<div class="catalog-option-actions"><button type="button" class="catalog-edit" data-option-id="${escapeHtml(item.id)}">แก้ไข</button><button type="button" class="catalog-delete" data-option-id="${escapeHtml(item.id)}" aria-label="ลบ ${escapeHtml(item.value)}">ลบ</button></div>` : ''}</div>`;
      const orphans = typeOptions.filter(option => !options.some(category => String(category.id) === String(option.department_id || '')));
      const moveSelect = item => canEdit ? `<select class="type-move" data-option-id="${escapeHtml(item.id)}" aria-label="ย้าย ${escapeHtml(item.value)} ไปหมวดหมู่"><option value="">ย้ายไปหมวด…</option>${options.filter(category => category.is_active !== false).sort((a, b) => Number(isOtherOption(a.value)) - Number(isOtherOption(b.value))).map(category => `<option value="${escapeHtml(category.id)}">${escapeHtml(normalizeAssetCategory(category.value))}</option>`).join('')}</select>` : '';
      const orphanHtml = orphans.length ? `<details class="department-assignee-group type-orphans" open><summary><span>ประเภทอุปกรณ์ที่ยังไม่อยู่ในหมวดใด</span><small>${orphans.length} ประเภท</small></summary><p class="type-orphans-hint">เลือกหมวดเพื่อย้ายเข้าไป หรือกดลบถ้าไม่ใช้แล้ว</p><div class="catalog-option-list">${orphans.map(item => typeRow(item).replace('<div class="catalog-option-actions">', `<div class="catalog-option-actions">${moveSelect(item)}`)).join('')}</div></details>` : '';
      const meta = category => { const key = normalizeAssetCategory(category.value); const hit = CATEGORY_CARDS.find(([name]) => name === key); return { name: key, ic: hit ? hit[1] : 'package', color: hit ? hit[2] : '#94a7ad' }; };
      const typesOf = category => typeOptions.filter(option => String(option.department_id || '') === String(category.id)).sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
      const grip = canEdit ? `<span class="ck-grip" data-drag-handle title="ลากเพื่อสลับตำแหน่ง" aria-hidden="true">${icon('grip-vertical', 15)}</span>` : '';
      const activeCount = list => list.filter(item => item.is_active !== false).length;
      const actions = item => canEdit ? `<div class="catalog-option-actions"><button type="button" class="catalog-edit" data-option-id="${escapeHtml(item.id)}">แก้ไข</button><button type="button" class="catalog-delete" data-option-id="${escapeHtml(item.id)}" aria-label="ลบ ${escapeHtml(item.value)}">ลบ</button></div>` : '';
      const addTypeForm = category => canEdit ? `<form class="category-type-form ck-add" data-category-id="${escapeHtml(category.id)}"><input name="value" maxlength="100" placeholder="เพิ่มประเภทอุปกรณ์ใน${escapeHtml(meta(category).name)}" aria-label="ประเภทอุปกรณ์ใน ${escapeHtml(category.value)}" required/><button type="submit" class="button primary">${icon('plus', 15)} เพิ่ม</button></form>` : '';
      const catIcon = (category, size = 18) => `<span class="ck-ic" style="--c:${meta(category).color}">${icon(meta(category).ic, size)}</span>`;
      const emptyTypes = '<span class="catalog-empty">ยังไม่มีประเภทอุปกรณ์ในหมวดนี้</span>';
      const live = options.filter(category => category.is_active !== false);
        if (!live.some(category => String(category.id) === pickedTypeCategory)) pickedTypeCategory = String(live[0]?.id || '');
      const catActions = category => canEdit ? `<span class="ck-row-actions"><button type="button" class="ck-cat-edit" data-option-id="${escapeHtml(category.id)}" title="แก้ไขชื่อหมวด" aria-label="แก้ไข ${escapeHtml(category.value)}">${icon('pencil', 13)}</button><button type="button" class="catalog-delete ck-cat-del" data-option-id="${escapeHtml(category.id)}" title="ลบหมวด" aria-label="ลบ ${escapeHtml(category.value)}">${icon('trash-2', 13)}</button></span>` : '';
      const body = `<div class="ck-split"><aside class="ck-split-side">${canEdit ? `<form class="ck-cat-add"><input name="value" maxlength="100" placeholder="เพิ่มหมวดหมู่ใหม่" aria-label="เพิ่มหมวดหมู่ครุภัณฑ์" required /><button type="submit" class="button primary" title="เพิ่มหมวดหมู่" aria-label="เพิ่มหมวดหมู่">${icon('plus', 16)}</button></form>` : ''}<nav class="ck-split-list" aria-label="หมวดหมู่ครุภัณฑ์" data-reorder>${options.map(category => `<div class="ck-split-row ${String(category.id) === pickedTypeCategory ? 'active' : ''}" data-ck-row="${escapeHtml(category.id)}" data-order-id="${escapeHtml(category.id)}" style="--c:${meta(category).color}">${grip}<button type="button" class="ck-split-item" data-ck-pick="${escapeHtml(category.id)}">${catIcon(category, 16)}<span>${escapeHtml(meta(category).name)}</span><small>${activeCount(typesOf(category))}</small></button>${catActions(category)}</div>`).join('')}</nav></aside>${options.map(category => `<section class="ck-split-panel" data-ck-panel="${escapeHtml(category.id)}" ${String(category.id) === pickedTypeCategory ? '' : 'hidden'} style="--c:${meta(category).color}"><header class="ck-split-head">${catIcon(category, 22)}<div class="catalog-option" data-catalog-row="${escapeHtml(category.id)}"><span class="catalog-option-value"><strong>ครุภัณฑ์${escapeHtml(meta(category).name)}</strong><small>${activeCount(typesOf(category))} ประเภทอุปกรณ์</small></span>${actions(category)}</div></header>${addTypeForm(category)}<div class="catalog-option-list ck-type-rows" data-reorder>${typesOf(category).map(item => `<div class="catalog-option ${item.is_active === false ? 'inactive' : ''}" data-catalog-row="${escapeHtml(item.id)}" data-order-id="${escapeHtml(item.id)}">${grip}<span class="catalog-option-value">${icon(isPrinterType(item.value) ? 'printer' : 'tag', 15)} ${escapeHtml(item.value)}${isPrinterType(item.value) ? '<small class="assignee-type-tag">กรอกหมึก/ดรัม</small>' : ''}</span>${actions(item)}</div>`).join('') || emptyTypes}</div></section>`).join('')}</div>`;

      return `<article class="panel catalog-card ck-card ck-b"><div class="catalog-card-heading"><div><h3>${title}</h3><p>เพิ่มประเภทอุปกรณ์ได้ใต้แต่ละหมวดหมู่ · ประเภทที่มีคำว่า “เครื่องพิมพ์” จะให้กรอกหมึกและดรัม</p></div><span class="catalog-count">${options.filter(option => option.is_active !== false).length} หมวด</span></div>${canImportCatalog('asset_types') ? `<div class="catalog-import-tools department-assignee-import"><span>นำเข้าประเภทอุปกรณ์ตามหมวดหมู่ (คอลัมน์ หมวดหมู่ครุภัณฑ์, ประเภทอุปกรณ์)</span><button type="button" class="catalog-import-button" data-import-type="asset_types">${icon('file-up', 15)} นำเข้า CSV</button><button type="button" class="catalog-template-button" data-template-type="asset_types">${icon('file-down', 15)} แบบฟอร์ม CSV</button><input type="file" accept=".csv,text/csv" data-catalog-file="asset_types" hidden /></div>` : ''}${orphanHtml}${body}</article>`;
    }
    if (type === 'departments') {
      const assigneeOptions = systemOptions.filter(option => option.option_type === 'assignees');
      const bySort = (a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
      const peopleOf = department => assigneeOptions.filter(option => String(option.department_id || '') === String(department.id)).sort(bySort);
      const live = list => list.filter(item => item.is_active !== false).length;
      const palette = ['#1595a2', '#2b8fd6', '#7c6ee6', '#e5a23a', '#d0567f', '#2fb37a', '#e8743b', '#5a62c8'];
      const tone = index => palette[index % palette.length];
      const grip = canEdit ? `<span class="ck-grip" data-drag-handle title="ลากเพื่อสลับตำแหน่ง" aria-hidden="true">${icon('grip-vertical', 15)}</span>` : '';
      const textActions = item => canEdit ? `<div class="catalog-option-actions"><button type="button" class="catalog-edit" data-option-id="${escapeHtml(item.id)}">แก้ไข</button><button type="button" class="catalog-delete" data-option-id="${escapeHtml(item.id)}" aria-label="ลบ ${escapeHtml(item.value)}">ลบ</button></div>` : '';
      const iconActions = item => canEdit ? `<span class="ck-row-actions"><button type="button" class="ck-cat-edit" data-option-id="${escapeHtml(item.id)}" title="แก้ไขชื่อ" aria-label="แก้ไข ${escapeHtml(item.value)}">${icon('pencil', 13)}</button><button type="button" class="catalog-delete ck-cat-del" data-option-id="${escapeHtml(item.id)}" title="ลบ" aria-label="ลบ ${escapeHtml(item.value)}">${icon('trash-2', 13)}</button></span>` : '';
      const avatar = (person, color) => `<span class="dp-avatar" style="--c:${color}">${escapeHtml((person.value.replace(/^(นาย|นางสาว|นาง|ผู้ช่วยศาสตราจารย์|ผศ\.|รศ\.|ดร\.|ว่าที่\s*ร\.ต\.(หญิง)?)\s*/g, '') || person.value).trim()[0] || '?')}</span>`;
      const personRow = (person, color) => `<div class="catalog-option dp-person ${person.is_active === false ? 'inactive' : ''}" data-catalog-row="${escapeHtml(person.id)}" data-order-id="${escapeHtml(person.id)}">${grip}${avatar(person, color)}<span class="catalog-option-value"><span class="dp-name">${escapeHtml(person.value)}</span>${person.assignee_type ? `<small class="assignee-type-tag">${escapeHtml(person.assignee_type)}</small>` : ''}</span>${textActions(person)}</div>`;
      const addPersonForm = department => canEdit ? `<form class="department-assignee-form dp-add-person" data-department-id="${escapeHtml(department.id)}"><input name="value" maxlength="100" placeholder="ชื่อผู้รับผิดชอบ" aria-label="ชื่อผู้รับผิดชอบใน ${escapeHtml(department.value)}" required/><input name="assigneeType" maxlength="100" placeholder="ประเภท/ตำแหน่ง (ไม่บังคับ)" aria-label="ประเภทหรือตำแหน่งผู้รับผิดชอบ"/><button type="submit" class="button primary">${icon('user-plus', 15)} เพิ่ม</button></form>` : '';
      const emptyPeople = '<span class="catalog-empty">ยังไม่มีผู้รับผิดชอบในหน่วยงานนี้</span>';
      const tools = `<div class="dp-tools">${canImportCatalog('assignees') ? `<div class="dp-tool"><span>${icon('users-round', 15)} ผู้รับผิดชอบ</span><button type="button" class="catalog-import-button" data-import-type="assignees">${icon('file-up', 14)} นำเข้า CSV</button><button type="button" class="catalog-template-button" data-template-type="assignees">${icon('file-down', 14)} แบบฟอร์ม</button><input type="file" accept=".csv,text/csv" data-catalog-file="assignees" hidden /></div>` : ''}${canEdit ? `<div class="dp-tool"><span>${icon('landmark', 15)} หน่วยงาน</span><button type="button" class="catalog-import-button" data-import-type="departments">${icon('file-up', 14)} นำเข้า CSV</button><button type="button" class="catalog-template-button" data-template-type="departments">${icon('file-down', 14)} แบบฟอร์ม</button><input type="file" accept=".csv,text/csv" data-catalog-file="departments" hidden /></div>` : ''}</div>`;
      const totalPeople = live(assigneeOptions);
      const heading = `<div class="catalog-card-heading"><div><h3>${title}และผู้รับผิดชอบ</h3><p>${live(options)} หน่วยงาน · ${totalPeople} ผู้รับผิดชอบ · เพิ่มชื่อและตำแหน่งผู้รับผิดชอบได้ใต้หน่วยงานนั้นโดยตรง</p></div></div>`;
      const addDeptForm = canEdit ? `<form class="ck-cat-add dp-add" data-option-type="departments"><input name="value" maxlength="100" placeholder="เพิ่มหน่วยงานใหม่" aria-label="เพิ่มหน่วยงาน" required /><button type="submit" class="button primary" title="เพิ่มหน่วยงาน" aria-label="เพิ่มหน่วยงาน">${icon('plus', 16)}</button></form>` : '';
      const actives = options.filter(item => item.is_active !== false);
      if (!actives.some(item => String(item.id) === pickedDepartment)) pickedDepartment = String(actives[0]?.id || '');
      const body = `<div class="ck-split dp-split"><aside class="ck-split-side">${addDeptForm}<nav class="ck-split-list" aria-label="หน่วยงาน" data-reorder>${options.map((department, index) => `<div class="ck-split-row ${String(department.id) === pickedDepartment ? 'active' : ''}" data-ck-row="${escapeHtml(department.id)}" data-order-id="${escapeHtml(department.id)}" style="--c:${tone(index)}">${grip}<button type="button" class="ck-split-item" data-ck-pick="${escapeHtml(department.id)}" title="${escapeHtml(department.value)}"><span class="ck-ic">${icon('landmark', 15)}</span><span>${escapeHtml(department.value)}</span><small>${live(peopleOf(department))}</small></button>${iconActions(department)}</div>`).join('')}</nav></aside>${options.map((department, index) => { const people = peopleOf(department); return `<section class="ck-split-panel" data-ck-panel="${escapeHtml(department.id)}" ${String(department.id) === pickedDepartment ? '' : 'hidden'} style="--c:${tone(index)}"><header class="ck-split-head"><span class="ck-ic">${icon('landmark', 22)}</span><div class="catalog-option" data-catalog-row="${escapeHtml(department.id)}"><span class="catalog-option-value"><strong>${escapeHtml(department.value)}</strong><small>${live(people)} ผู้รับผิดชอบ</small></span>${textActions(department)}</div></header>${addPersonForm(department)}<div class="catalog-option-list ck-type-rows dp-people" data-reorder>${people.map(person => personRow(person, tone(index))).join('') || emptyPeople}</div></section>`; }).join('')}</div>`;
      return `<article class="panel catalog-card dp-card dp-a">${heading}${tools}${body}</article>`;
    }
    return `<article class="panel catalog-card"><div class="catalog-card-heading"><div><h3>${title}</h3><p>${description}</p></div><span class="catalog-count">${options.filter(option => option.is_active !== false).length} รายการ</span></div>${canEdit ? `<form class="catalog-add-form" data-option-type="${type}"><input name="value" maxlength="100" placeholder="เพิ่ม${title}" aria-label="เพิ่ม${title}" /><button type="submit" class="button primary">เพิ่ม</button></form>` : ''}${catalogCsvTypes.has(type) && canImportCatalog(type) ? `<div class="catalog-import-tools"><button type="button" class="catalog-import-button" data-import-type="${type}">${icon('file-up', 15)} นำเข้า CSV</button><button type="button" class="catalog-template-button" data-template-type="${type}">${icon('file-down', 15)} แบบฟอร์ม CSV</button><input type="file" accept=".csv,text/csv" data-catalog-file="${type}" hidden /></div>` : ''}<div class="catalog-option-list">${options.map(optionRow).join('') || '<span class="catalog-empty">ยังไม่มีรายการ · เพิ่มรายการด้านบน</span>'}</div></article>`;
  };
  content.innerHTML = `<div class="page-heading"><div><span class="section-kicker">SYSTEM CONFIGURATION</span><h1>ตั้งค่าระบบ</h1><p>จัดการตัวเลือกทะเบียนครุภัณฑ์และคลังวัสดุ แยกตามหมวดเพื่อค้นหาได้ง่าย</p></div><div class="heading-actions">${canManageUsers() ? `<button class="button secondary" id="manage-users">${icon('users-round', 15)} จัดการผู้ใช้งาน</button>` : ''}<button class="button secondary" id="refresh-system-options">${icon('rotate-cw', 15)} รีเฟรช</button></div></div>${!canEdit && settingsTab !== 'menus' ? `<div class="settings-readonly">${`สิทธิ์${escapeHtml(roleLabel(userRole))} · ${canImportAssignees() ? 'นำเข้า CSV รายชื่อผู้รับผิดชอบได้' : 'ดูรายการได้อย่างเดียว ติดต่องานพัสดุหรือผู้ดูแลระบบสูงสุดหากต้องการแก้ไข'}`}</div>` : ''}<nav class="settings-tabs" role="tablist" aria-label="หมวดตั้งค่าระบบ">${Object.entries(tabGroups).map(([key, tab]) => `<button type="button" role="tab" aria-selected="${settingsTab === key}" class="settings-tab ${settingsTab === key ? 'active' : ''}" data-settings-tab="${key}">${icon(tab.icon, 17)}<span>${tab.label}</span>${!tab.types.length ? '' : `<small>${tab.types.reduce((sum, type) => sum + systemOptions.filter(option => option.option_type === type && option.is_active !== false).length, 0)}</small>`}</button>`).join('')}</nav><section class="settings-tab-intro"><div><strong>${tabGroups[settingsTab].label}</strong><span>${tabGroups[settingsTab].description}</span></div></section>${settingsTab === 'menus' ? '<div id="menu-visibility"></div>' : `<section class="settings-grid">${tabGroups[settingsTab].types.map(cardHtml).join('')}</section><p class="settings-footnote">การลบจะนำรายการออกจากตัวเลือกใหม่ ข้อมูลครุภัณฑ์และวัสดุเดิมยังคงอยู่ · รายการที่มีข้อมูลอ้างอิงจะลบไม่ได้</p>`}`;
  const activeTab = content.querySelector('.settings-tab.active'); requestAnimationFrame(() => { activeTab.parentElement.scrollLeft = activeTab.offsetLeft - 12; }); // keep it in view on phones
  if (settingsTab === 'menus') renderMenuVisibility({ root: content.querySelector('#menu-visibility'), supabase, icon, renderIcons, toast });
  content.querySelectorAll('[data-settings-tab]').forEach(button => button.addEventListener('click', () => { settingsTab = button.dataset.settingsTab; localStorage.setItem('bcn-ckr-settings-tab', settingsTab); renderApp(); }));
  content.querySelector('#refresh-system-options').addEventListener('click', async () => { await Promise.all([loadSystemOptions(), loadMenuVisibility(supabase)]); renderApp(); toast('อัปเดตรายการตั้งค่าแล้ว'); });
  content.querySelector('#manage-users')?.addEventListener('click', () => { view = 'users'; activeNav = 'จัดการผู้ใช้'; renderApp(); });
  content.querySelectorAll('.catalog-add-form').forEach(form => form.addEventListener('submit', async event => { event.preventDefault(); await addSystemOption(form.dataset.optionType, new FormData(form).get('value')); }));
  content.querySelectorAll('.department-assignee-form').forEach(form => form.addEventListener('submit', async event => { event.preventDefault(); const fields = new FormData(form); await addSystemOption('assignees', fields.get('value'), form.dataset.departmentId, fields.get('assigneeType')); }));
  content.querySelectorAll('.category-type-form').forEach(form => form.addEventListener('submit', async event => { event.preventDefault(); await addSystemOption(form.dataset.optionType || 'asset_types', new FormData(form).get('value'), form.dataset.categoryId); }));
  content.querySelectorAll('[data-ck-pick]').forEach(button => button.addEventListener('click', () => { const card = button.closest('.catalog-card'), id = button.dataset.ckPick; if (card.classList.contains('dp-card')) pickedDepartment = id; else if (card.classList.contains('mt-card')) pickedMaterialCategory = id; else pickedTypeCategory = id; card.querySelectorAll('[data-ck-row]').forEach(row => row.classList.toggle('active', row.dataset.ckRow === id)); card.querySelectorAll('[data-ck-panel]').forEach(panel => { panel.hidden = panel.dataset.ckPanel !== id; }); }));
  content.querySelectorAll('.ck-cat-add').forEach(form => form.addEventListener('submit', async event => { event.preventDefault(); const type = form.dataset.optionType || 'asset_categories'; const saved = await addSystemOption(type, new FormData(form).get('value'), null, '', { keepCurrentView: true }); if (saved?.id) { if (type === 'departments') pickedDepartment = String(saved.id); else if (type === 'material_categories') pickedMaterialCategory = String(saved.id); else pickedTypeCategory = String(saved.id); renderApp(); } }));
  content.querySelectorAll('.ck-cat-edit').forEach(button => button.addEventListener('click', () => {
    const option = systemOptions.find(item => String(item.id) === button.dataset.optionId), row = button.closest('.ck-split-row'); if (!option || !row) return;
    row.classList.add('editing');
    row.innerHTML = `<form class="ck-cat-edit-form"><input name="value" maxlength="100" value="${escapeHtml(option.value)}" aria-label="แก้ไขชื่อหมวด ${escapeHtml(option.value)}" required /><button type="submit" class="ck-save" title="บันทึก" aria-label="บันทึก">${icon('check', 15)}</button><button type="button" class="ck-cancel" title="ยกเลิก" aria-label="ยกเลิก">${icon('x', 15)}</button></form>`; renderIcons();
    const form = row.querySelector('form'); form.elements.value.focus(); form.elements.value.select();
    form.addEventListener('submit', event => { event.preventDefault(); editSystemOption(option.id, form.elements.value.value); });
    form.querySelector('.ck-cancel').addEventListener('click', () => renderApp());
    form.addEventListener('keydown', event => { if (event.key === 'Escape') renderApp(); });
  }));
  if (settingsTab === 'materials') {
    content.querySelectorAll('.mt-orphans').forEach(prettySelects);
    if (materialOptionsLocal && supabase) content.querySelector('.settings-tab-intro').insertAdjacentHTML('afterend', `<div class="ms-sample">${icon('info', 17)}<span><b>หน้าตัวอย่าง</b> เพิ่ม แก้ไข หรือลบในแท็บนี้ได้ ไม่กระทบข้อมูลจริง</span></div>`);
    loadMaterialsOnce({ supabase, session }).then(() => { if (content.isConnected) fillMaterialUse(content, materialUseCount); });
  }
  if (canEdit) content.querySelectorAll('[data-reorder]').forEach(enableReorder);
  content.querySelectorAll('.type-move').forEach(select => select.addEventListener('change', () => { if (select.value) moveAssetType(select.dataset.optionId, select.value); }));
  content.querySelectorAll('.catalog-import-button').forEach(button => button.addEventListener('click', () => content.querySelector(`[data-catalog-file="${button.dataset.importType}"]`)?.click()));
  content.querySelectorAll('.catalog-template-button').forEach(button => button.addEventListener('click', () => downloadCatalogCsvTemplate(button.dataset.templateType)));
  content.querySelectorAll('[data-catalog-file]').forEach(input => input.addEventListener('change', async () => { const file = input.files?.[0]; input.value = ''; if (file) await importCatalogCsv(input.dataset.catalogFile, file); }));
  content.querySelectorAll('.catalog-delete').forEach(button => button.addEventListener('click', () => deleteSystemOption(button.dataset.optionId)));
  content.querySelectorAll('.catalog-edit').forEach(button => button.addEventListener('click', () => {
    const option = systemOptions.find(item => String(item.id) === button.dataset.optionId), row = button.closest('.catalog-option'); if (!option || !row) return;
    row.innerHTML = `<form class="catalog-edit-form"><input name="value" maxlength="100" value="${escapeHtml(option.value)}" aria-label="แก้ไข${escapeHtml(option.value)}" />${option.option_type === 'assignees' ? `<input name="assigneeType" maxlength="100" value="${escapeHtml(option.assignee_type || '')}" aria-label="แก้ไขประเภทผู้รับผิดชอบ" placeholder="ประเภท/ตำแหน่ง" />` : ''}<button type="submit" class="catalog-save">บันทึก</button><button type="button" class="catalog-cancel">ยกเลิก</button></form>`;
    const form = row.querySelector('form'); form.elements.value.focus(); form.addEventListener('submit', event => { event.preventDefault(); editSystemOption(option.id, form.elements.value.value, form.elements.assigneeType?.value); });
    row.querySelector('.catalog-cancel').addEventListener('click', () => renderApp());
  }));
  renderIcons();
}

function loginFormMarkup() {
  return `<form id="login-form"><label for="email">อีเมล</label><div class="input-wrap">${icon('mail', 17)}<input id="email" type="email" placeholder="name@ckr.ac.th" autocomplete="username" required /></div><label for="password">รหัสผ่าน</label><div class="input-wrap">${icon('lock-keyhole', 17)}<input id="password" type="password" placeholder="กรอกรหัสผ่าน" autocomplete="current-password" required /><button class="show-password" type="button" aria-label="แสดงรหัสผ่าน">${icon('eye', 17)}</button></div><div class="form-options"><label class="check-label"><input type="checkbox"/><span>จดจำฉัน</span></label><a href="#" id="forgot-link">ลืมรหัสผ่าน?</a></div><button class="button primary login-submit" type="submit">เข้าสู่ระบบ ${icon('arrow-right', 17)}</button><div id="login-notice" class="notice hidden"></div></form>`;
}

const LOGIN_LOGO = '<img src="/ckr-logo.jpg" alt="ตราวิทยาลัยพยาบาลบรมราชชนนี จักรีรัช" />';
const LOGIN_LEGAL = '© 2026 วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช · คณะพยาบาลศาสตร์ สถาบันพระบรมราชชนก';

function renderLogin() {
  document.querySelector('#app').innerHTML = `
    <main class="lx lx-b">
      <div class="lx-b-card">
        <div class="lx-b-brand"><span class="lx-logo">${LOGIN_LOGO}</span><div><strong>คลังข้อมูลวิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</strong><small>BCN Chakriraj Data Repository (CKR DATA CENTER)</small></div></div>
        <h1>เข้าสู่ระบบ</h1><p class="lx-sub">ใช้บัญชีอีเมลของวิทยาลัยเพื่อเข้าใช้งาน</p>
        ${loginFormMarkup()}
      </div>
      <p class="lx-legal">${LOGIN_LEGAL}</p>
    </main>`;
  document.querySelector('#login-form').addEventListener('submit', handleLogin);
  document.querySelector('.show-password').addEventListener('click', () => { const input = document.querySelector('#password'); input.type = input.type === 'password' ? 'text' : 'password'; });
  document.querySelector('#forgot-link').addEventListener('click', async e => { e.preventDefault(); const email = document.querySelector('#email').value; if (!email || !supabase) return notifyLogin('กรอกอีเมลที่ลงทะเบียนไว้ และตรวจสอบการตั้งค่า Supabase', true); const { error } = await supabase.auth.resetPasswordForEmail(email); notifyLogin(error ? error.message : 'ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมลแล้ว', Boolean(error)); });
  renderIcons();
}

function notifyLogin(message, isError = false) { const box = document.querySelector('#login-notice'); if (!box) return; box.textContent = message; box.className = `notice ${isError ? 'error' : 'success'}`; }

async function handleLogin(event) {
  event.preventDefault();
  const submit = document.querySelector('.login-submit'); submit.disabled = true; submit.innerHTML = 'กำลังเข้าสู่ระบบ…';
  if (!supabase) { notifyLogin('ยังไม่ได้ตั้งค่า Supabase · กำลังเปิดหน้าตัวอย่าง', false); setTimeout(() => { session = { user: { email: document.querySelector('#email').value || 'demo@ckr.ac.th' } }; renderApp(); }, 450); return; }
  const { data, error } = await supabase.auth.signInWithPassword({ email: document.querySelector('#email').value, password: document.querySelector('#password').value });
  if (error) { notifyLogin(error.message === 'Invalid login credentials' ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' : error.message, true); submit.disabled = false; submit.innerHTML = `เข้าสู่ระบบ ${icon('arrow-right', 17)}`; renderIcons(); return; }
  await initializeSession(data.session);
}

// Registry dropdown: one row per category (duplicates like "อื่น ๆ..." merged, counted together), "อื่น ๆ" always last.
function navCategoryList() {
  const groups = new Map();
  assetCategories.forEach(category => { const key = catKey(category); if (key && !groups.has(key)) groups.set(key, category); });
  const counts = new Map();
  assets.forEach(asset => { const key = catKey(asset.category); counts.set(key, (counts.get(key) || 0) + 1); });
  const keys = [...groups.keys()].sort((a, b) => Number(isOtherOption(a)) - Number(isOtherOption(b)));
  const activeKey = view === 'assets' && categoryFilter !== 'ทั้งหมด' ? catKey(categoryFilter) : '';
  return `<div class="nav-sublist" aria-label="แยกตามหมวดหมู่">${keys.map(key => `<button data-category="${escapeHtml(groups.get(key))}" class="nav-subitem nav-dash ${activeKey === key ? 'active' : ''}"><span>${escapeHtml(isOtherOption(key) ? 'ครุภัณฑ์อื่น ๆ' : `ครุภัณฑ์${key}`)}</span><small>${counts.get(key) || 0}</small></button>`).join('')}</div>`;
}

function navDropdown(key, label, active, panelHtml) {
  const open = openDropdown === key;
  return `<div class="nav-dropdown ${open ? 'open' : ''}"><button class="nav-item nav-parent ${active ? 'active' : ''}" data-dropdown="${key}" type="button" aria-haspopup="true" aria-expanded="${open}" aria-controls="nav-panel-${key}"><span>${label}</span>${icon('chevron-down', 13)}</button><div id="nav-panel-${key}" class="nav-dropdown-panel">${panelHtml}</div></div>`;
}

// Header badge shows the user's own name (ข้อมูลของฉัน / จัดการผู้ใช้), falling back to the email prefix.
function headerDisplayName() {
  const fullName = (supabase ? userFullName : localStorage.getItem('bcn-ckr-demo-full-name') || '').trim();
  return fullName || session?.user?.email?.split('@')[0] || 'ผู้ดูแลระบบ';
}
function updateHeaderName(nextName) {
  if (supabase) userFullName = nextName || '';
  const name = headerDisplayName();
  const nameEl = document.querySelector('#header-user-name'); if (nameEl) nameEl.textContent = name;
  const avatarEl = document.querySelector('#header-user-avatar'); if (avatarEl) avatarEl.textContent = (name[0] || 'ผ').toUpperCase();
}

function renderApp() {
  if (scanTargetId() && session) { renderScan(); return; }
  const name = headerDisplayName();
  const firstChar = (name[0] || 'ผ').toUpperCase();
  // เปลี่ยนเมนูให้เริ่มที่บนสุด วาดหน้าเดิมซ้ำให้อยู่ตำแหน่งเดิม
  const scrollY = menuChanged || view !== shownView ? 0 : window.scrollY;
  const oldPage = takePage(); const oldLogo = document.querySelector('.header-logo');
  menuChanged = false; shownView = view;
  document.querySelector('#app').innerHTML = `
    <div class="app-shell topnav-shell ${mobileMenuOpen ? 'mobile-menu-open' : ''}"><header class="app-header"><div class="header-main"><div class="header-brand"><img class="header-logo" src="/ckr-logo.jpg" alt="ตราวิทยาลัยพยาบาลบรมราชชนนี จักรีรัช" /><div class="header-title"><strong>คลังข้อมูลวิทยาลัยพยาบาลบรมราชชนนี จักรีรัช</strong><small>BCN Chakriraj Data Repository (CKR DATA CENTER)</small></div></div><div class="header-actions"><div class="header-clock" aria-live="off">${icon('calendar-days', 20)}<div><strong id="header-date">${escapeHtml(thaiDateLabel())}</strong><small id="header-time">${escapeHtml(thaiTimeLabel())}</small></div></div><button class="header-icon" id="notifications" type="button" aria-label="การแจ้งเตือน" title="การแจ้งเตือน">${icon('bell', 18)}<span class="notification-dot"></span></button><button type="button" id="profile-button" class="header-user" title="ข้อมูลของฉัน · ${escapeHtml(session?.user?.email || name)}" aria-label="ข้อมูลของฉัน"><div class="avatar small" id="header-user-avatar">${escapeHtml(firstChar)}</div><span id="header-user-name">${escapeHtml(name)}</span></button><button class="header-icon" id="logout-button" type="button" title="ออกจากระบบ" aria-label="ออกจากระบบ ${escapeHtml(name)}">${icon('log-out', 17)}</button><button class="header-icon header-menu-toggle" id="mobile-menu-toggle" type="button" aria-label="${mobileMenuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}" aria-expanded="${mobileMenuOpen}" aria-controls="top-nav">${icon(mobileMenuOpen ? 'x' : 'menu', 20)}</button></div></div><nav class="top-nav" id="top-nav" aria-label="เมนูหลัก"><button data-view="dashboard" class="nav-item nav-home ${view === 'dashboard' ? 'active' : ''}" aria-label="หน้าแรกแดชบอร์ด">${icon('house', 18)}<span>หน้าแรกแดชบอร์ด</span></button>${navDropdown('registry', 'ทะเบียนครุภัณฑ์', view === 'assets' || view === 'qr-labels', `<button data-category="ทั้งหมด" class="nav-subitem nav-group-title ${view === 'assets' && categoryFilter === 'ทั้งหมด' ? 'active' : ''}"><span>ครุภัณฑ์ทั้งหมด</span><small>${assets.length}</small></button>${navCategoryList()}${menuVisible('qr-labels') ? `<button data-module="qr-labels" data-label="QR Code / พิมพ์สติ๊กเกอร์" class="nav-subitem nav-group-title ${view === 'qr-labels' ? 'active' : ''}"><span>QR Code / พิมพ์สติ๊กเกอร์</span></button>` : ''}`)}${['materials', 'allocation', 'borrow-return', 'annual-inventory'].some(menuVisible) ? navDropdown('operations', 'งานบริการและตรวจนับ', ['materials', 'allocation', 'borrow-return'].includes(view) || (view === 'annual-inventory' && !menuVisible('reports')), `${menuVisible('materials') ? `<div class="nav-group-label">คลังวัสดุ</div><div class="nav-sublist"><button data-view="materials" class="nav-subitem nav-dash ${view === 'materials' ? 'active' : ''}"><span>คลังวัสดุและเบิกจ่าย</span>${pausedTag('materials')}</button></div>` : ''}${menuVisible('allocation') || menuVisible('borrow-return') || menuVisible('annual-inventory') ? `<div class="nav-group-label">งานครุภัณฑ์</div><div class="nav-sublist">${menuVisible('allocation') ? `<button data-view="allocation" class="nav-subitem nav-dash ${view === 'allocation' ? 'active' : ''}"><span>การจัดสรรครุภัณฑ์</span></button>` : ''}${menuVisible('borrow-return') ? `<button data-view="borrow-return" class="nav-subitem nav-dash ${view === 'borrow-return' ? 'active' : ''}"><span>การยืม-คืนครุภัณฑ์</span></button>` : ''}${menuVisible('annual-inventory') ? `<button data-view="annual-inventory" class="nav-subitem nav-dash ${view === 'annual-inventory' ? 'active' : ''}"><span>ตรวจนับประจำปี</span></button>` : ''}</div>` : ''}`) : ''}${menuVisible('reports') ? navDropdown('reports', 'รายงานและเอกสาร', isReport(view), REPORTS.filter(r => menuVisible(r.view)).map(r => `<button data-view="${r.view}" class="nav-subitem nav-group-title ${view === r.view ? 'active' : ''}"><span>${r.label}</span></button>`).join('')) : ''}${canManageUsers() ? navDropdown('admin', 'ผู้ดูแลระบบ', view === 'settings' || view === 'users', `<button data-view="settings" class="nav-subitem nav-group-title ${view === 'settings' ? 'active' : ''}"><span>ตั้งค่าระบบ</span></button><button data-view="users" class="nav-subitem nav-group-title ${view === 'users' ? 'active' : ''}"><span>จัดการผู้ใช้</span></button>`) : menuVisible('settings') ? `<button data-view="settings" class="nav-item ${view === 'settings' ? 'active' : ''}"><span>ตั้งค่าระบบ</span></button>` : ''}</nav></header>
    <main class="main-panel"><div class="crumbs page-crumbs"><span>ภาพรวม</span>${icon('chevron-right', 14)}<strong>${escapeHtml(activeNav)}</strong></div><div class="content" id="content"></div></main></div>`;
  const goToView = (nextView, label) => { menuChanged = view !== nextView; view = nextView; activeNav = label; if (view === 'assets' || view === 'dashboard') categoryFilter = 'ทั้งหมด'; openDropdown = ''; mobileMenuOpen = false; renderApp(); };
  document.querySelectorAll('.nav-item[data-view]').forEach(button => { button.title = button.querySelector('span')?.textContent || ''; button.addEventListener('click', () => goToView(button.dataset.view, button.querySelector('span').textContent)); });
  document.querySelectorAll('.nav-dropdown > .nav-parent').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const key = button.dataset.dropdown; const willOpen = openDropdown !== key; closeDropdowns(); if (!willOpen) return; openDropdown = key; button.parentElement.classList.add('open'); button.setAttribute('aria-expanded', 'true'); }));
  document.querySelectorAll('.nav-subitem').forEach(button => button.addEventListener('click', () => { if (button.dataset.view) { goToView(button.dataset.view, button.querySelector('span').textContent); return; } if (button.dataset.module) { menuChanged = view !== button.dataset.module; view = button.dataset.module; categoryFilter = 'ทั้งหมด'; activeNav = button.dataset.label; } else { menuChanged = view !== 'assets' || categoryFilter !== button.dataset.category; view = 'assets'; categoryFilter = button.dataset.category; activeNav = categoryFilter === 'ทั้งหมด' ? 'ทะเบียนครุภัณฑ์' : 'ทะเบียนครุภัณฑ์ · ครุภัณฑ์' + categoryFilter; } openDropdown = ''; mobileMenuOpen = false; renderApp(); }));
  document.querySelector('#logout-button').addEventListener('click', signOut);
  document.querySelector('#profile-button').addEventListener('click', () => { menuChanged = view !== 'profile'; view = 'profile'; activeNav = 'ข้อมูลของฉัน'; openDropdown = ''; mobileMenuOpen = false; renderApp(); });
  document.querySelector('#mobile-menu-toggle').addEventListener('click', () => { mobileMenuOpen = !mobileMenuOpen; renderApp(); });
  document.querySelector('#notifications').addEventListener('click', () => toast('ไม่มีการแจ้งเตือนใหม่'));
  if (oldLogo) document.querySelector('.header-logo').replaceWith(oldLogo); // ภาพเดิม ไม่ต้องถอดรหัสใหม่
  renderContent();
  showPage(oldPage, scrollY);
  renderIcons();
}

function statusClass(status) { return ['ใช้งานปกติ', 'กำลังใช้งาน', 'จัดสรรแล้ว', 'พร้อมใช้งาน', 'เครื่องสำรอง'].includes(status) ? 'good' : ['รอซ่อม', 'ส่งซ่อม', 'ซ่อมบำรุง', 'รอแทงจำหน่าย', 'รอจำหน่าย'].includes(status) ? 'warning' : ['ใกล้ครบอายุ', 'อยู่ระหว่างยืม-คืน'].includes(status) ? 'purple' : 'muted'; }
// ของที่ถูกยืมอยู่แสดงเป็น "อยู่ระหว่างยืม-คืน" จนกว่าจะรับคืน ค่าสถานะในทะเบียนไม่ถูกแก้
const LENT_STATUS = 'อยู่ระหว่างยืม-คืน';
const shownStatus = (asset, lent = lentAssets()) => (lent.has(String(asset.id)) ? LENT_STATUS : asset.status);
function categoryIcon(category) { const normalized = normalizeAssetCategory(category); return ['คอมพิวเตอร์'].includes(normalized) ? 'monitor' : ['ไฟฟ้าและวิทยุ'].includes(normalized) ? 'plug-zap' : ['โฆษณาและเผยแพร่'].includes(normalized) ? 'presentation' : normalized === 'อุปกรณ์เครือข่าย' ? 'router' : normalized === 'ซอฟต์แวร์' ? 'app-window' : 'printer'; }
const defaultStatusMetrics = [
  { name: 'พร้อมใช้งาน', icon: 'badge-check', tone: 'mint', matches: ['พร้อมใช้งาน'] },
  { name: 'กำลังใช้งาน', icon: 'monitor-check', tone: 'blue', matches: ['กำลังใช้งาน', 'ใช้งานปกติ'] },
  { name: 'เครื่องสำรอง', icon: 'package-check', tone: 'violet', matches: ['เครื่องสำรอง'] },
  { name: 'ซ่อมบำรุง', icon: 'wrench', tone: 'amber', matches: ['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม'] },
  { name: 'รอแทงจำหน่าย', icon: 'clock-3', tone: 'orange', matches: ['รอแทงจำหน่าย', 'รอจำหน่าย'] },
  { name: 'แทงจำหน่าย', icon: 'archive', tone: 'slate', matches: ['แทงจำหน่าย', 'จำหน่ายแล้ว'] },
];
let statusMetrics = defaultStatusMetrics;
function statusCount(metric) { const lent = lentAssets(); return assets.filter(asset => metric.matches.includes(shownStatus(asset, lent))).length; }
function categoryCount(name) { return assets.filter(asset => normalizeAssetCategory(asset.category) === normalizeAssetCategory(name)).length; }
function datalistOptions(id, values) { return `<datalist id="${id}">${otherLast(values).map(value => `<option value="${escapeHtml(value)}"></option>`).join('')}</datalist>`; }
function fiscalYear(asset) {
  if (Number(asset.fiscal_year)) return Number(asset.fiscal_year);
  const received = asset.received_date || asset.purchase_date;
  if (!received) return null;
  const date = new Date(`${received}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.getFullYear() + 543 + (date.getMonth() >= 9 ? 1 : 0);
}
function fiscalYearSummary(endYear = null) {
  const counts = new Map();
  assets.filter(inDashboardDept).filter(inDashboardPick).forEach(asset => { const year = fiscalYear(asset); if (year) counts.set(year, (counts.get(year) || 0) + 1); });
  if (!counts.size && !endYear) return [];
  const last = endYear || Math.max(...counts.keys());
  return Array.from({ length: 5 }, (_, index) => last - 4 + index).map(year => ({ year, count: counts.get(year) || 0, active: year === endYear }));
}
function dashboardYears() { return [...new Set(assets.map(fiscalYear).filter(Boolean))].sort((a, b) => b - a); }
function inDashboardYear(asset) { return (dashboardYear === 'ทั้งหมด' || fiscalYear(asset) === Number(dashboardYear)) && inDashboardDept(asset); }
function assetDept(asset) { return String(asset.department || '').trim() || 'ไม่ระบุหน่วยงาน'; }
function inDashboardDept(asset) { return dashboardDept === 'ทั้งหมด' || assetDept(asset) === dashboardDept; }
// Status chart rows (user's list, 2026-12-17): row name -> raw asset.status values counted in it.
const USAGE_MATCHES = { 'พร้อมใช้งาน': ['พร้อมใช้งาน'], 'ใช้งานได้': ['ใช้งานได้', 'ใช้งานปกติ'], 'กำลังใช้งาน': ['กำลังใช้งาน'], 'เครื่องสำรอง': ['เครื่องสำรอง'], 'อยู่ระหว่างยืม-คืน': ['อยู่ระหว่างยืม-คืน', 'อยู่ระหว่างยืม', 'ยืม-คืน', 'ถูกยืม'], 'ซ่อมบำรุง': ['ซ่อมบำรุง', 'รอซ่อม', 'ส่งซ่อม'], 'รอแทงจำหน่าย': ['รอแทงจำหน่าย', 'รอจำหน่าย'], 'แทงจำหน่ายแล้ว': ['แทงจำหน่ายแล้ว', 'แทงจำหน่าย', 'จำหน่ายแล้ว'] };
const USAGE_ICONS = { 'พร้อมใช้งาน': 'badge-check', 'ใช้งานได้': 'circle-check', 'กำลังใช้งาน': 'monitor-check', 'เครื่องสำรอง': 'package-check', 'อยู่ระหว่างยืม-คืน': 'arrow-left-right', 'ซ่อมบำรุง': 'wrench', 'รอแทงจำหน่าย': 'clock-3', 'แทงจำหน่ายแล้ว': 'archive' };
const usageGroup = asset => { const st = String(shownStatus(asset) || '').trim(); return st === 'จัดสรรแล้ว' ? st : Object.keys(USAGE_MATCHES).find(k => USAGE_MATCHES[k].includes(st)) || ''; };
const KNOWN_CARD_CATS = new Set(CATEGORY_CARDS.slice(0, -1).map(c => c[0]));
const catKey = value => normalizeAssetCategory(value).replace(/\.+$/, '').trim();
function assetBuilding(asset) { return asset.building?.trim() || (asset.location ? buildingName(asset.location) : '') || 'ไม่ระบุอาคาร'; }
// สถานะการจัดสรรในกราฟสถานะ นับแบบเดียวกับการ์ดในหน้าจัดสรรครุภัณฑ์
let allocSets = { 'พร้อมจัดสรร': new Set(), 'จัดสรรแล้ว': new Set() };
let allocLoading = false, allocTriedAt = 0;
function allocationRows(statusAssets) {
  if (!menuVisible('allocation')) return [];
  const client = supabase && session ? supabase : null;
  // โหลดครั้งแรกและโหลดซ้ำเมื่อข้อมูลเก่าเกินหนึ่งนาที แล้ววาดกราฟใหม่
  if (client && !allocLoading && Date.now() - Math.max(allocTriedAt, Allocation.remote.loadedAt) > 60000) {
    allocLoading = true; allocTriedAt = Date.now();
    Allocation.load(client).then(() => { if (view === 'dashboard') refreshDashboard(); }, error => console.warn(error.message)).finally(() => { allocLoading = false; });
  }
  if (client && (!Allocation.remote.loadedAt || Allocation.remote.missing)) return [];
  Allocation.open(assets.map(a => ({ ...a, age: assetAgeYears(a) })), settingsDepts(), assetTypeOptions().map(o => o.value || o));
  const staff = canManageAssets() && !isDepartmentScoped();
  const own = supabase ? systemOptions.filter(o => o.option_type === 'departments' && userDepartmentIds.includes(String(o.id))).map(o => o.value) : [];
  const mine = (...depts) => staff || depts.some(d => own.includes(d));
  allocSets = {
    'พร้อมจัดสรร': new Set(Allocation.stock().filter(a => a.ready).map(a => a.id)),
    'จัดสรรแล้ว': new Set(Allocation.ledger.filter(e => e.act === 'grant' && !Allocation.after(e) && mine(e.from, e.to)).map(e => e.id)),
  };
  const inAssets = name => statusAssets.filter(a => allocSets[name].has(String(a.id))).length;
  const asked = key => Allocation.requests.filter(r => mine(r.dept) && Allocation.status(r).key === key && (dashboardDept === 'ทั้งหมด' || r.dept === dashboardDept)).length;
  return [
    { name: 'พร้อมจัดสรร', icon: 'package-check', color: '#2f9e8f', count: inAssets('พร้อมจัดสรร'), unit: 'รายการ' },
    { name: 'รอพิจารณา', icon: 'inbox', color: '#d99a2b', count: asked('request'), unit: 'คำขอ', go: 'request' },
    { name: 'รอจัดสรร', icon: 'search-check', color: '#5b7fd1', count: asked('approved'), unit: 'คำขอ', go: 'approved' },
    { name: 'จัดสรรแล้ว', icon: 'circle-check', color: '#2e8b57', count: inAssets('จัดสรรแล้ว'), unit: 'รายการ' },
  ];
}
function pickMatches(pick, asset) {
  if (!pick) return true;
  if (pick.type === 'atype') return assetTypeName(asset) === pick.key;
  if (pick.type === 'status' && allocSets[pick.key]) return allocSets[pick.key].has(String(asset.id)) || usageGroup(asset) === pick.key;
  if (pick.type === 'status') return USAGE_MATCHES[pick.key] ? usageGroup(asset) === pick.key : String(asset.status || '').trim() === pick.key;
  if (pick.type === 'bld') return assetBuilding(asset) === pick.key;
  const cat = catKey(asset.category);
  if (pick.key === 'อื่น ๆ') return !KNOWN_CARD_CATS.has(cat);
  if (pick.key === 'ไม่ระบุหมวด') return !assetCategories.some(name => catKey(name) === cat);
  return cat === catKey(pick.key);
}
function activePick() { return view === 'dashboard' && fxStyle === 'c' ? dashPick : null; }
function inDashboardPick(asset) { return pickMatches(activePick(), asset); }
// เรียงตามหน้าหน่วยงานและผู้รับผิดชอบ ต่อด้วยชื่อที่มีเฉพาะในทะเบียน
function settingsDepts() { return [...new Set([...(catalogs.departments || []).map(d => String(d).trim()), ...dashboardDepts()])].filter(d => d && d !== 'ไม่ระบุหน่วยงาน'); }
function dashboardDepts() { return [...new Set([...(catalogs.departments || []).map(d => String(d).trim()).filter(Boolean), ...assets.map(assetDept)])].sort((a, b) => a.localeCompare(b, 'th')); }
function buildingName(location) {
  const value = String(location || '').trim();
  if (!value) return 'ไม่ระบุอาคาร';
  const building = value.match(/(?:อาคาร|ตึก)\s*([A-Za-z0-9ก-๙]+)/i);
  return building ? `อาคาร ${building[1]}` : value.split(/[|,/]/)[0].trim();
}
function buildingSummary() {
  const counts = new Map();
  assets.forEach(asset => { const name = asset.building?.trim() || buildingName(asset.location); counts.set(name, (counts.get(name) || 0) + 1); });
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6);
}
function renderContent() {
  if (!menuVisible(view)) { view = 'dashboard'; activeNav = 'หน้าแรกแดชบอร์ด'; renderApp(); return; }
  document.querySelector('.bulk-bar')?.remove();
  const content = document.querySelector('#content');
  const moduleDescriptions = { 'qr-labels': 'สร้าง QR Code และจัดรูปแบบสติ๊กเกอร์สำหรับครุภัณฑ์', 'borrow-return': 'ติดตามรายการยืม คืน ผู้ยืม และกำหนดคืนครุภัณฑ์' };
  if (view === 'profile') { renderProfile({ content, supabase, session, userRole, icon, renderIcons, toast, escapeHtml, onNameChange: updateHeaderName }); return; }
  if (view === 'users') { if (!canManageUsers()) { view = 'dashboard'; activeNav = 'หน้าแรกแดชบอร์ด'; renderApp(); return; } renderUserAccess({ content, onOwnDepartments: ids => { userDepartmentIds = ids.map(String); }, departments: systemOptions.filter(o => o.option_type === 'departments' && o.is_active !== false), supabase, session, supabaseUrl, icon, renderIcons, toast, escapeHtml }); return; }
  if (view === 'settings') { renderSettings(content); return; }
  if (isReport(view)) {
    const go = next => { view = next; activeNav = REPORTS.find(r => r.view === next).label; renderApp(); window.scrollTo(0, 0); };
    const showTab = () => { const tab = content.querySelector('.rp-tabs .active'); if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - (tab.parentElement.clientWidth - tab.offsetWidth) / 2; };
    const shared = { content, supabase: supabase && session ? supabase : null, assets, results: INSPECT_RESULTS, icon, renderIcons, escapeHtml, openHistory: openAssetHistoryFor, canExport: canManageAssets(), go };
    if (view !== 'annual-inventory') { renderReport({ ...shared, view, categoryOf: catKey, visible: menuVisible }); showTab(); return; }
    renderInspectionReport({ ...shared, topHtml: menuVisible('reports') ? reportTabs(view, icon, menuVisible) : '', signHtml: signatures(['ประธานกรรมการตรวจนับ', 'กรรมการ', 'กรรมการ']), print: printLandscape });
    showTab();
    return;
  }
  if (view === 'allocation') { renderAllocation({ content, buildings: catalogs.buildings || [], floors: catalogs.floors || [], categoryOf: catKey, categories: otherLast([...new Set(assetCategories.map(catKey).filter(Boolean))]), supabase: supabase && session ? supabase : null, reloadAssets: async () => { await loadAssets(); return assets.map(a => ({ ...a, age: assetAgeYears(a) })); }, assets: assets.map(a => ({ ...a, age: assetAgeYears(a) })), departments: settingsDepts(), types: assetTypeOptions().map(o => o.value || o), locations: catalogs.locations || [], isStaff: canManageAssets() && !isDepartmentScoped(), canOffer: canManageAssets(), canRequest: canManageAssets(), peopleOf: name => { const dept = systemOptions.find(o => o.option_type === 'departments' && o.value === name); return dept ? systemOptions.filter(o => o.option_type === 'assignees' && o.is_active !== false && String(o.department_id || '') === String(dept.id)).map(o => o.value) : []; }, ownDepartments: supabase ? systemOptions.filter(o => o.option_type === 'departments' && userDepartmentIds.includes(String(o.id))).map(o => o.value) : [], userName: headerDisplayName(), openAsset: openAssetDetail, getThumb: assetThumbUrl, iconOf: asset => categoryIcon(asset.category), icon, renderIcons, escapeHtml, toast }); return; }
  if (view === 'borrow-return') { renderBorrow({ content, supabase: supabase && session ? supabase : null, reloadAssets: async () => { await loadAssets(); return assets; }, openAsset: openAssetDetail, categoryOf: catKey, filterLists: cat => ({ cat: otherLast([...new Set(assetCategories.map(catKey).filter(Boolean))]), type: otherLast(cat ? categoryAssetTypes(assetCategories.find(name => catKey(name) === cat)).map(option => option.value || option) : assetTypeOptions()), status: catalogs.asset_statuses || [] }), assets, departments: dashboardDepts().filter(d => d !== 'ไม่ระบุหน่วยงาน'), units: catalogs.material_units || [], canManage: canManageAssets(), canEditDepartment, userName: headerDisplayName(), userId: String(session?.user?.id || session?.user?.email || 'demo'), hasFullName: Boolean((supabase ? userFullName : localStorage.getItem('bcn-ckr-demo-full-name') || '').trim()), userDepartments: accountDepartments(), canRecord: canManageUsers(), allDepartments: catalogs.departments.length ? catalogs.departments : dashboardDepts().filter(d => d !== 'ไม่ระบุหน่วยงาน'), listPeople, getThumb: assetThumbUrl, icon, renderIcons, escapeHtml, toast }); return; }
  if (view === 'qr-labels') { renderQrLabels({ content, assets, icon, renderIcons, escapeHtml, normalizeAssetCategory, thaiLongDate }); return; }
  if (isPaused(view) && supabase && !isTester(userRole)) { renderPaused({ content, title: 'ระบบบริหารจัดการคลังวัสดุ', icon, renderIcons, goHome: () => { view = 'dashboard'; activeNav = 'หน้าแรกแดชบอร์ด'; renderApp(); window.scrollTo(0, 0); } }); return; }
  if (view === 'materials') { renderMaterialsPage({ content, noticeHtml: isPaused(view) ? testerNoteHtml(icon) : '', supabase, session, userRole, userDepartments: accountDepartments(), userName: supabase ? userFullName : '', peopleOf: assigneesOfDepartment, getAssets: () => assets, openAsset: openAssetDetail, viewPhoto: openPhotoViewer, statusOf: asset => shownStatus(asset), typesOf: materialTypesOf, getCatalogs: () => catalogs, addOption: canManageSettings() ? addMaterialOption : null, catalogs, icon, renderIcons, toast, escapeHtml }); return; }
  if (view !== 'dashboard' && view !== 'assets') { content.innerHTML = `<div class="page-heading"><div><span class="section-kicker">WORKSPACE</span><h1>${escapeHtml(activeNav)}</h1><p>${moduleDescriptions[view] || `ส่วนนี้เตรียมไว้สำหรับการจัดการ${escapeHtml(activeNav)}ในขั้นถัดไป`}</p></div></div><div class="empty-module">${icon('layers-3', 28)}<strong>กำลังเตรียมพื้นที่ทำงาน</strong><span>กำลังจัดเตรียมเครื่องมือและการเชื่อมต่อข้อมูลสำหรับเมนูนี้</span><button class="button secondary" id="go-assets">ไปที่ทะเบียนครุภัณฑ์ ${icon('arrow-right', 15)}</button></div>`; document.querySelector('#go-assets').addEventListener('click', () => { view = 'assets'; activeNav = 'ทะเบียนครุภัณฑ์'; renderApp(); }); renderIcons(); return; }
  const scopedAssets = view === 'assets' && categoryFilter !== 'ทั้งหมด' ? assets.filter(asset => normalizeAssetCategory(asset.category) === normalizeAssetCategory(categoryFilter)) : assets;
  const total = scopedAssets.length;
  const scopedStatusCount = metric => scopedAssets.filter(asset => metric.matches.includes(shownStatus(asset))).length;
  const scopedCategoryCount = category => scopedAssets.filter(asset => normalizeAssetCategory(asset.category) === normalizeAssetCategory(category)).length;
  const pageTitle = view === 'dashboard' ? 'ภาพรวมครุภัณฑ์' : categoryFilter === 'ทั้งหมด' ? 'ทะเบียนครุภัณฑ์' : `ทะเบียนครุภัณฑ์ · ครุภัณฑ์${escapeHtml(normalizeAssetCategory(categoryFilter))}`;
  const headingHtml = `<div class="page-heading"><div><h1>${pageTitle}</h1><p>ติดตามสถานะครุภัณฑ์ของวิทยาลัยพยาบาลบรมราชชนนี จักรีรัชได้ในภาพเดียว</p></div>${view === 'assets' ? `<div class="heading-actions">${canManageAssets() ? `<button id="import-assets" class="button secondary">${icon('file-up', 16)} นำเข้า CSV</button><button id="asset-csv-template" class="button secondary">${icon('file-down', 16)} แบบฟอร์ม CSV</button><button id="export-button" class="button secondary">${icon('download', 16)} ส่งออกรายงาน</button><button id="add-asset" class="button primary">${icon('plus', 17)} เพิ่มครุภัณฑ์</button><input id="asset-import-file" type="file" accept=".csv,text/csv" hidden />` : ''}</div>` : ''}</div>`;
  const assetPanel = `<section class="panel asset-panel"><div class="asset-panel-head"><div><h3>${view === 'dashboard' ? 'รายการครุภัณฑ์ทั้งหมด' : categoryFilter === 'ทั้งหมด' ? 'รายการครุภัณฑ์' : `รายการครุภัณฑ์${escapeHtml(normalizeAssetCategory(categoryFilter))}`}</h3><p>${isDepartmentScoped() ? `ลงข้อมูลได้เฉพาะ ${escapeHtml(editableDepartments().join(', ') || '(ยังไม่ได้กำหนดหน่วยงาน)')} · หน่วยงานอื่นดูได้อย่างเดียว` : 'ทะเบียนครุภัณฑ์งานเทคโนโลยีสารสนเทศ'}</p></div><button class="view-all" id="view-all-assets">ดูทั้งหมด ${icon('arrow-right', 14)}</button></div><div class="table-toolbar"><div class="search-box">${icon('search', 16)}<input id="asset-search" placeholder="ค้นหาชื่อ, รหัสครุภัณฑ์..." value="${escapeHtml(searchTerm)}"/><kbd>⌘ K</kbd></div><div class="filters"><select id="category-filter"><option value="ทั้งหมด">ทั้งหมด</option>${otherLast([...new Set([...assetCategories, ...assets.map(a => normalizeAssetCategory(a.category))])]).map(c => `<option value="${escapeHtml(c)}" ${normalizeAssetCategory(categoryFilter) === c ? 'selected' : ''}>ครุภัณฑ์${escapeHtml(c)}</option>`).join('')}</select><select id="status-filter"><option>ทั้งหมด</option>${[...new Set(assets.map(a => a.status))].map(s => `<option ${statusFilter === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}</select><button class="filter-button" id="refresh-button">${icon('rotate-cw', 15)} รีเฟรช</button></div></div><div class="table-scroll"><table class="asset-table"><thead><tr>${canBulkSelect() ? `<th class="sel-cell"><input type="checkbox" id="select-all-assets" aria-label="เลือกทั้งหมด" /></th>` : ''}<th>ภาพ</th><th>เลขครุภัณฑ์</th><th>ชื่อผลิตภัณฑ์</th><th>หมวดหมู่ครุภัณฑ์</th><th>สถานที่จัดเก็บ</th><th>ผู้รับผิดชอบ</th><th>สถานะ</th><th>จัดการ</th></tr></thead><tbody id="asset-rows">${tableRows()}</tbody></table></div><div class="table-bottom"><span>แสดง <strong id="row-count">${filteredAssets().length}</strong> จาก <span id="row-total">${view === 'dashboard' ? assets.filter(inDashboardYear).filter(inDashboardPick).length : total}</span> รายการ</span><div class="pagination"><button disabled>${icon('chevron-left', 15)}</button><button class="current-page">1</button><button disabled>2</button><button disabled>3</button><span>…</span><button disabled>12</button><button disabled>${icon('chevron-right', 15)}</button></div></div></section>`;
  const footerHtml = `<footer class="app-footer"><span class="app-legal">© 2026 วิทยาลัยพยาบาลบรมราชชนนี จักรีรัช · คณะพยาบาลศาสตร์ สถาบันพระบรมราชชนก</span><span>BCN CKR IT ASSET SYSTEM <i class="footer-dot"></i> v0.1.0</span></footer>`;
  if (view === 'dashboard') {
    if (dashboardYear !== 'ทั้งหมด' && !dashboardYears().includes(Number(dashboardYear))) dashboardYear = 'ทั้งหมด';
    if (dashboardDept !== 'ทั้งหมด' && !dashboardDepts().includes(dashboardDept)) dashboardDept = 'ทั้งหมด';
    const ctx = buildDashboardCtx(assetPanel);
    content.innerHTML = `${headingHtml.replace(/<\/div>$/, `<div class="dash-filters"><span id="pick-chip-slot">${pickChip()}</span>${yearPicker(dashboardDepts(), dashboardDept, escapeHtml, { id: 'dept-picker', label: 'หน่วยงาน', search: 'ค้นหาหน่วยงาน', numeric: false })}${yearPicker(dashboardYears(), dashboardYear, escapeHtml)}</div></div>`)}${renderDashboard(ctx)}${footerHtml}`;
    bindYearPicker(year => { dashboardYear = year; localStorage.setItem('bcn-ckr-dashboard-year', year); syncPicker('year-picker', year); refreshDashboard(); });
    bindYearPicker(dept => { dashboardDept = dept; localStorage.setItem('bcn-ckr-dashboard-dept', dept); syncPicker('dept-picker', dept); refreshDashboard(); }, 'dept-picker');
    bindDashboardFx();
  } else {
    content.innerHTML = `${headingHtml}
  ${categoryCards(assets.reduce((m, asset) => { const k = normalizeAssetCategory(asset.category); m[k] = (m[k] || 0) + 1; return m; }, {}), assets.length, escapeHtml, icon)}
    ${assetPanel}${footerHtml}`;
  }
  document.querySelector('#add-asset')?.addEventListener('click', () => openAssetModal());
  document.querySelector('#export-button')?.addEventListener('click', exportCsv);
  document.querySelector('#asset-csv-template')?.addEventListener('click', downloadAssetCsvTemplate);
  document.querySelector('#import-assets')?.addEventListener('click', () => document.querySelector('#asset-import-file')?.click());
  document.querySelector('#asset-import-file')?.addEventListener('change', async event => { const file = event.target.files?.[0]; if (file) await importAssetsCsv(file); event.target.value = ''; });
  document.querySelector('#view-all')?.addEventListener('click', () => { view = 'assets'; categoryFilter = 'ทั้งหมด'; activeNav = 'ทะเบียนครุภัณฑ์'; renderApp(); });
  document.querySelector('#view-all-assets').addEventListener('click', () => { view = 'assets'; categoryFilter = 'ทั้งหมด'; activeNav = 'ทะเบียนครุภัณฑ์'; renderApp(); });
  document.querySelector('#asset-search').addEventListener('input', e => { searchTerm = e.target.value; updateRows(); });
  document.querySelector('#category-filter').addEventListener('change', e => { categoryFilter = e.target.value; if (view === 'assets') { activeNav = categoryFilter === 'ทั้งหมด' ? 'ทะเบียนครุภัณฑ์' : `ทะเบียนครุภัณฑ์ · ครุภัณฑ์${categoryFilter}`; renderApp(); } else updateRows(); });
  document.querySelector('#status-filter').addEventListener('change', e => { statusFilter = e.target.value; updateRows(); });
  document.querySelector('#refresh-button').addEventListener('click', async () => { await loadAssets(); renderContent(); toast('อัปเดตข้อมูลแล้ว'); });
  document.querySelector('#asset-rows').addEventListener('click', e => { const del = e.target.closest('[data-delete]'); if (del) return deleteAsset(del.dataset.delete); const viewBtn = e.target.closest('[data-view-asset]'); if (viewBtn) return openAssetDetail(viewBtn.dataset.viewAsset); const edit = e.target.closest('[data-edit-asset]'); if (edit) { const target = assets.find(x => String(x.id) === String(edit.dataset.editAsset)); if (target) openAssetModal(target); } });
  document.querySelector('#asset-rows').addEventListener('change', e => { const box = e.target.closest('[data-select-asset]'); if (!box) return; if (box.checked) selectedAssetIds.add(box.dataset.selectAsset); else selectedAssetIds.delete(box.dataset.selectAsset); box.closest('tr')?.classList.toggle('is-selected', box.checked); syncBulkSelection(); });
  document.querySelector('#select-all-assets')?.addEventListener('change', e => { visibleAssetIds().forEach(id => (e.target.checked ? selectedAssetIds.add(id) : selectedAssetIds.delete(id))); updateRows(); });
  syncBulkSelection();
  renderIcons(); loadAssetThumbnails();
}

// ---------- Bulk edit (select rows, edit them together in one pop-up) ----------
function canBulkSelect() { return view === 'assets' && canManageAssets(); }
// Rows on the current table page (pagination in table-pager.js); ticks on other pages are kept.
function visibleAssetIds() { return [...document.querySelectorAll('#asset-rows [data-select-asset]')].map(box => box.dataset.selectAsset); }
function syncBulkSelection() {
  for (const id of [...selectedAssetIds]) if (!assets.some(a => String(a.id) === id)) selectedAssetIds.delete(id);
  const all = document.querySelector('#select-all-assets');
  if (all) { const ids = visibleAssetIds(); const picked = ids.filter(id => selectedAssetIds.has(id)).length; all.checked = Boolean(ids.length) && picked === ids.length; all.indeterminate = picked > 0 && picked < ids.length; }
  let bar = document.querySelector('.bulk-bar');
  if (!canBulkSelect() || !selectedAssetIds.size) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement('div'); bar.className = 'bulk-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'รายการที่เลือก');
    bar.innerHTML = `<strong></strong><button type="button" class="bulk-edit-btn">${icon('pencil-line', 16)} <span>แก้ไข<i>หลายรายการ</i></span></button><button type="button" class="bulk-move-btn">${icon('truck', 16)} ย้ายที่ตั้ง</button><button type="button" class="bulk-clear-btn">${icon('x', 15)}<span>ล้างการเลือก</span></button>`;
    bar.querySelector('.bulk-edit-btn').addEventListener('click', openBulkEdit);
    bar.querySelector('.bulk-move-btn').addEventListener('click', () => openBulkMove([...selectedAssetIds]));
    bar.querySelector('.bulk-clear-btn').addEventListener('click', () => { selectedAssetIds.clear(); updateRows(); });
    document.body.append(bar); renderIcons();
  }
  bar.querySelector('strong').textContent = `เลือกแล้ว ${selectedAssetIds.size} รายการ`;
}
function departmentAssigneeNames(department) {
  const dept = systemOptions.find(o => o.option_type === 'departments' && o.value === department);
  const list = systemOptions.filter(o => o.option_type === 'assignees' && o.is_active !== false && (!dept || String(o.department_id || '') === String(dept.id))).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(o => o.value);
  return otherLast([...new Set(list)]);
}
async function openBulkEdit() {
  const rows = assets.filter(a => selectedAssetIds.has(String(a.id)));
  if (!rows.length) return;
  // ประเภท follows each row's หมวด (like the edit form). The "all rows" card offers the types of every selected หมวด.
  const rowCategory = d => (d?.__id ? rows.find(r => String(r.id) === String(d.__id))?.category : null);
  const selectedCategories = [...new Set(rows.map(r => r.category).filter(Boolean))];
  const typesFor = d => {
    const cat = rowCategory(d);
    const list = cat ? categoryAssetTypes(cat) : [...new Set(selectedCategories.flatMap(c => categoryAssetTypes(c)))];
    return otherLast(list.length ? list : assetTypeOptions());
  };
  const fields = [
    { key: 'asset_type', optionType: 'asset_types', label: 'ประเภท', type: 'select', options: d => typesFor(d) },
    { key: 'status', optionType: 'asset_statuses', label: 'สถานะ', type: 'select', options: () => statusMetrics.map(m => m.name) },
    { key: 'department', optionType: 'departments', label: 'หน่วยงาน', type: 'select', options: () => editableDepartments() },
    { key: 'assignee', optionType: 'assignees', label: 'ผู้รับผิดชอบ', type: 'select', options: d => departmentAssigneeNames(d.department) },
    { key: 'building', optionType: 'buildings', label: 'อาคาร', type: 'select', options: () => catalogs.buildings },
    { key: 'floor', optionType: 'floors', label: 'ชั้น', type: 'select', options: () => catalogs.floors },
    { key: 'location', optionType: 'locations', label: 'สถานที่', type: 'select', options: () => catalogs.locations },
    { key: 'received_date', label: 'วันที่ได้รับ', type: 'date', format: thaiLongDate },
    { key: 'fiscal_year', label: 'ปีงบประมาณ', type: 'number' },
  ];
  // Changing หน่วยงาน clears ผู้รับผิดชอบ when that person is not under the new department (same as the edit form).
  const onDepartmentChange = (next, prev) => (next.department !== prev.department && next.assignee && next.department && !departmentAssigneeNames(next.department).includes(next.assignee) ? { assignee: '' } : {});
  const deptId = name => systemOptions.find(o => o.option_type === 'departments' && o.value === name)?.id || null;
  // Add a missing value to ตั้งค่าระบบ from the dropdown (addSystemOption returns the existing one instead of duplicating).
  const onAdd = async (field, value, draft) => {
    const parent = field.optionType === 'assignees' ? deptId(draft.department) : null;
    if (field.optionType === 'assignees' && !parent) { toast('เลือกหน่วยงานก่อน จึงจะเพิ่มผู้รับผิดชอบได้', true); return null; }
    let typeParent = null;
    if (field.optionType === 'asset_types') {
      const cats = rowCategory(draft) ? [rowCategory(draft)] : selectedCategories;
      if (cats.length !== 1) { toast('รายการที่เลือกมีหลายหมวด เพิ่มประเภทใหม่ทีละแถวในตาราง', true); return null; }
      typeParent = categoryOption(cats[0])?.id || null;
    }
    const option = await addSystemOption(field.optionType, value, parent || typeParent, '', { keepCurrentView: true });
    return option?.value || null;
  };
  // Rename a settings value; editSystemOption also renames it on every asset that used the old name.
  const onRename = async (field, from, to, draft) => {
    const same = o => o.option_type === field.optionType && o.value === from;
    const option = (field.optionType === 'assignees' && systemOptions.find(o => same(o) && String(o.department_id || '') === String(deptId(draft.department) || ''))) || systemOptions.find(same);
    if (!option) { toast(`“${from}” ไม่ได้อยู่ในตั้งค่าระบบ จึงแก้ชื่อจากที่นี่ไม่ได้`, true); return false; }
    return (await editSystemOption(option.id, to, option.assignee_type, { keepCurrentView: true })) === true;
  };
  const findOption = (field, value, draft) => {
    const same = o => o.option_type === field.optionType && o.value === value;
    return (field.optionType === 'assignees' && systemOptions.find(o => same(o) && String(o.department_id || '') === String(deptId(draft.department) || ''))) || systemOptions.find(same);
  };
  const usageCount = (field, value) => assets.filter(a => String(a[field.key] ?? '').trim() === value).length;
  // Delete a settings value from the dropdown. Assets still using it are first moved to the replacement (or cleared).
  const onDelete = async (field, value, replacement, draft) => {
    const option = findOption(field, value, draft);
    if (!option) { toast(`“${value}” ไม่ได้อยู่ในตั้งค่าระบบ จึงลบจากที่นี่ไม่ได้`, true); return false; }
    if (usageCount(field, value)) {
      if (supabase && session?.user) {
        const { error } = await supabase.from('it_assets').update({ [field.key]: replacement || null }).eq(field.key, value);
        if (error) { toast(`เปลี่ยนชื่อในครุภัณฑ์ไม่สำเร็จ: ${error.message}`, true); return false; }
      }
      assets = assets.map(a => (String(a[field.key] ?? '').trim() === value ? { ...a, [field.key]: replacement || null } : a)); saveDemoAssets();
    }
    if (supabase && session?.user) {
      const { error } = await supabase.from('system_options').delete().eq('id', option.id);
      if (error) { toast(`ลบรายการไม่ได้: ${error.message}`, true); return false; }
    }
    systemOptions = systemOptions.filter(o => String(o.id) !== String(option.id)); saveDemoSystemOptions(); applySystemOptions();
    toast(replacement ? `ลบ “${value}” แล้ว · ครุภัณฑ์ที่ใช้ชื่อนี้เปลี่ยนเป็น “${replacement}”` : `ลบ “${value}” แล้ว`);
    return true;
  };
  const res = await bulkEdit({ rows: rows.map(r => ({ ...r, received_date: String(r.received_date || r.purchase_date || '').slice(0, 10) })), fiscalYearOf: thaiFiscalYear, fields, onDepartmentChange, canManage: canManageSettings(), onAdd, onRename, onDelete, usageCount, photos: { getThumb: assetThumbUrl }, canMove: true });
  if (res?.move) { renderContent(); openBulkMove(res.move); return; }
  if (!res || (!res.patches.size && !res.photos.size)) { renderContent(); renderIcons(); return; }
  // The edit form keeps purchase_date equal to วันที่ได้รับ; do the same here.
  res.patches.forEach(patch => { if ('received_date' in patch) patch.purchase_date = patch.received_date; });
  await saveBulkPatches(res.patches, res.photos);
}
async function saveBulkPatches(patches, photos = new Map()) {
  if (photos.size && !(supabase && session?.user)) toast('โหมดตัวอย่างไม่สามารถจัดเก็บภาพถาวรได้', true);
  if (photos.size && supabase && session?.user) {
    // Upload each row's new photos, then save their paths with that row's other changes.
    let done = 0;
    for (const [id, files] of photos) {
      const asset = assets.find(a => String(a.id) === id); if (!asset) continue;
      toast(`กำลังอัปโหลดภาพ ${++done}/${photos.size}…`);
      try {
        const paths = await uploadAssetImages({ ...asset, ...(patches.get(id) || {}) }, files);
        patches.set(id, { ...(patches.get(id) || {}), image_paths: paths, image_path: paths[0] || null });
      } catch (err) { toast(`${asset.asset_code || asset.name}: ${err.message}`, true); break; }
    }
  }
  if (!patches.size) { selectedAssetIds.clear(); renderContent(); renderIcons(); return; }
  if (supabase && session?.user) {
    const groups = new Map();
    for (const [id, patch] of patches) { const key = JSON.stringify(patch); if (!groups.has(key)) groups.set(key, { patch, ids: [] }); groups.get(key).ids.push(id); }
    let saved = 0;
    for (const { patch, ids } of groups.values()) {
      const { data, error } = await supabase.from('it_assets').update(patch).in('id', ids).select();
      if (error) { toast(`บันทึกไม่สำเร็จ: ${error.message}`, true); break; }
      for (const row of data || []) { const i = assets.findIndex(a => String(a.id) === String(row.id)); if (i >= 0) assets[i] = row; saved += 1; }
    }
    if (saved === patches.size) toast(`บันทึกการแก้ไข ${saved} รายการเรียบร้อย`);
    else toast(`บันทึกได้ ${saved} จาก ${patches.size} รายการ กรุณาตรวจสอบสิทธิ์หรือรีเฟรช`, true);
  } else {
    assets = assets.map(a => (patches.has(String(a.id)) ? { ...a, ...patches.get(String(a.id)) } : a)); saveDemoAssets();
    toast(`บันทึกการแก้ไข ${patches.size} รายการเรียบร้อย`);
  }
  selectedAssetIds.clear(); renderContent(); renderIcons();
}

function categorySummary() { return assetCategories.map(name => ({ name, count: categoryCount(name) })); }
// เรียงลำดับที่หัวคอลัมน์ แยกกันระหว่างแดชบอร์ดกับทะเบียน
const assetSorts = { dashboard: columnSort(), assets: columnSort() };
const assetSort = () => assetSorts[view === 'dashboard' ? 'dashboard' : 'assets'];
function assetColumns() {
  const lent = lentAssets(); const holders = lentInfo();
  return [...(canBulkSelect() ? [null] : []), null, { label: 'เลขครุภัณฑ์', get: a => a.asset_code }, { label: 'ชื่อผลิตภัณฑ์', get: a => a.name }, { label: 'หมวดหมู่ครุภัณฑ์', get: a => `ครุภัณฑ์${normalizeAssetCategory(a.category)}` }, { label: 'สถานที่จัดเก็บ', get: a => [a.building, a.floor, a.location].filter(Boolean).join(' · ') }, { label: 'ผู้รับผิดชอบ', get: a => holders.get(String(a.id))?.borrower || a.assignee || a.department || 'งาน IT' }, { label: 'สถานะ', get: a => shownStatus(a, lent) }, null];
}
function filteredAssets() { const holders = lentInfo(); return assetSort().rows(assetColumns(), assets.filter(a => (!searchTerm || `${a.asset_code} ${a.name} ${a.brand} ${a.serial_number} ${a.gfmis_code || ''} ${holders.get(String(a.id))?.borrower || ''}`.toLowerCase().includes(searchTerm.toLowerCase())) && (categoryFilter === 'ทั้งหมด' || catKey(a.category) === catKey(categoryFilter)) && (statusFilter === 'ทั้งหมด' || a.status === statusFilter) && (view !== 'dashboard' || (inDashboardYear(a) && inDashboardPick(a))))); }

// Signed URL of an asset's main photo, cached like the table thumbnails.
async function assetThumbUrl(asset) {
  const path = primaryAssetImage(asset); if (!path || !supabase) return null;
  const cached = thumbUrls.get(path); if (cached && Date.now() - cached.at < 25 * 60 * 1000) return cached.url;
  const { data } = await supabase.storage.from('it-asset-images').createSignedUrl(path, 1800);
  if (data?.signedUrl) thumbUrls.set(path, { url: data.signedUrl, at: Date.now() });
  return data?.signedUrl || null;
}
async function loadAssetThumbnails() {
  if (!supabase) return;
  const images = [...document.querySelectorAll('.asset-thumb[data-image-path]')];
  await Promise.all(images.map(async image => {
    const path = image.dataset.imagePath;
    const cached = thumbUrls.get(path);
    if (cached && Date.now() - cached.at < 25 * 60 * 1000) { if (image.getAttribute('src') !== cached.url) image.src = cached.url; return; }
    const { data, error } = await supabase.storage.from('it-asset-images').createSignedUrl(path, 1800);
    if (!error && data?.signedUrl) { thumbUrls.set(path, { url: data.signedUrl, at: Date.now() }); if (image.isConnected) image.src = data.signedUrl; }
  }));
}

function primaryAssetImage(asset) { return Array.isArray(asset.image_paths) && asset.image_paths.length ? asset.image_paths[0] : asset.image_path; }
// ระหว่างยืม-คืน แสดงผู้ยืมแทน โดยไม่แก้ผู้รับผิดชอบที่บันทึกไว้ในทะเบียน คืนแล้วจึงกลับเป็นชื่อเดิมเอง
function ownerCell(a, loan) {
  const owner = a.assignee || a.department || 'งาน IT';
  if (!loan) return `<span class="owner-cell"><span class="owner-avatar">${escapeHtml((a.assignee || a.department || 'IT')[0])}</span>${escapeHtml(owner)}</span>`;
  return `<span class="owner-cell is-lent"><span class="owner-avatar">${escapeHtml(loan.borrower.replace(/^(นางสาว|นาง|นาย)\s*/, '').charAt(0))}</span><span class="owner-lines"><strong>${escapeHtml(loan.borrower)}</strong><small class="due">ผู้ยืม · คืน ${loanDate(loan.due)}</small><small>ผู้รับผิดชอบ: ${escapeHtml(owner)}</small></span></span>`;
}
function tableRows() {
  const holders = lentInfo(); const all = filteredAssets();
  const rows = pageSlice(all, [view, searchTerm, categoryFilter, statusFilter, dashboardYear, dashboardDept, JSON.stringify(dashPick), assetSort().signature].join('|'));
  queueMicrotask(() => { const table = document.querySelector('.asset-table'); if (table) assetSort().mount({ table, onChange: updateRows }); mountFooter(all.length, icon, updateRows); renderIcons(); });
  if (!rows.length) return `<tr><td colspan="${canBulkSelect() ? 9 : 8}"><div class="table-empty">${icon('search-x', 21)}<span>ไม่พบรายการที่ตรงกับการค้นหา</span></div></td></tr>`;
  return rows.map(a => {
    const imagePath = primaryAssetImage(a);
    const id = escapeHtml(a.id);
    const actions = `<div class="row-actions"><button type="button" class="row-action view" data-view-asset="${id}" title="ดูรายละเอียด" aria-label="ดูรายละเอียด">${icon('eye', 16)}</button>${canEditAsset(a) ? `<button type="button" class="row-action edit" data-edit-asset="${id}" title="แก้ไข" aria-label="แก้ไข">${icon('pencil', 16)}</button>` : ''}${canDeleteAssets() ? `<button type="button" class="row-action delete" data-delete="${id}" title="ลบ" aria-label="ลบ">${icon('trash-2', 16)}</button>` : ''}</div>`;
    const sel = !canBulkSelect() ? '' : !canEditAsset(a) ? '<td class="sel-cell"></td>' : `<td class="sel-cell"><input type="checkbox" data-select-asset="${id}" ${selectedAssetIds.has(String(a.id)) ? 'checked' : ''} aria-label="เลือก ${escapeHtml(a.asset_code || a.name || '')}" /></td>`;
    return `<tr class="${selectedAssetIds.has(String(a.id)) ? 'is-selected' : ''}">${sel}<td><button type="button" class="asset-thumb-cell" data-view-asset="${id}" title="ดูข้อมูลครุภัณฑ์" aria-label="ดูข้อมูลครุภัณฑ์">${imagePath ? `<img class="asset-thumb" data-image-path="${escapeHtml(imagePath)}"${thumbUrls.has(imagePath) ? ` src="${escapeHtml(thumbUrls.get(imagePath).url)}"` : ''} alt="${escapeHtml(a.name)}" />` : icon(categoryIcon(a.category), 18)}</button></td><td><span class="asset-code-cell">${escapeHtml(a.asset_code || '—')}</span></td><td><div class="asset-product-cell"><strong>${escapeHtml(a.name || '—')}</strong>${a.asset_type ? `<span>${escapeHtml(a.asset_type)}</span>` : ''}${isPrinterType(a.asset_type) && (a.ink_model || a.drum_model) ? `<small class="printer-supplies-line">หมึก ${escapeHtml(a.ink_model || '—')} <i>·</i> ดรัม ${escapeHtml(a.drum_model || '—')}</small>` : ''}</div></td><td><span class="category-chip">ครุภัณฑ์${escapeHtml(normalizeAssetCategory(a.category))}</span></td><td><span class="location-cell">${icon('map-pin', 13)} ${escapeHtml([a.building, a.floor, a.location].filter(Boolean).join(' · ') || '—')}</span></td><td>${ownerCell(a, holders.get(String(a.id)))}</td><td><span class="status-pill ${statusClass(shownStatus(a))}"><i></i>${escapeHtml(shownStatus(a))}</span></td><td>${actions}</td></tr>`;
  }).join('');
}
function updateRows() { document.querySelector('#asset-rows').innerHTML = tableRows(); syncBulkSelection(); document.querySelector('#row-count').textContent = filteredAssets().length; const totalEl = document.querySelector('#row-total'); if (totalEl && view === 'dashboard') totalEl.textContent = assets.filter(inDashboardYear).filter(inDashboardPick).length; renderIcons(); loadAssetThumbnails(); }

// Count of a category's assets by ประเภทอุปกรณ์ (asset_type) for the donut hover tooltip.
const assetTypeName = a => String(a.asset_type || '').trim() || 'ไม่ระบุประเภท';
function catTopItems(list) {
  const counts = list.reduce((m, a) => { const t = assetTypeName(a); m.set(t, (m.get(t) || 0) + 1); return m; }, new Map());
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th')).map(([type, count]) => ({ type, count }));
}
function buildDashboardCtx(assetPanel) {
  const base = assets.filter(inDashboardYear);
  allocationRows([]); // เตรียมชุดรายการก่อนกรองข้ามกราฟ
  const pick = activePick();
  // Cross-filter: each chart shows the selection from the other charts, but not its own (so the picked item stays visible).
  const scoped = type => (pick && pick.type !== type && !(type === 'cat' && pick.type === 'atype') ? base.filter(a => pickMatches(pick, a)) : base);
  const catAssets = scoped('cat'), statusAssets = scoped('status'), bldAssets = scoped('bld');
  const categoryCounts = catAssets.reduce((m, asset) => { const k = normalizeAssetCategory(asset.category); m[k] = (m[k] || 0) + 1; return m; }, {});
  const buildingCounts = new Map((catalogs.buildings || []).map(name => [String(name).trim(), 0]));
  bldAssets.forEach(asset => { const name = assetBuilding(asset); buildingCounts.set(name, (buildingCounts.get(name) || 0) + 1); });
  const countIn = (list, test) => list.filter(test).length;
  const usageOf = usageGroup;
  const rdAll = dashboardYears().slice().sort((a, b) => a - b);
  let rdSel; try { rdSel = JSON.parse(localStorage.getItem('bcn-ckr-rd-years') || '[]').filter(y => rdAll.includes(y)); } catch { rdSel = []; }
  if (!rdSel.length) rdSel = rdAll.slice(-3);
  const radar = { allYears: rdAll, years: rdSel.sort((a, b) => a - b), rows: assets.filter(inDashboardDept).filter(inDashboardPick).map(a => ({ year: fiscalYear(a), cat: KNOWN_CARD_CATS.has(catKey(a.category)) ? catKey(a.category) : 'อื่น ๆ', usage: usageOf(a), img: Boolean(a.image_path || a.image_paths?.length), owner: Boolean(String(a.assignee || '').trim()), sn: Boolean(String(a.serial_number || '').trim()) })) };
  const ages = ageSummary(assets.filter(inDashboardDept).filter(inDashboardPick));
  const usage = Object.keys(USAGE_MATCHES).map(name => ({ name, icon: USAGE_ICONS[name], count: countIn(statusAssets, a => usageGroup(a) === name) }));
  return { radar, ages, usage, granted: countIn(statusAssets, a => usageGroup(a) === 'จัดสรรแล้ว'), statusTotal: statusAssets.length, typeOrder: catTopItems(assets).map(t => t.type), allocation: allocationRows(statusAssets), buildings: [...buildingCounts].map(([name, count]) => ({ name, count })), categoryCounts, total: catAssets.length, year: dashboardYear, icon, esc: escapeHtml, assetPanel, fiscalYears: fiscalYearSummary(dashboardYear === 'ทั้งหมด' ? null : Number(dashboardYear)), categories: [...new Map(assetCategories.map(name => [catKey(name), name])).values()].map(name => { const inCat = catAssets.filter(asset => catKey(asset.category) === catKey(name)); return { name: catKey(name), count: inCat.length, icon: categoryIcon(name), items: catTopItems(inCat) }; }), statuses: [...statusMetrics, { name: 'ใกล้ครบอายุ', icon: 'circle-dot', tone: 'violet', matches: ['ใกล้ครบอายุ'] }].filter((m, i, list) => list.findIndex(x => x.name === m.name) === i).map(metric => ({ name: metric.name, icon: metric.icon, tone: metric.tone, count: countIn(statusAssets, asset => metric.matches.includes(asset.status)) })) };
}

function pickChip() {
  const pick = activePick();
  return pick ? `<button type="button" class="pick-chip" id="pick-clear" title="ล้างตัวกรอง">${icon('filter', 14)} ${escapeHtml(pick.label)} ${icon('x', 14)}</button>` : '';
}
function syncPicker(id, value) {
  const root = document.querySelector('#' + id); if (!root) return;
  root.querySelector('.year-picker-button span').textContent = value;
  root.querySelectorAll('li').forEach(li => li.setAttribute('aria-selected', String(li.dataset.year === String(value))));
}
function markPick(dv) {
  const pick = activePick();
  dv.classList.toggle('has-pick', Boolean(pick));
  ['cat', 'atype', 'status', 'bld'].forEach(type => dv.classList.toggle(`pick-${type}`, pick?.type === type));
  dv.querySelectorAll('[data-pick]').forEach(el => el.classList.toggle('is-picked', Boolean(pick) && el.dataset.pick === pick.type && el.dataset.key === pick.key));
}
function bindDashboardFx() {
  document.querySelector('#pick-chip-slot')?.addEventListener('click', event => { if (event.target.closest('#pick-clear')) { dashPick = null; refreshDashboard(); } });
  const dv = document.querySelector('#content .dv');
  if (!dv) return;
  dv.classList.toggle('fx-clickable', fxStyle === 'c');
  markPick(dv);
  dv.addEventListener('click', event => {
    const rdYear = event.target.closest('[data-rd-year]');
    if (rdYear) {
      const y = Number(rdYear.dataset.rdYear); let sel = [...document.querySelectorAll('#content [data-rd-year].on')].map(b => Number(b.dataset.rdYear));
      sel = sel.includes(y) ? sel.filter(v => v !== y) : [...sel, y].slice(-5);
      if (!sel.length) return;
      localStorage.setItem('bcn-ckr-rd-years', JSON.stringify(sel)); refreshDashboard(); return;
    }
    if (fxStyle !== 'c') return;
    const go = event.target.closest('.dx [data-go]');
    if (go) { openAllocationRequests(go.dataset.go); view = 'allocation'; activeNav = 'การจัดสรรครุภัณฑ์'; renderApp(); return; }
    const el = event.target.closest('.cc-pastel [data-pick], .dx [data-pick], .dv-years [data-pick]');
    if (!el) return;
    const { pick: type, key } = el.dataset;
    const same = dashPick && dashPick.type === type && dashPick.key === key;
    const label = type === 'cat' ? (key === 'อื่น ๆ' || key === 'ไม่ระบุหมวด' ? `หมวด${key}` : `ครุภัณฑ์${key}`) : type === 'status' ? `สถานะ: ${key}` : type === 'atype' ? `ประเภท: ${key}` : key;
    dashPick = type === 'all' || same ? null : { type, key, label };
    refreshDashboard();
  });
}

// Update the dashboard in place: keep the heading, pickers, table toolbar and scroll; swap only the cards and charts.
function refreshDashboard() {
  const dv = document.querySelector('#content .dv');
  if (!dv) return renderContent();
  const stage = document.createElement('div');
  stage.className = 'fx-stage';
  stage.innerHTML = renderDashboard(buildDashboardCtx(''));
  document.body.append(stage);
  renderIcons(); // draw icons off-screen first so the swapped nodes never show empty icon slots
  const animate = fxStyle !== 'a';
  const before = animate ? snapshotNumbers(dv) : null;
  ['.cc-pastel', '.dva-grid', '.rd-wrap'].forEach(sel => { const next = stage.querySelector(sel); const prev = dv.querySelector(sel); if (next && prev) prev.replaceWith(next); });
  stage.remove();
  markPick(dv);
  const slot = document.querySelector('#pick-chip-slot'); if (slot) { slot.innerHTML = pickChip(); renderIcons(); }
  updateRows();
  if (animate) tweenDashboard(dv, before);
}
const fxKey = el => `${el.closest('.cc-pastel') ? 'card' : el.closest('.dx-hb') ? 'bar' : el.closest('.dv-years') ? 'col' : el.closest('.dx-alloc') ? 'alloc' : 'x'}:${el.dataset.key}`;
function snapshotNumbers(dv) {
  const map = new Map();
  dv.querySelectorAll('[data-key]').forEach(el => map.set(fxKey(el), { nums: [...el.querySelectorAll('[data-num]')].map(n => Number(n.dataset.num)), size: el.querySelector('.dx-hr em b')?.style.width || el.querySelector('.dv-year-track i')?.style.height || '' }));
  return map;
}
function tweenDashboard(dv, before) {
  const tweens = [];
  dv.querySelectorAll('[data-key]').forEach(el => {
    const old = before.get(fxKey(el));
    el.querySelectorAll('[data-num]').forEach((n, i) => { const from = old ? old.nums[i] ?? 0 : 0; const to = Number(n.dataset.num); if (from !== to) tweens.push({ n, from, to }); });
    const bar = el.querySelector('.dx-hr em b'); const col = el.querySelector('.dv-year-track i');
    const prop = bar ? 'width' : col ? 'height' : ''; const target = bar || col;
    if (target) { const end = target.style[prop]; target.style.transition = 'none'; target.style[prop] = old?.size || '0%'; target.getBoundingClientRect(); target.style.transition = ''; requestAnimationFrame(() => { target.style[prop] = end; }); }
  });
  dv.classList.remove('fx-tween'); dv.getBoundingClientRect(); dv.classList.add('fx-tween');
  const start = performance.now(), dur = 650, ease = t => 1 - (1 - t) ** 3;
  const step = now => {
    const t = Math.min(1, (now - start) / dur);
    tweens.forEach(({ n, from, to }) => { n.textContent = Math.round(from + (to - from) * ease(t)).toLocaleString('th-TH'); });
    if (t < 1) requestAnimationFrame(step);
  };
  if (tweens.length) requestAnimationFrame(step);
}

function cleanPathPart(value) { return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'item'; }
function thaiFiscalYear(dateValue) {
  if (!dateValue) return '';
  const date = new Date(dateValue + 'T00:00:00');
  return Number.isNaN(date.getTime()) ? '' : date.getFullYear() + 543 + (date.getMonth() >= 9 ? 1 : 0);
}
function openAssetModal(existing = null) {
  const editing = Boolean(existing?.id);
  if (!editing && !canManageAssets()) return toast('ผู้ใช้งานทั่วไปเพิ่มครุภัณฑ์ไม่ได้', true);
  const modal = document.createElement('div'); modal.className = 'modal-backdrop';
  const fieldLabel = (_name, text) => '<label class="field-label">' + text + '</label>';
  // Adding a new asset requires these; editing old records stays as before.
  const must = editing ? '' : ' <b>*</b>';
  const selectOptions = (values, placeholder) => '<option value="">' + placeholder + '</option>' + otherLast(values).map(item => '<option value="' + escapeHtml(item) + '">' + escapeHtml(item) + '</option>').join('');
  const categories = selectOptions(assetCategories, 'เลือกหมวดหมู่ครุภัณฑ์');
  const statuses = selectOptions(statusMetrics.map(item => item.name), 'เลือกสถานะ');
  const locations = selectOptions(catalogs.locations, catalogs.locations.length ? 'เลือกสถานที่' : 'เพิ่มสถานที่ในตั้งค่าระบบ');
  const departments = selectOptions(editableDepartments(), editableDepartments().length ? 'เลือกหน่วยงาน' : isDepartmentScoped() ? 'ยังไม่ได้กำหนดหน่วยงานให้บัญชีนี้' : 'เพิ่มหน่วยงานในตั้งค่าระบบ');
  const floors = selectOptions(catalogs.floors, catalogs.floors.length ? 'เลือกชั้น' : 'เพิ่มชั้นในตั้งค่าระบบ');
  const buildings = selectOptions(catalogs.buildings, catalogs.buildings.length ? 'เลือกอาคาร' : 'เพิ่มอาคารในตั้งค่าระบบ');
  const assignees = selectOptions([], 'เลือกหน่วยงานก่อน');
  const assetTypes = selectOptions([], 'เลือกหมวดหมู่ก่อน');
  const optionTypeByField = { category: 'asset_categories', asset_type: 'asset_types', status: 'asset_statuses', location: 'locations', department: 'departments', floor: 'floors', building: 'buildings' };
  const searchableSelect = (name, options, placeholder, disabled = false) => '<div class="searchable-select" data-searchable-select="' + name + '" data-option-type="' + (optionTypeByField[name] || '') + '"><select name="' + name + '"' + (disabled ? ' disabled' : '') + '>' + options + '</select><button type="button" class="searchable-select-trigger" aria-haspopup="listbox" aria-expanded="false"' + (disabled ? ' disabled' : '') + '><span>' + placeholder + '</span><span aria-hidden="true">⌄</span></button><div class="searchable-select-menu" hidden><input type="search" class="searchable-select-search" placeholder="ค้นหา..." aria-label="ค้นหา' + placeholder + '" autocomplete="off"><div class="searchable-select-options" role="listbox"></div></div></div>';
  modal.innerHTML = '<section class="asset-modal af" role="dialog" aria-modal="true" aria-labelledby="af-title"><header class="af-head"><div class="af-head-icon">' + icon('package-plus', 22) + '</div><div class="af-head-text"><span class="section-kicker">ASSET REGISTRY</span><h2 id="af-title">' + (editing ? 'แก้ไขครุภัณฑ์' : 'เพิ่มครุภัณฑ์ใหม่') + '</h2><p>กรอกข้อมูลให้ครบเพื่อบันทึกเข้าทะเบียนครุภัณฑ์</p></div><button type="button" class="icon-button af-close" id="close-modal" aria-label="ปิด">×</button></header>' +
    '<form id="asset-form" class="af-form"><div class="af-body">' +
    '<section class="af-section"><div class="af-section-title"><span class="af-step">1</span><div><h3>ข้อมูลครุภัณฑ์</h3><p>เลขทะเบียน ชื่อ หมวดหมู่ และหมายเลขเครื่อง</p></div></div><div class="form-grid af-grid">' +
    '<div class="field">' + fieldLabel('barcode', 'เลขครุภัณฑ์', 'blue') + '<input name="asset_code" placeholder="เช่น 7440-001-001/1" /></div>' +
    (can('manageGfmis', userRole, Boolean(supabase)) ? '<div class="field">' + fieldLabel('landmark', 'เลข GFMIS', 'amber') + '<input name="gfmis_code" inputmode="numeric" placeholder="เลขสินทรัพย์ในระบบ GFMIS" autocomplete="off" /></div>' : '') +
    '<div class="field">' + fieldLabel('package', 'ชื่อผลิตภัณฑ์' + must, 'violet') + '<input name="name" placeholder="ชื่อผลิตภัณฑ์" /></div>' +
    '<div class="field">' + fieldLabel('tags', 'หมวดหมู่ครุภัณฑ์' + must, 'amber') + searchableSelect('category', categories, 'เลือกหมวดหมู่ครุภัณฑ์') + '</div>' +
    '<div class="field">' + fieldLabel('cpu', 'ประเภทอุปกรณ์' + must, 'violet') + searchableSelect('asset_type', assetTypes, 'เลือกหมวดหมู่ก่อน', true) + '<small class="field-hint asset-type-hint">ประเภทอุปกรณ์จะแสดงตามหมวดหมู่ที่เลือก</small></div>' +
    '<div class="field">' + fieldLabel('hard-drive', 'หมายเลขเครื่อง (S/N)') + '<input name="serial_number" placeholder="เช่น SN-1234567890" autocomplete="off" /></div>' +
    '<div class="field">' + fieldLabel('calendar-range', 'ปีงบประมาณ', 'violet') + '<input name="fiscal_year" type="number" min="2500" max="3000" placeholder="เช่น 2569" /></div>' +
    '<div class="field">' + fieldLabel('calendar-days', 'วันที่ได้รับ', 'blue') + '<input name="received_date" type="date" /></div>' +
    '<div class="field">' + fieldLabel('hourglass', 'อายุการใช้งาน (ปี)', 'amber') + '<output id="asset-age-years" class="af-readonly"></output></div>' +
    '<div class="field">' + fieldLabel('timer', 'ใช้งานมาแล้ว', 'teal') + '<output id="asset-used-for" class="af-readonly"></output></div>' +
    '<div class="field">' + fieldLabel('shield-check', 'สถานะ' + must, 'mint') + searchableSelect('status', statuses, 'เลือกสถานะ') + '</div>' +
    '</div>' +
    '<fieldset class="printer-supplies" id="printer-supplies" hidden disabled><legend>ข้อมูลวัสดุสิ้นเปลืองเครื่องพิมพ์ <span>จำเป็นสำหรับเครื่องพิมพ์</span></legend><div class="form-grid">' +
    '<div class="field">' + fieldLabel('droplet', 'หมึก (รุ่น/รหัสตลับหมึก) *') + '<input name="ink_model" maxlength="200" placeholder="เช่น HP 107A (W1107A), Brother TN-2460" /><small class="field-hint">ถ้าใช้หลายสี ใส่ทั้งหมดคั่นด้วยจุลภาค</small></div>' +
    '<div class="field">' + fieldLabel('circle-dot', 'ดรัม/ชุดสร้างภาพ (รุ่น/รหัส) *') + '<input name="drum_model" maxlength="200" placeholder="เช่น HP 107R (W1107R), Brother DR-2455" /><label class="check-inline"><input type="checkbox" name="no_drum" /> ไม่มีดรัมแยก (เช่น อิงค์เจ็ท หรือดรัมรวมในตลับหมึก)</label></div>' +
    '</div></fieldset>' +
    '</section>' +
    '<section class="af-section"><div class="af-section-title"><span class="af-step">2</span><div><h3>ที่ตั้งและผู้รับผิดชอบ</h3><p>หน่วยงานเจ้าของ ผู้ดูแล และสถานที่ใช้งาน</p></div></div><div class="form-grid af-grid">' +
    '<div class="field">' + fieldLabel('landmark', 'หน่วยงาน', 'teal') + searchableSelect('department', departments, 'เลือกหน่วยงาน') + '</div>' +
    '<div class="field assignee-picker-field">' + fieldLabel('user-round', 'ผู้รับผิดชอบ (อยู่ภายใต้หน่วยงาน)', 'violet') + searchableSelect('assignee', assignees, 'เลือกหน่วยงานก่อน', true) + '<small class="assignee-picker-hint">ตั้งชื่อและประเภทได้ที่ ตั้งค่าระบบ → สถานที่และหน่วยงาน → ขยายหน่วยงานที่ต้องการ</small></div>' +
    '<div class="field">' + fieldLabel('building', 'อาคาร', 'amber') + searchableSelect('building', buildings, 'เลือกอาคาร') + '</div>' +
    '<div class="field">' + fieldLabel('layers', 'ชั้น', 'blue') + searchableSelect('floor', floors, 'เลือกชั้น') + '</div>' +
    '<div class="field af-span-2">' + fieldLabel('map-pin', 'สถานที่', 'mint') + searchableSelect('location', locations, 'เลือกสถานที่') + '</div>' +
    '<div class="field af-span-2">' + fieldLabel('notebook-pen', 'หมายเหตุ') + '<textarea name="notes" rows="3" maxlength="2000" placeholder="เช่น หมายเหตุการจัดสรร คุณสมบัติ ระบบปฏิบัติการ"></textarea></div>' +
    '</div></section>' +
    '<section class="af-section"><div class="af-section-title"><span class="af-step">3</span><div><h3>ภาพอุปกรณ์</h3><p>แนบได้สูงสุด 2 ภาพ (ไม่บังคับ)</p></div></div><div class="form-grid af-grid">' +
    '<div class="field image-field af-span-2">' + '<div class="image-actions"><button type="button" class="image-action image-action-camera" id="take-asset-photo">ถ่ายรูปใหม่</button><button type="button" class="image-action" id="choose-asset-image">เลือกจากเครื่อง</button></div><input id="asset-image" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden /><input id="asset-camera" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden /><div id="asset-image-preview" class="asset-image-preview" tabindex="0"><span>วางรูปภาพด้วย Ctrl+V หรือเลือกรูป JPG, PNG, WebP ไม่เกิน 10 MB</span></div><small>เลือกรูปได้ 1–2 ภาพ · จัดเก็บแยกตามหมวดหมู่และเลขครุภัณฑ์</small></div>' +
    '</div></section>' +
    '</div><div class="modal-actions af-foot"><button type="button" class="button secondary" id="cancel-modal">ยกเลิก</button><button type="submit" class="button primary" id="save-asset">' + (editing ? 'บันทึกการแก้ไข' : 'บันทึกครุภัณฑ์') + '</button></div></form></section>';
  document.body.append(modal); renderIcons();
  const form = modal.querySelector('#asset-form'), imageInput = modal.querySelector('#asset-image'), cameraInput = modal.querySelector('#asset-camera');
  const editableOptionType = wrapper => wrapper.dataset.searchableSelect === 'assignee' ? 'assignees' : wrapper.dataset.optionType;
  const optionRecord = (wrapper, value) => {
    const type = editableOptionType(wrapper); if (!type) return null;
    const same = option => option.option_type === type && option.is_active !== false && (type === 'asset_categories' ? normalizeAssetCategory(option.value) === value : option.value === value);
    if (type === 'assignees') { const department = systemOptions.find(option => option.option_type === 'departments' && option.value === form.elements.department.value); return systemOptions.find(option => same(option) && department && String(option.department_id || '') === String(department.id)) || systemOptions.find(same) || null; }
    if (type === 'asset_types') { const parent = categoryOption(form.elements.category.value); return systemOptions.find(option => same(option) && parent && String(option.department_id || '') === String(parent.id)) || systemOptions.find(same) || null; }
    return systemOptions.find(same) || null;
  };
  const drawSearchResults = wrapper => {
    const select = wrapper.querySelector('select'), trigger = wrapper.querySelector('.searchable-select-trigger'), menu = wrapper.querySelector('.searchable-select-menu'), search = wrapper.querySelector('.searchable-select-search'), optionsBox = wrapper.querySelector('.searchable-select-options');
    const queryText = search.value.trim(), query = queryText.toLocaleLowerCase();
    const options = Array.from(select.options).slice(1).filter(option => option.textContent.toLocaleLowerCase().includes(query));
    const optionType = wrapper.dataset.optionType;
    const addButton = queryText && optionType && canManageSettings() && !options.length ? '<button type="button" class="searchable-select-add" data-add-search-option>เพิ่ม “' + escapeHtml(queryText) + '” ลงระบบ</button>' : '';
    const editable = canManageSettings() && editableOptionType(wrapper);
    optionsBox.innerHTML = (options.map(option => { const pick = '<button type="button" role="option" aria-selected="' + (option.value === select.value) + '" data-value="' + escapeHtml(option.value) + '">' + escapeHtml(option.textContent) + '</button>'; return editable && optionRecord(wrapper, option.value) ? '<div class="ss-row">' + pick + '<button type="button" class="ss-edit" data-edit-value="' + escapeHtml(option.value) + '" title="แก้ไขชื่อ" aria-label="แก้ไขชื่อ ' + escapeHtml(option.textContent) + '">' + icon('pencil', 13) + '</button></div>' : pick; }).join('') || '<span class="searchable-select-empty">ไม่พบรายการ</span>') + addButton;
  };
  const refreshSearchableSelect = (wrapper, resetSearch = true) => {
    const select = wrapper.querySelector('select'), trigger = wrapper.querySelector('.searchable-select-trigger'), search = wrapper.querySelector('.searchable-select-search');
    const selected = select.selectedOptions[0];
    trigger.disabled = select.disabled;
    trigger.querySelector('span').textContent = selected?.value ? selected.textContent : (select.options[0]?.textContent || 'เลือก');
    if (resetSearch) search.value = '';
    drawSearchResults(wrapper);
  };
  const refreshAllSearchableSelects = () => modal.querySelectorAll('.searchable-select').forEach(refreshSearchableSelect);
  modal.querySelectorAll('.searchable-select').forEach(wrapper => {
    const select = wrapper.querySelector('select'), trigger = wrapper.querySelector('.searchable-select-trigger'), menu = wrapper.querySelector('.searchable-select-menu'), search = wrapper.querySelector('.searchable-select-search'), optionsBox = wrapper.querySelector('.searchable-select-options');
    refreshSearchableSelect(wrapper);
    trigger.addEventListener('click', () => { modal.querySelectorAll('.searchable-select-menu').forEach(other => { if (other !== menu) { other.hidden = true; other.parentElement.querySelector('.searchable-select-trigger').setAttribute('aria-expanded', 'false'); } }); menu.hidden = !menu.hidden; trigger.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) { refreshSearchableSelect(wrapper); search.focus(); } });
    search.addEventListener('input', () => drawSearchResults(wrapper));
    optionsBox.addEventListener('click', async event => {
      const editButton = event.target.closest('[data-edit-value]');
      if (editButton) {
        event.stopPropagation(); // the row is re-rendered, so the modal's outside-click check must not see this click
        const oldValue = editButton.dataset.editValue, record = optionRecord(wrapper, oldValue), row = editButton.closest('.ss-row');
        if (!record || !row) return;
        row.innerHTML = '<div class="ss-edit-form"><input type="text" maxlength="100" value="' + escapeHtml(oldValue) + '" aria-label="ชื่อใหม่" /><button type="button" class="ss-save" title="บันทึก" aria-label="บันทึก">' + icon('check', 14) + '</button><button type="button" class="ss-cancel" title="ยกเลิก" aria-label="ยกเลิก">' + icon('x', 14) + '</button></div>';
        renderIcons();
        const input = row.querySelector('input'); input.focus(); input.select();
        const save = async () => {
          const next = input.value.trim().replace(/\s+/g, ' ');
          if (!next || next === oldValue) { drawSearchResults(wrapper); return; }
          const display = record.option_type === 'asset_categories' ? normalizeAssetCategory(next) : next;
          const storeValue = record.option_type === 'asset_categories' && /^ครุภัณฑ์/.test(record.value) ? `ครุภัณฑ์${display}` : next;
          if (!await editSystemOption(record.id, storeValue, record.assignee_type, { keepCurrentView: true })) { input.focus(); return; }
          const option = [...select.options].find(item => item.value === oldValue);
          if (option) { option.value = display; option.textContent = display; }
          if (select.value === oldValue || (option && option.selected)) select.value = display;
          refreshSearchableSelect(wrapper, false);
        };
        row.querySelector('.ss-save').addEventListener('click', event => { event.stopPropagation(); save(); });
        row.querySelector('.ss-cancel').addEventListener('click', event => { event.stopPropagation(); drawSearchResults(wrapper); });
        input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); save(); } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); drawSearchResults(wrapper); } });
        return;
      }
      if (event.target.closest('.ss-edit-form')) { event.stopPropagation(); return; }
      const addButton = event.target.closest('[data-add-search-option]');
      if (addButton) {
        const optionType = wrapper.dataset.optionType, query = search.value.trim();
        if (!query || !optionType) return;
        addButton.disabled = true;
        const parentId = optionType === 'asset_types' ? categoryOption(form.elements.category.value)?.id || null : null;
        const saved = await addSystemOption(optionType, query, parentId, '', { keepCurrentView: true });
        if (!saved) { addButton.disabled = false; return; }
        const placeholder = select.options[0]?.textContent || 'เลือก';
        const values = optionType === 'asset_categories' ? assetCategories : optionType === 'asset_statuses' ? catalogs.asset_statuses : optionType === 'asset_types' ? categoryAssetTypes(form.elements.category.value) : catalogs[optionType];
        const selectedValue = optionType === 'asset_categories' ? normalizeAssetCategory(saved.value) : saved.value;
        select.innerHTML = selectOptions([...new Set([...(values || []), selectedValue])], placeholder);
        select.value = selectedValue;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        refreshSearchableSelect(wrapper);
        menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); trigger.focus();
        return;
      }
      const optionButton = event.target.closest('[data-value]'); if (!optionButton) return; select.value = optionButton.dataset.value; select.dispatchEvent(new Event('change', { bubbles: true })); refreshSearchableSelect(wrapper); menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); trigger.focus();
    });
    select.addEventListener('change', () => refreshSearchableSelect(wrapper));
  });
  modal.addEventListener('click', event => { if (!event.target.closest('.searchable-select')) modal.querySelectorAll('.searchable-select-menu').forEach(menu => { menu.hidden = true; menu.parentElement.querySelector('.searchable-select-trigger').setAttribute('aria-expanded', 'false'); }); });
  let departmentAssignees = [];
  const renderAssigneeOptions = (preserveSelection = false) => {
    const select = form.elements.assignee;
    const previous = preserveSelection ? select.value : '';
    const matches = departmentAssignees;
    select.innerHTML = selectOptions(matches.map(option => option.value), departmentAssignees.length ? 'เลือกผู้รับผิดชอบ' : 'ไม่พบรายชื่อในหน่วยงานนี้');
    select.disabled = !departmentAssignees.length;
    if (previous && matches.some(option => option.value === previous)) select.value = previous;
    refreshSearchableSelect(select.closest('.searchable-select'));
    const hint = form.querySelector('.assignee-picker-hint');
    hint.textContent = departmentAssignees.length ? `พบ ${departmentAssignees.length} รายชื่อในหน่วยงานนี้` : 'ยังไม่มีรายชื่อผู้รับผิดชอบในหน่วยงานนี้';
  };
  const updateAssigneeOptions = () => {
    const department = systemOptions.find(option => option.option_type === 'departments' && option.value === form.elements.department.value);
    departmentAssignees = systemOptions.filter(option => option.option_type === 'assignees' && option.is_active !== false && department && String(option.department_id || '') === String(department.id));
    renderAssigneeOptions();
  };
  form.elements.department.addEventListener('change', updateAssigneeOptions);
  const updateAssetTypeOptions = () => {
    const select = form.elements.asset_type, previous = select.value, category = form.elements.category.value;
    const types = categoryAssetTypes(category);
    select.innerHTML = selectOptions(types, !category ? 'เลือกหมวดหมู่ก่อน' : types.length ? 'เลือกประเภทอุปกรณ์' : 'ยังไม่มีประเภทในหมวดนี้');
    select.disabled = !category || (!types.length && !canManageSettings());
    if (previous && types.includes(previous)) select.value = previous;
    refreshSearchableSelect(select.closest('.searchable-select'));
    select.dispatchEvent(new Event('change'));
    const hint = form.querySelector('.asset-type-hint');
    hint.textContent = !category ? 'ประเภทอุปกรณ์จะแสดงตามหมวดหมู่ที่เลือก' : types.length ? `${types.length} ประเภทในหมวดนี้` : canManageSettings() ? 'ยังไม่มีประเภท · พิมพ์ค้นหาแล้วกด “เพิ่มลงระบบ” ได้' : 'ยังไม่มีประเภทในหมวดนี้ · ติดต่อผู้ดูแลระบบ';
  };
  form.elements.category.addEventListener('change', updateAssetTypeOptions);
  const preview = modal.querySelector('#asset-image-preview'), saveButton = modal.querySelector('#save-asset');
  const selectedImages = [null, null];
  const previewUrls = new Map();
  const chooseImage = modal.querySelector('#choose-asset-image'), takePhoto = modal.querySelector('#take-asset-photo');
  chooseImage.onclick = () => imageInput.click(); takePhoto.onclick = () => cameraInput.click();
  const renderImagePreview = () => {
    preview.innerHTML = selectedImages.map((file, index) => {
      if (!file) return '';
      if (!previewUrls.has(file)) previewUrls.set(file, URL.createObjectURL(file));
      return '<div class="asset-image-item"><img alt="ภาพครุภัณฑ์ ' + (index + 1) + '" src="' + previewUrls.get(file) + '" /><button type="button" class="asset-image-remove" data-remove-image="' + index + '" aria-label="นำภาพออก">×</button></div>';
    }).join('') || '<span>วางรูปภาพด้วย Ctrl+V หรือเลือกรูป JPG, PNG, WebP ไม่เกิน 10 MB</span>';
  };
  const setImage = file => {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { toast('กรุณาเลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB', true); return; }
    const emptySlot = selectedImages.findIndex(image => !image);
    if (emptySlot < 0) { toast('เพิ่มภาพได้สูงสุด 2 ภาพ · กด × บนภาพเพื่อเปลี่ยน', true); return; }
    selectedImages[emptySlot] = file; renderImagePreview();
  };
  imageInput.addEventListener('change', () => { Array.from(imageInput.files || []).forEach(setImage); imageInput.value = ''; });
  cameraInput.addEventListener('change', () => setImage(cameraInput.files?.[0]));
  preview.addEventListener('click', event => { const remove = event.target.closest('[data-remove-image]'); if (!remove) return; const index = Number(remove.dataset.removeImage), file = selectedImages[index]; selectedImages[index] = null; if (file && previewUrls.has(file)) { URL.revokeObjectURL(previewUrls.get(file)); previewUrls.delete(file); } renderImagePreview(); });
  modal.addEventListener('paste', event => { const imageItem = Array.from(event.clipboardData?.items || []).find(item => item.type.startsWith('image/')); const file = imageItem?.getAsFile(); if (file) { event.preventDefault(); setImage(file); } });
  const printerBox = modal.querySelector('#printer-supplies');
  const updatePrinterFields = () => {
    const isPrinter = isPrinterType(form.elements.asset_type.value);
    printerBox.hidden = !isPrinter; printerBox.disabled = !isPrinter;
    const noDrum = form.elements.no_drum.checked;
    form.elements.ink_model.required = isPrinter;
    form.elements.drum_model.required = isPrinter && !noDrum; form.elements.drum_model.disabled = noDrum;
    if (noDrum) form.elements.drum_model.value = '';
  };
  form.elements.asset_type.addEventListener('change', updatePrinterFields);
  form.elements.no_drum.addEventListener('change', updatePrinterFields);
  const updateUsedFor = () => {
    const received = form.elements.received_date.value, hint = 'คำนวณจากวันที่ได้รับ';
    modal.querySelector('#asset-age-years').textContent = ageYearsText(received) || hint;
    modal.querySelector('#asset-used-for').textContent = usedForText(received) || hint;
  };
  form.elements.received_date.addEventListener('input', updateUsedFor);
  form.elements.received_date.addEventListener('change', () => { form.elements.fiscal_year.value = thaiFiscalYear(form.elements.received_date.value); });
  const existingImages = editing ? (Array.isArray(existing.image_paths) && existing.image_paths.length ? existing.image_paths : existing.image_path ? [existing.image_path] : []) : [];
  if (editing) {
    const setSelect = (name, value) => {
      const select = form.elements[name]; if (!select || !value) return;
      if (![...select.options].some(o => o.value === value)) select.add(new Option(value, value));
      select.disabled = false; select.value = value; select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    ['asset_code', 'name', 'serial_number', 'gfmis_code', 'fiscal_year', 'received_date'].forEach(name => { const v = name === 'received_date' ? (existing.received_date || existing.purchase_date || '') : existing[name]; if (v != null && form.elements[name]) form.elements[name].value = String(v).slice(0, name === 'received_date' ? 10 : undefined); });
    if (existing.fiscal_year) form.elements.fiscal_year.value = existing.fiscal_year;
    setSelect('category', normalizeAssetCategory(existing.category));
    setSelect('asset_type', existing.asset_type); setSelect('status', existing.status);
    setSelect('department', existing.department);
    if (existing.assignee) { const sel = form.elements.assignee; if (![...sel.options].some(o => o.value === existing.assignee)) sel.add(new Option(existing.assignee, existing.assignee)); sel.disabled = false; sel.value = existing.assignee; refreshSearchableSelect(sel.closest('.searchable-select')); }
    setSelect('building', existing.building); setSelect('floor', existing.floor); setSelect('location', existing.location);
    if (existing.notes) form.elements.notes.value = existing.notes;
    if (existing.ink_model) form.elements.ink_model.value = existing.ink_model;
    if (existing.drum_model === 'ไม่มีดรัมแยก') form.elements.no_drum.checked = true; else if (existing.drum_model) form.elements.drum_model.value = existing.drum_model;
    updatePrinterFields();
    if (existingImages.length) { const note = document.createElement('small'); note.className = 'field-hint af-existing-images'; note.textContent = `มีภาพเดิม ${existingImages.length} ภาพ · ถ้าเพิ่มภาพใหม่ ภาพเดิมจะถูกแทนที่`; preview.parentElement.append(note); }
  }
  else if (isDepartmentScoped() && editableDepartments().length === 1) {
    form.elements.department.value = editableDepartments()[0];
    form.elements.department.dispatchEvent(new Event('change', { bubbles: true }));
  }
  updateUsedFor();
  const close = () => { for (const url of previewUrls.values()) URL.revokeObjectURL(url); previewUrls.clear(); modal.remove(); }; modal.querySelector('#close-modal').onclick = close; modal.querySelector('#cancel-modal').onclick = close;
  modal.onclick = event => { if (event.target === modal) close(); };
  form.onsubmit = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (!editing) {
      // A disabled ประเภทอุปกรณ์ with a หมวด picked means that หมวด has no types and this user cannot add one.
      const required = [['name', 'ชื่อผลิตภัณฑ์'], ['category', 'หมวดหมู่ครุภัณฑ์'], ['asset_type', 'ประเภทอุปกรณ์'], ['status', 'สถานะ']];
      const missing = required.filter(([field]) => !String(values[field] || '').trim() && !(field === 'asset_type' && values.category && form.elements.asset_type.disabled));
      if (missing.length) {
        toast('กรุณากรอก ' + missing.map(([, label]) => label).join(', '), true);
        const first = form.elements[missing[0][0]];
        const target = first.closest('.searchable-select')?.querySelector('.searchable-select-trigger') || first;
        target.scrollIntoView({ block: 'center' }); target.focus();
        return;
      }
    }
    const files = selectedImages.map((file, index) => file ? { file, index } : null).filter(Boolean);
    const record = { asset_code: String(values.asset_code || '').trim() || null, name: String(values.name || '').trim() || null, category: values.category || 'อื่น ๆ',
      received_date: values.received_date || null, purchase_date: values.received_date || null, fiscal_year: Number(values.fiscal_year) || null,
      location: String(values.location || '').trim() || null, department: String(values.department || '').trim() || null, floor: String(values.floor || '').trim() || null,
      building: String(values.building || '').trim() || null, assignee: String(values.assignee || '').trim() || null, status: values.status || 'พร้อมใช้งาน',
      brand: String(values.brand || '').trim() || null, serial_number: String(values.serial_number || '').trim() || null,
      asset_type: String(values.asset_type || '').trim() || null, ink_model: null, drum_model: null, notes: String(values.notes || '').trim() || null,
      image_path: editing ? (existingImages[0] || null) : null, image_paths: editing ? existingImages : [] };
    if (isPrinterType(record.asset_type)) {
      record.ink_model = String(values.ink_model || '').trim() || null;
      record.drum_model = values.no_drum ? 'ไม่มีดรัมแยก' : String(values.drum_model || '').trim() || null;
      if (!record.ink_model || !record.drum_model) { toast('เครื่องพิมพ์ต้องระบุข้อมูลหมึกและดรัม/ชุดสร้างภาพ', true); (record.ink_model ? form.elements.drum_model : form.elements.ink_model).focus(); return; }
    }
    // Only sent when the form has the field and there is something to set or clear.
    if (form.elements.gfmis_code) { const gfmis = String(values.gfmis_code || '').trim() || null; if (gfmis || existing?.gfmis_code) record.gfmis_code = gfmis; }
    if (!canEditDepartment(record.department)) return toast(DEPARTMENT_DENIED, true);
    const saveLabel = editing ? 'บันทึกการแก้ไข' : 'บันทึกครุภัณฑ์';
    saveButton.disabled = true; saveButton.textContent = 'กำลังบันทึก…';
    const uploadedPaths = [];
    if (supabase && session?.user && record.asset_code) {
      let dupQuery = supabase.from('it_assets').select('id').eq('asset_code', record.asset_code);
      if (editing) dupQuery = dupQuery.neq('id', existing.id);
      const { data: existingAsset, error: duplicateCheckError } = await dupQuery.maybeSingle();
      if (duplicateCheckError) { toast('ตรวจสอบเลขครุภัณฑ์ไม่สำเร็จ: ' + duplicateCheckError.message, true); saveButton.disabled = false; saveButton.textContent = saveLabel; return; }
      if (existingAsset) { toast('เลขครุภัณฑ์นี้มีในระบบแล้ว กรุณาตรวจสอบก่อนบันทึก', true); saveButton.disabled = false; saveButton.textContent = saveLabel; return; }
    }
    if (files.length && supabase && session?.user) {
      const categoryFolder = ({ 'คอมพิวเตอร์': 'computer', 'ไฟฟ้าและวิทยุ': 'electrical-radio', 'โฆษณาและเผยแพร่': 'advertising-media' })[record.category] || 'other';
      const assetPart = cleanPathPart(record.asset_code || '');
      const stableAssetPart = assetPart === 'item' ? 'asset-' + crypto.randomUUID() : assetPart;
      for (const { file, index } of files) {
        const productPart = cleanPathPart(record.name || 'equipment');
        const path = `${categoryFolder}/${stableAssetPart}-${productPart}-${index + 1}.img`;
        const { error: uploadError } = await supabase.storage.from('it-asset-images').upload(path, file, { contentType: file.type, upsert: true });
        if (uploadError) {
          toast(`อัปโหลดภาพไม่สำเร็จ (${file.name}): ${uploadError.message}`, true); saveButton.disabled = false; saveButton.textContent = saveLabel; return;
        }
        uploadedPaths[index] = path;
      }
      record.image_paths = uploadedPaths.filter(Boolean);
      record.image_path = record.image_paths[0] || null;
    }
    if (supabase && session?.user) {
      if (editing) {
        let { data, error } = await supabase.from('it_assets').update(record).eq('id', existing.id).select().single();
        if (isMissingPrinterColumnError(error)) ({ data, error } = await supabase.from('it_assets').update(withoutPrinterColumns(record)).eq('id', existing.id).select().single());
        if (error) { toast(saveErrorText(error), true); saveButton.disabled = false; saveButton.textContent = saveLabel; return; }
        const i = assets.findIndex(x => String(x.id) === String(existing.id)); if (i >= 0) assets[i] = data;
        close(); renderContent(); renderIcons(); toast('บันทึกการแก้ไขเรียบร้อย'); return;
      }
      let { data, error } = await supabase.from('it_assets').insert({ ...record, created_by: session.user.id }).select().single();
      if (isMissingPrinterColumnError(error)) {
        ({ data, error } = await supabase.from('it_assets').insert({ ...withoutPrinterColumns(record), created_by: session.user.id }).select().single());
        if (!error) toast('บันทึกแล้ว · ข้อมูลประเภท/หมึก/ดรัมเก็บไว้ในหมายเหตุชั่วคราว (ฐานข้อมูลยังไม่ได้อัปเดต)', true);
      }
      if (error) { toast(saveErrorText(error), true); saveButton.disabled = false; saveButton.textContent = saveLabel; return; }
      assets.unshift(data);
    } else if (editing) { const i = assets.findIndex(x => String(x.id) === String(existing.id)); if (i >= 0) assets[i] = { ...existing, ...record }; saveDemoAssets(); close(); renderContent(); renderIcons(); toast('บันทึกการแก้ไขเรียบร้อย'); return;
    } else { if (files.length) toast('โหมดตัวอย่างไม่สามารถจัดเก็บภาพถาวรได้', true); assets.unshift({ ...record, id: 'local-' + Date.now() }); }
    close(); renderContent(); renderIcons(); toast('เพิ่มครุภัณฑ์เรียบร้อย');
  };
}
const THAI_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
function thaiLongDate(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value || '';
  const [, y, mo, d] = m.map(Number);
  return `${d} ${THAI_MONTHS[mo - 1]} ${y + 543}`;
}
function assetImagePaths(a) { return Array.isArray(a.image_paths) && a.image_paths.length ? a.image_paths : a.image_path ? [a.image_path] : []; }
async function uploadAssetImages(asset, files) {
  const categoryFolder = ({ 'คอมพิวเตอร์': 'computer', 'ไฟฟ้าและวิทยุ': 'electrical-radio', 'โฆษณาและเผยแพร่': 'advertising-media' })[normalizeAssetCategory(asset.category)] || 'other';
  const assetPart = cleanPathPart(asset.asset_code || '');
  const stable = assetPart === 'item' ? 'asset-' + crypto.randomUUID() : assetPart;
  const stamp = Date.now().toString(36);
  const paths = [];
  for (const [index, file] of files.entries()) {
    const path = `${categoryFolder}/${stable}-${cleanPathPart(asset.name || 'equipment')}-${stamp}-${index + 1}.img`;
    const { error } = await supabase.storage.from('it-asset-images').upload(path, file, { contentType: file.type, upsert: true });
    if (error) throw new Error(`อัปโหลดภาพไม่สำเร็จ (${file.name}): ${error.message}`);
    paths.push(path);
  }
  return paths;
}
function openPhotoViewer(srcs, start = 0) {
  let i = Math.max(0, start);
  const box = document.createElement('div'); box.className = 'pv-overlay'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'ดูภาพขนาดเต็ม');
  const multi = srcs.length > 1;
  box.innerHTML = `<img class="pv-img" alt="ภาพครุภัณฑ์ขนาดเต็ม" /><button type="button" class="pv-btn pv-close" aria-label="ปิด">${icon('x', 22)}</button>${multi ? `<button type="button" class="pv-btn pv-prev" aria-label="ภาพก่อนหน้า">${icon('chevron-left', 26)}</button><button type="button" class="pv-btn pv-next" aria-label="ภาพถัดไป">${icon('chevron-right', 26)}</button><span class="pv-count"></span>` : ''}`;
  const img = box.querySelector('.pv-img'), count = box.querySelector('.pv-count');
  const show = () => { img.src = srcs[i]; if (count) count.textContent = `${i + 1} / ${srcs.length}`; };
  const step = d => { i = (i + d + srcs.length) % srcs.length; show(); };
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (multi && e.key === 'ArrowLeft') step(-1); else if (multi && e.key === 'ArrowRight') step(1); };
  box.addEventListener('click', e => { if (e.target.closest('.pv-prev')) return step(-1); if (e.target.closest('.pv-next')) return step(1); if (e.target === img) return; close(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(box); renderIcons(); show();
}
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function thaiDateTime(value) {
  const d = value ? new Date(value) : null; if (!d || isNaN(d)) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${Number(parts.day)} ${THAI_SHORT_MONTHS[Number(parts.month) - 1]} ${Number(parts.year) + 543}`, time: `เวลา ${parts.hour}:${parts.minute} น.` };
}
function assetAudit(a) {
  const created = thaiDateTime(a.created_at), updated = thaiDateTime(a.updated_at);
  const createdBy = a.created_by_name || (a.created_by ? 'ไม่ทราบชื่อ' : '—');
  const wasUpdated = a.updated_at && a.created_at && Math.abs(new Date(a.updated_at) - new Date(a.created_at)) > 60000;
  const updatedBy = wasUpdated ? (a.updated_by_name || 'ไม่ทราบชื่อ') : '';
  return { created, updated: wasUpdated ? updated : null, createdBy, updatedBy };
}
function assetAuditHtml(a) {
  const { created, updated, createdBy, updatedBy } = assetAudit(a);
  if (!created) return '';
  const initial = n => n === 'ไม่ทราบชื่อ' ? '?' : escapeHtml((n || '?').replace(/^(นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().replace(/^[เแโใไ]/, '').charAt(0) || '?');
  const card = (cls, ic, title, name, t, empty) => `<div class="axa-card ${cls}"><div class="axa-card-top">${icon(ic, 15)} ${title}</div>${t ? `<div class="axa-who"><i>${initial(name)}</i><div><b>${escapeHtml(name)}</b><small>${t.date} ${t.time}</small></div></div>` : `<div class="axa-empty">${empty}</div>`}</div>`;
  return `<div class="axa-sec"><h3>${icon('clock', 15)} ประวัติการบันทึกข้อมูล</h3><div class="axa-cards">${card('is-new', 'file-plus-2', 'ลงข้อมูลครั้งแรก', createdBy, created)}${card('is-upd', 'history', 'อัปเดตล่าสุด', updatedBy, updated, 'ยังไม่มีการอัปเดต')}</div></div>`;
}
const HISTORY_FIELD_LABELS = { asset_code: 'เลขครุภัณฑ์', name: 'ชื่อผลิตภัณฑ์', category: 'หมวดหมู่', asset_type: 'ประเภทอุปกรณ์', serial_number: 'S/N', gfmis_code: 'เลข GFMIS', brand: 'ยี่ห้อ/รุ่น', fiscal_year: 'ปีงบประมาณ', received_date: 'วันที่ได้รับ', useful_life_years: 'อายุการใช้งาน (ปี)', purchase_date: 'วันที่จัดซื้อ', department: 'หน่วยงาน', assignee: 'ผู้รับผิดชอบ', building: 'อาคาร', floor: 'ชั้น', location: 'สถานที่', status: 'สถานะ', notes: 'หมายเหตุ', ink_model: 'หมึก', drum_model: 'ดรัม', image_paths: 'รูปภาพ' };
const HISTORY_SKIP = new Set(['id', 'image_path', 'status_option_type', 'price']);
function historyValue(field, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (field === 'received_date' || field === 'purchase_date') return thaiLongDate(v);
  return String(v);
}
function historyChanges(h) {
  if (h.action === 'insert') return [{ text: 'ลงข้อมูลครั้งแรก' }];
  if (h.action === 'delete') return [{ text: 'ลบรายการ' }];
  if (h.action === 'move') { const c = h.changes || {}; return [...Object.entries(c.fields || {}).map(([k, v]) => ({ label: HISTORY_FIELD_LABELS[k] || k, from: historyValue(k, v?.old), to: historyValue(k, v?.new) })), ...(c.moved_on ? [{ label: 'วันที่ย้าย', text: thaiLongDate(c.moved_on), ico: 'calendar-days' }] : []), ...(c.reason ? [{ label: 'เหตุผล', text: c.reason, ico: 'message-square-text' }] : [])]; }
  if (h.action === 'alloc_edit') { const c = h.changes || {}; return [...Object.entries(c.fields || {}).map(([k, v]) => ({ label: k === 'from_department' ? 'หน่วยงานที่จัดสรร' : HISTORY_FIELD_LABELS[k] || k, from: historyValue(k, v?.old), to: historyValue(k, v?.new) })), ...(c.no ? [{ label: 'เลขที่', text: c.no, ico: 'hash' }] : [])]; }
  if (['allocate', 'alloc_return', 'borrow', 'borrow_return'].includes(h.action)) {
    const c = h.changes || {}; const out = h.action === 'allocate' || h.action === 'borrow';
    const who = [c.person, c.to].filter(Boolean).join(' · ');
    return [
      ...(who ? [{ label: { allocate: 'จัดสรรให้', alloc_return: 'คืนเข้าหน่วยงาน', borrow: 'ผู้ยืม', borrow_return: 'ผู้คืน' }[h.action], text: who, ico: 'user-round' }] : []),
      ...Object.entries(c.fields || {}).map(([k, v]) => ({ label: HISTORY_FIELD_LABELS[k] || k, from: historyValue(k, v?.old), to: historyValue(k, v?.new) })),
      ...(c.no ? [{ label: 'เลขที่', text: c.no, ico: 'hash' }] : []),
      ...(c.on ? [{ label: out ? (h.action === 'borrow' ? 'วันที่ยืม' : 'วันที่จัดสรร') : 'วันที่รับคืน', text: thaiLongDate(c.on), ico: 'calendar-days' }] : []),
      ...(c.due ? [{ label: 'กำหนดคืน', text: thaiLongDate(c.due), ico: 'calendar-clock' }] : []),
      ...(c.cond ? [{ label: 'สภาพ', text: c.cond, ico: 'clipboard-check' }] : []),
      ...(c.note ? [{ label: h.action === 'borrow' ? 'วัตถุประสงค์' : 'หมายเหตุ', text: c.note, ico: 'message-square-text' }] : []),
    ];
  }
  if (h.action === 'inspect') { const c = h.changes || {}; const checks = Object.entries(c.checks || {}).filter(([, v]) => v).map(([k]) => INSPECT_CHECKS[k] || k); return [{ label: 'ผลตรวจ', text: c.result || '—' }, ...(checks.length ? [{ label: 'รายการที่ผ่าน', items: checks }] : []), ...(c.note ? [{ label: 'หมายเหตุ', text: c.note, ico: 'message-square-text' }] : [])]; }
  return Object.entries(h.changes || {}).filter(([k]) => !HISTORY_SKIP.has(k)).map(([k, c]) => k === 'image_paths' ? { label: 'รูปภาพ', text: 'อัปเดตรูปภาพ' } : { label: HISTORY_FIELD_LABELS[k] || k, from: historyValue(k, c.old), to: historyValue(k, c.new) });
}
function historyChangeHtml(c) {
  if (c.items) return `<div class="axh-chg axh-list"><b>${escapeHtml(c.label)}</b><ul>${c.items.map(t => `<li>${icon('check', 13)}<span>${escapeHtml(t)}</span></li>`).join('')}</ul></div>`;
  if (c.ico) return `<span class="axh-chg axh-note">${icon(c.ico, 13)}<b>${escapeHtml(c.label)}</b> ${escapeHtml(c.text)}</span>`;
  if (!c.from) return `<span class="axh-chg">${c.label ? `<b>${escapeHtml(c.label)}</b> ` : ''}${escapeHtml(c.text)}</span>`;
  return `<span class="axh-chg"><b>${escapeHtml(c.label)}</b> <s>${escapeHtml(c.from)}</s> ${icon('arrow-right', 12)} <ins>${escapeHtml(c.to)}</ins></span>`;
}
const HISTORY_ACTIONS = { inspect: ['ตรวจสอบ', 'is-chk', 'clipboard-check'], move: ['ย้ายที่ตั้ง', 'is-mov', 'truck'], insert: ['เพิ่มข้อมูล', 'is-new', 'file-plus-2'], update: ['แก้ไข', 'is-upd', 'pencil'], delete: ['ลบ', 'is-del', 'trash-2'], allocate: ['จัดสรร', 'is-mov', 'arrow-right-left'], alloc_return: ['รับคืนจัดสรร', 'is-new', 'undo-2'], borrow: ['ยืม', 'is-mov', 'arrow-left-right'], borrow_return: ['คืนของยืม', 'is-new', 'undo-2'], alloc_edit: ['แก้ไขการจัดสรร', 'is-upd', 'pencil'] };
const HISTORY_VARIANT = (() => { const v = new URLSearchParams(location.search).get('hx'); return ['a', 'b', 'c'].includes(v) ? v : 'a'; })();
function historySummaryChips(list) {
  return list.map(c => `<span class="axh-chip">${escapeHtml(c.label ? (c.label === 'ผลตรวจ' ? `ผลตรวจ: ${c.text}` : c.label) : c.text)}</span>`).join('');
}
function assetHistoryHtml(rows, filteredView = false, expandAll = false) {
  const list = rows.filter(h => historyChanges(h).length);
  const v = HISTORY_VARIANT;
  const canToggle = h => { const c = historyChanges(h); return c.length > 1 || c.some(x => x.items || x.from); };
  const anyToggle = list.some(canToggle);
  const allBtn = anyToggle ? `<button type="button" class="axh-all ${v === 'c' ? 'is-switch' : ''} ${expandAll ? 'is-on' : ''}" data-axh-all aria-pressed="${expandAll}">${v === 'c' ? '<i class="axh-sw"><i></i></i>' : icon(expandAll ? 'chevrons-down-up' : 'chevrons-up-down', 15)}<span>${v === 'c' ? 'แสดงรายละเอียดทั้งหมด' : expandAll ? 'ย่อทั้งหมด' : 'แสดงรายละเอียดทั้งหมด'}</span></button>` : '';
  const title = `<div class="axh-headrow"><h3>${icon('list-checks', 15)} ${filteredView ? 'ประวัติในช่วงที่เลือก' : 'ประวัติการแก้ไขทั้งหมด'} <small>${list.length} ครั้ง</small></h3>${allBtn}</div>`;
  if (!list.length) return `<div class="axh-sec">${title}<div class="axh-empty">${filteredView ? 'ไม่มีประวัติในช่วงที่เลือก' : 'ยังไม่มีประวัติการแก้ไข (เริ่มเก็บตั้งแต่ 17 ธ.ค. 2569)'}</div></div>`;
  const when = h => thaiDateTime(h.changed_at);
  const act = h => HISTORY_ACTIONS[h.action] || HISTORY_ACTIONS.update;
  const open = h => expandAll || !canToggle(h);
  const full = h => `<div class="axh-chgs">${historyChanges(h).map(historyChangeHtml).join('')}</div>`;
  if (v === 'c') {
    return `<div class="axh-sec axh-v-c">${title}<div class="axh-wrap axh-tl">${list.map(h => { const t = canToggle(h); return `<article class="axh-card axh-row ${open(h) ? 'is-open' : ''} ${t ? 'can-toggle' : ''}" ${t ? 'data-axh-row tabindex="0" role="button" aria-expanded="' + open(h) + '"' : ''}><i class="axh-dot ${act(h)[1]}">${icon(act(h)[2], 13)}</i><div class="axh-card-main"><div class="axh-card-top"><b>${when(h).date}</b><small>${when(h).time}</small><span class="axh-by">${icon('user-round', 13)} ${escapeHtml(h.changed_by_name || 'ไม่ทราบชื่อ')}</span><span class="axh-act ${act(h)[1]}">${act(h)[0]}</span>${t ? `<i class="axh-chev">${icon('chevron-down', 16)}</i>` : ''}</div><div class="axh-sum">${historySummaryChips(historyChanges(h))}</div><div class="axh-detail">${full(h)}</div></div></article>`; }).join('')}</div></div>`;
  }
  const detailCell = h => {
    const ch = historyChanges(h); const t = canToggle(h);
    if (v === 'a') return `<div class="axh-sum">${historySummaryChips(ch)}</div><div class="axh-detail">${full(h)}</div>`;
    const more = ch.length - 1;
    return `<div class="axh-sum"><div class="axh-chgs">${historyChangeHtml(ch[0].items ? { label: ch[0].label, text: ch[0].items.length + ' รายการ' } : ch[0])}</div>${t ? `<button type="button" class="axh-more" data-axh-row>${icon('plus', 13)} ${more > 0 ? `ดูอีก ${more} รายการ` : 'ดูรายละเอียด'}</button>` : ''}</div><div class="axh-detail">${full(h)}${t ? `<button type="button" class="axh-more is-less" data-axh-row>${icon('minus', 13)} ย่อ</button>` : ''}</div>`;
  };
  const toggleCell = h => v === 'a' ? `<td class="axh-tg">${canToggle(h) ? `<button type="button" class="axh-tg-btn" data-axh-row aria-label="แสดง/ซ่อนรายละเอียด" title="แสดง/ซ่อนรายละเอียด">${icon('chevron-down', 16)}</button>` : ''}</td>` : '';
  return `<div class="axh-sec axh-v-${v}">${title}<div class="axh-wrap"><table class="axh-table"><thead><tr><th>วันที่ · เวลา</th><th>ผู้บันทึก</th><th>การดำเนินการ</th><th>รายละเอียด</th>${v === 'a' ? '<th class="axh-tg"></th>' : ''}</tr></thead><tbody>${list.map(h => `<tr class="axh-row ${open(h) ? 'is-open' : ''}"><td><b>${when(h).date}</b><small>${when(h).time}</small></td><td>${escapeHtml(h.changed_by_name || 'ไม่ทราบชื่อ')}</td><td><span class="axh-act ${act(h)[1]}">${act(h)[0]}</span></td><td>${detailCell(h)}</td>${toggleCell(h)}</tr>`).join('')}</tbody></table></div></div>`;
}
const demoHistory = a => [
  { action: 'update', changed_at: '2026-12-17T08:01:00Z', changed_by_name: 'นายอภิสิทธิ์ สุทธิศาล', changes: { status: { old: 'กำลังใช้งาน', new: 'รอซ่อม' }, notes: { old: null, new: 'จอแสดงผลกะพริบ' } } },
  { action: 'update', changed_at: '2026-12-16T03:20:00Z', changed_by_name: 'เจ้าหน้าที่ไอที ตัวอย่าง', changes: { image_paths: { old: [], new: ['x.jpg'] } } },
  { action: 'update', changed_at: '2026-12-02T07:45:00Z', changed_by_name: 'เจ้าหน้าที่ไอที ตัวอย่าง', changes: { location: { old: 'ห้องธุรการ', new: a.location || 'ห้องงานเทคโนโลยีสารสนเทศ' }, floor: { old: 'ชั้น 1', new: a.floor || 'ชั้น 3' } } },
  { action: 'insert', changed_at: '2025-07-07T02:12:00Z', changed_by_name: 'นายอภิสิทธิ์ สุทธิศาล', changes: {} },
];
const THAI_FULL_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
function historyPeriod(value) { // Bangkok month + Thai fiscal year (1 ต.ค. – 30 ก.ย.)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', year: 'numeric', month: 'numeric' }).formatToParts(new Date(value)).map(x => [x.type, x.value]));
  const y = Number(p.year) + 543, m = Number(p.month) - 1;
  return { month: `${y}-${String(m + 1).padStart(2, '0')}`, monthLabel: `${THAI_FULL_MONTHS[m]} ${y}`, fy: String(m >= 9 ? y + 1 : y) };
}
function historyFilterHtml(rows, f) {
  const list = rows.filter(h => historyChanges(h).length && h.changed_at).map(h => historyPeriod(h.changed_at));
  const fys = [...new Set(list.map(p => p.fy))].sort((x, y) => y - x);
  const months = [...new Map(list.filter(p => !f.fy || p.fy === f.fy).map(p => [p.month, p.monthLabel])).entries()].sort((x, y) => y[0].localeCompare(x[0]));
  const opt = (v, l, cur) => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(l)}</option>`;
  return `<div class="axh-filters"><label class="axh-f"><span>ปีงบประมาณ</span><select data-axh-f="fy">${opt('', 'ทั้งหมด', f.fy)}${fys.map(y => opt(y, y, f.fy)).join('')}</select></label><label class="axh-f"><span>เดือน</span><select data-axh-f="month">${opt('', 'ทั้งหมด', f.month)}${months.map(([v, l]) => opt(v, l, f.month)).join('')}</select></label>${f.fy || f.month ? `<button type="button" class="axh-f-clear" data-axh-clear>${icon('x', 14)} ล้างตัวกรอง</button>` : ''}</div>`;
}
const HISTORY_COLUMNS = [{ label: 'วันที่ · เวลา', get: h => h.changed_at }, { label: 'ผู้บันทึก', get: h => h.changed_by_name || 'ไม่ทราบชื่อ' }, { label: 'การดำเนินการ', get: h => (HISTORY_ACTIONS[h.action] || HISTORY_ACTIONS.update)[0] }, { label: 'รายละเอียด', get: h => historyChanges(h).map(c => c.label || c.text).join(' ') }, null];
function openAssetHistoryPopup(a, rows) {
  const pop = document.createElement('div'); pop.className = 'modal-backdrop axh-backdrop';
  const f = { fy: '', month: '', all: false };
  const filtered = () => rows.filter(h => { if (!f.fy && !f.month) return true; if (!h.changed_at) return false; const p = historyPeriod(h.changed_at); return (!f.fy || p.fy === f.fy) && (!f.month || p.month === f.month); });
  const sorter = columnSort(); // เรียงลำดับที่หัวคอลัมน์
  const bodyHtml = () => { const list = sorter.rows(HISTORY_COLUMNS, filtered()); return historyFilterHtml(rows, f) + assetHistoryHtml(list, Boolean(f.fy || f.month), f.all); };
  const mountSort = () => sorter.mount({ table: pop.querySelector('.axh-table'), onChange: () => repaint() });
  pop.innerHTML = `<section class="asset-modal af axh-pop" role="dialog" aria-modal="true" aria-labelledby="axh-title"><header class="af-head axd-head"><div class="af-head-icon">${icon('history', 22)}</div><div class="axd-head-text"><h2 id="axh-title">ประวัติการบันทึกข้อมูล</h2><p>${escapeHtml(a.name || '—')} · ${escapeHtml(a.asset_code || '—')}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">${icon('x', 18)}</button></header><div class="af-body">${bodyHtml()}</div><div class="modal-actions af-foot"><button type="button" class="button secondary" data-close>ปิด</button></div></section>`;
  document.body.appendChild(pop); mountSort(); renderIcons();
  const body = pop.querySelector('.af-body');
  const repaint = focusKey => { body.innerHTML = bodyHtml(); mountSort(); renderIcons(); if (focusKey) body.querySelector(`[data-axh-f="${focusKey}"]`)?.focus(); };
  body.addEventListener('change', e => { const k = e.target.dataset?.axhF; if (!k) return; f[k] = e.target.value; if (k === 'fy' && f.fy && f.month) { const [y, m] = f.month.split('-').map(Number); if (String(m >= 10 ? y + 1 : y) !== f.fy) f.month = ''; } repaint(k); });
  body.addEventListener('click', e => {
    if (e.target.closest('[data-axh-clear]')) { f.fy = ''; f.month = ''; repaint(); return; }
    if (e.target.closest('[data-axh-all]')) { f.all = !f.all; repaint(); return; }
    const t = e.target.closest('[data-axh-row]'); if (!t) return;
    const row = t.closest('.axh-row'); const on = row.classList.toggle('is-open'); if (row.hasAttribute('aria-expanded')) row.setAttribute('aria-expanded', on);
  });
  body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.axh-card[data-axh-row]')) { e.preventDefault(); e.target.click(); } });
  const close = () => pop.remove();
  pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('[data-close]')) close(); });
  const onKey = e => { if (e.key === 'Escape' && !document.querySelector('.ps-pop')) { e.stopImmediatePropagation(); close(); document.removeEventListener('keydown', onKey, true); } };
  document.addEventListener('keydown', onKey, true);
}
async function fetchAssetHistory(a) {
  if (!supabase) return [...(demoInspections[a.id] || []), ...demoHistory(a)];
  const { data, error } = await supabase.from('it_asset_history').select('action,changes,changed_by_name,changed_at').eq('asset_id', a.id).order('changed_at', { ascending: false }).limit(200);
  if (error) throw error;
  return data || [];
}
async function openAssetHistoryFor(a) {
  try { openAssetHistoryPopup(a, await fetchAssetHistory(a)); }
  catch (err) { toast('โหลดประวัติไม่สำเร็จ: ' + (err.message || ''), true); }
}
async function loadAssetHistory(a, box, modal) {
  if (!box) return;
  let rows;
  try { rows = await fetchAssetHistory(a); } catch { box.innerHTML = ''; return; }
  const count = rows.filter(h => historyChanges(h).length).length;
  const last = rows.find(h => h.action === 'inspect');
  const lastHtml = last ? (() => { const t = thaiDateTime(last.changed_at); const r = last.changes?.result || '—'; return `<div class="ins-last ${inspectTone(r)}">${icon('clipboard-check', 16)}<span>ตรวจสอบล่าสุด <b>${t.date} · ${t.time}</b> โดย ${escapeHtml(last.changed_by_name || 'ไม่ทราบชื่อ')}</span><em>${escapeHtml(r)}</em></div>`; })() : `<div class="ins-last is-none">${icon('clipboard-check', 16)}<span>ยังไม่เคยบันทึกการตรวจสอบ</span></div>`;
  box.innerHTML = lastHtml + `<button type="button" class="axh-open">${icon('list-checks', 16)} ดูประวัติการบันทึกและแก้ไขทั้งหมด <small>${count} ครั้ง</small>${icon('chevron-right', 16)}</button>`;
  renderIcons();
  const open = () => openAssetHistoryPopup(a, rows);
  box.querySelector('.axh-open').onclick = open;
  modal?.querySelectorAll('.axa-card').forEach(card => { card.classList.add('is-clickable'); card.title = 'คลิกเพื่อดูประวัติทั้งหมด'; card.onclick = open; });
}
const INSPECT_RESULTS = [['พร้อมใช้งาน', 'is-ok'], ['กำลังใช้งาน', 'is-ok'], ['จัดสรรแล้ว', 'is-ok'], ['เครื่องสำรอง', 'is-ok'], ['ชำรุด', 'is-bad'], ['ซ่อมบำรุง', 'is-warn'], ['รอแทงจำหน่าย', 'is-warn'], ['แทงจำหน่ายแล้ว', 'is-other']];
const INSPECT_OTHER = '__other__';
const INSPECT_CHECKS = { exterior: 'สภาพภายนอกปกติ', working: 'เปิดใช้งานได้', location: 'อยู่ตำแหน่งตามทะเบียน', label: 'ป้ายเลขครุภัณฑ์ครบ' };
const demoInspections = {};
function inspectTone(r) { return (INSPECT_RESULTS.find(([n]) => n === r) || [, 'is-other'])[1]; }
function inspectFormHtml(current) {
  const pick = INSPECT_RESULTS.some(([n]) => n === current) ? current : INSPECT_RESULTS[0][0];
  const results = `<div class="ins-results" role="radiogroup" aria-label="ผลการตรวจสอบ">${INSPECT_RESULTS.map(([r, tone]) => `<label class="ins-chip ${tone}"><input type="radio" name="ins-result" value="${escapeHtml(r)}" ${r === pick ? 'checked' : ''} /><span>${escapeHtml(r)}</span></label>`).join('')}<label class="ins-chip is-other is-add"><input type="radio" name="ins-result" value="${INSPECT_OTHER}" /><span>${icon('plus', 14)} เพิ่มผลตรวจเอง</span></label></div><input type="text" class="ins-other" maxlength="80" placeholder="พิมพ์ผลการตรวจสอบ เช่น ส่งคืนผู้ขาย" hidden />`;
  const checks = `<div class="ins-label">รายการตรวจ</div><div class="ins-checks">${Object.entries(INSPECT_CHECKS).map(([k, v]) => `<label><input type="checkbox" name="ins-check" value="${k}" checked /> ${escapeHtml(v)}</label>`).join('')}</div><div class="ins-add"><input type="text" class="ins-add-input" maxlength="80" placeholder="พิมพ์รายการตรวจเพิ่มเอง เช่น แบตเตอรี่เก็บไฟได้" /><button type="button" class="button secondary ins-add-btn">${icon('plus', 15)} เพิ่มรายการ</button></div>`;
  return `<div class="ins-label">ผลการตรวจสอบ <i>*</i></div>${results}${checks}<div class="ins-label">หมายเหตุการตรวจสอบ</div><textarea class="ins-note" rows="3" maxlength="2000" placeholder="เช่น หน้าจอมีรอยขีดข่วน, ย้ายไปห้อง 302 แล้ว"></textarea>`;
}
async function saveInspection(a, root) {
  const picked = root.querySelector('input[name="ins-result"]:checked')?.value;
  const otherText = root.querySelector('.ins-other')?.value.trim();
  const result = picked === INSPECT_OTHER ? otherText : picked;
  const note = root.querySelector('.ins-note').value.trim();
  const checks = Object.fromEntries([...root.querySelectorAll('input[name="ins-check"]')].map(c => [c.value.replace(/^custom:/, ''), c.checked]));
  if (!result) { toast(picked === INSPECT_OTHER ? 'กรุณาพิมพ์ผลการตรวจสอบ' : 'กรุณาเลือกผลการตรวจสอบ', true); root.querySelector('.ins-other:not([hidden])')?.focus(); return false; }
  if (!supabase) { (demoInspections[a.id] ||= []).unshift({ action: 'inspect', changed_at: new Date().toISOString(), changed_by_name: session?.user?.email || 'ผู้ใช้ตัวอย่าง', changes: { result, note, checks } }); toast('บันทึกการตรวจสอบเรียบร้อย'); return true; }
  const { error } = await supabase.rpc('record_asset_inspection', { p_asset_id: a.id, p_result: result, p_note: note || null, p_checks: checks });
  if (error) { toast(/record_asset_inspection|schema cache/.test(error.message) ? 'ยังไม่ได้รัน SQL สำหรับการตรวจสอบใน Supabase' : 'บันทึกไม่สำเร็จ: ' + error.message, true); return false; }
  toast('บันทึกการตรวจสอบเรียบร้อย'); return true;
}
function bindInspectForm(root) {
  const other = root.querySelector('.ins-other');
  const syncOther = () => { if (other) { other.hidden = root.querySelector('input[name="ins-result"]:checked')?.value !== INSPECT_OTHER; if (!other.hidden) other.focus(); } };
  root.querySelectorAll('input[name="ins-result"]').forEach(r => r.addEventListener('change', syncOther));
  const input = root.querySelector('.ins-add-input'), list = root.querySelector('.ins-checks');
  const add = () => {
    const text = input.value.trim(); if (!text) return input.focus();
    const known = [...list.querySelectorAll('label')].some(l => l.textContent.trim() === text);
    if (known) { toast('มีรายการนี้แล้ว', true); return; }
    const label = document.createElement('label'); label.className = 'is-custom';
    label.innerHTML = `<input type="checkbox" name="ins-check" value="custom:${escapeHtml(text)}" checked /> <span>${escapeHtml(text)}</span><button type="button" class="ins-del" aria-label="ลบรายการ ${escapeHtml(text)}">${icon('x', 13)}</button>`;
    list.appendChild(label); renderIcons(); input.value = ''; input.focus();
  };
  root.querySelector('.ins-add-btn')?.addEventListener('click', add);
  input?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  list?.addEventListener('click', e => { const del = e.target.closest('.ins-del'); if (del) { e.preventDefault(); del.closest('label').remove(); } });
}
function assigneesOfDepartment(dept) {
  const d = systemOptions.find(o => o.option_type === 'departments' && o.value === dept);
  return otherLast(systemOptions.filter(o => o.option_type === 'assignees' && o.is_active !== false && (!d || String(o.department_id || '') === String(d.id))).map(o => o.value));
}
// Searchable dropdowns of the move dialogs: type to filter; when nothing matches, add the typed value to the settings list and pick it.
// lead: fixed [value, label] choices shown above the list while the search box is empty.
const MOVE_OPTION_TYPES = { building: 'buildings', floor: 'floors', location: 'locations', department: 'departments', assignee: 'assignees' };
function bindMoveSelects(pop, { val, listFor, opts, lead }) {
  const leadFor = w => lead.filter(([v]) => [...w.querySelector('select').options].some(o => o.value === v));
  const isLead = v => lead.some(([x]) => x === v);
  const close = except => pop.querySelectorAll('.mv-ss').forEach(w => { if (w !== except) { w.querySelector('.searchable-select-menu').hidden = true; w.querySelector('.searchable-select-trigger').setAttribute('aria-expanded', 'false'); } });
  const pickedDepartment = () => (isLead(val('department')) ? null : systemOptions.find(o => o.option_type === 'departments' && o.value === val('department')));
  const draw = w => {
    const sel = w.querySelector('select'), q = w.querySelector('.searchable-select-search').value.trim(), ql = q.toLocaleLowerCase();
    const values = [...sel.options].map(o => o.value).filter(v => !isLead(v));
    const found = values.filter(v => v.toLocaleLowerCase().includes(ql));
    const exact = values.some(v => v.toLocaleLowerCase() === ql);
    const needDept = w.dataset.k === 'assignee' && isLead(val('department'));
    const add = q && !exact && canManageSettings() ? (needDept ? '<span class="searchable-select-empty">เลือกหน่วยงานก่อน จึงจะเพิ่มผู้รับผิดชอบได้</span>' : `<button type="button" class="searchable-select-add" data-ss-add>เพิ่ม “${escapeHtml(q)}” ลงระบบ</button>`) : '';
    const item = (v, label) => `<button type="button" role="option" data-value="${escapeHtml(v)}" aria-selected="${v === sel.value}">${escapeHtml(label)}</button>`;
    w.querySelector('.searchable-select-options').innerHTML = (q ? '' : leadFor(w).map(([v, l]) => item(v, l)).join('')) + found.map(v => item(v, v)).join('') + (!found.length && q ? `<span class="searchable-select-empty">ไม่พบ “${escapeHtml(q)}”${canManageSettings() ? '' : ' · ติดต่อผู้ดูแลระบบเพื่อเพิ่มรายการ'}</span>` : '') + add;
    renderIcons();
  };
  const sync = w => { const v = w.querySelector('select').value; w.querySelector('.searchable-select-trigger span').textContent = lead.find(([x]) => x === v)?.[1] ?? v; };
  const set = (w, v) => { const sel = w.querySelector('select'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); };
  pop.querySelectorAll('.mv-ss').forEach(w => {
    const sel = w.querySelector('select'), trig = w.querySelector('.searchable-select-trigger'), menu = w.querySelector('.searchable-select-menu'), search = w.querySelector('.searchable-select-search');
    sync(w);
    trig.addEventListener('click', () => { close(w); menu.hidden = !menu.hidden; trig.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) { search.value = ''; draw(w); search.focus(); } });
    search.addEventListener('input', () => draw(w));
    search.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); trig.focus(); } else if (e.key === 'Enter') { e.preventDefault(); const hit = [...w.querySelectorAll('.searchable-select-options [data-value]')].find(b => !isLead(b.dataset.value)); (hit || w.querySelector('[data-ss-add]'))?.click(); } });
    w.querySelector('.searchable-select-options').addEventListener('click', async e => {
      const addBtn = e.target.closest('[data-ss-add]');
      if (addBtn) {
        const q = search.value.trim(); addBtn.disabled = true;
        const dept = w.dataset.k === 'assignee' ? pickedDepartment() : null;
        const saved = await addSystemOption(MOVE_OPTION_TYPES[w.dataset.k], q, dept?.id || null, '', { keepCurrentView: true });
        if (!saved) { addBtn.disabled = false; return; }
        sel.innerHTML = opts([...listFor(w.dataset.k), saved.value], saved.value, w.dataset.k);
        set(w, saved.value); close(); trig.focus(); return;
      }
      const b = e.target.closest('[data-value]'); if (!b) return;
      set(w, b.dataset.value); close(); trig.focus();
    });
    sel.addEventListener('change', () => sync(w));
  });
  pop.addEventListener('click', e => { if (!e.target.closest('.mv-ss')) close(); });
  return { sync };
}
// Save one move (asset update + one 'move' history row). Returns an error message, or '' when saved. Mutates the asset.
async function saveAssetMove(a, patch, movedOn, reason) {
  if ('department' in patch && !canEditDepartment(patch.department)) return DEPARTMENT_DENIED;
  if (supabase && session?.user) {
    const { error } = await supabase.rpc('record_asset_move', { p_asset_id: a.id, p_to: patch, p_moved_on: movedOn, p_reason: reason || null });
    if (error) return /record_asset_move|schema cache/.test(error.message) ? 'ยังไม่ได้รัน SQL สำหรับการย้ายครุภัณฑ์ใน Supabase' : `ย้ายไม่สำเร็จ: ${error.message}`;
    const { data } = await supabase.from('it_assets').select('*').eq('id', a.id).single();
    Object.assign(a, data || patch);
  } else {
    const fields = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, { old: a[k] ?? null, new: v }]));
    (demoInspections[a.id] ||= []).unshift({ action: 'move', changed_at: new Date().toISOString(), changed_by_name: session?.user?.email || 'ผู้ใช้ตัวอย่าง', changes: { fields, moved_on: movedOn, reason } });
    Object.assign(a, patch, { updated_at: new Date().toISOString() }); saveDemoAssets();
  }
  return '';
}
function openMovePopup(a, onSaved) {
  const FIELDS = [['building', 'อาคาร', 'building-2', () => catalogs.buildings], ['floor', 'ชั้น', 'layers', () => catalogs.floors], ['location', 'สถานที่', 'map-pin', () => catalogs.locations], ['department', 'หน่วยงาน', 'network', () => editableDepartments()], ['assignee', 'ผู้รับผิดชอบ', 'user-round', null]];
  const opts = (list, cur) => `<option value="">— ไม่ระบุ —</option>` + [...new Set([...(cur ? [cur] : []), ...otherLast(list || [])])].map(v => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('');
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const pop = document.createElement('div'); pop.className = 'modal-backdrop axh-backdrop';
  pop.innerHTML = `<section class="asset-modal af mv-pop" role="dialog" aria-modal="true" aria-labelledby="mv-title"><header class="af-head axd-head"><div class="af-head-icon">${icon('truck', 22)}</div><div class="axd-head-text"><h2 id="mv-title">ย้ายที่ตั้งครุภัณฑ์</h2><p>${escapeHtml(a.asset_code || '—')} · ${escapeHtml(a.name || '')}</p></div><button type="button" class="icon-button af-close" id="mv-close" aria-label="ปิด">${icon('x', 18)}</button></header>
  <div class="af-body"><div class="mv-flow">
    <section class="mv-box mv-from"><h3>${icon('map-pin-off', 16)} ที่ตั้งปัจจุบัน</h3>${FIELDS.map(([k, l]) => `<div class="mv-row"><span>${l}</span><b>${escapeHtml(a[k] || '—')}</b></div>`).join('')}</section>
    <div class="mv-arrow">${icon('arrow-right', 22)}</div>
    <section class="mv-box mv-to"><h3>${icon('map-pin-check', 16)} ที่ตั้งใหม่</h3>${FIELDS.map(([k, l, ic, list]) => `<div class="mv-field" data-k="${k}"><span>${icon(ic, 14)} ${l}${k === 'location' ? ' <em>*</em>' : ''}</span><div class="searchable-select mv-ss" data-k="${k}"><select name="${k}">${opts(list ? list() : assigneesOfDepartment(a.department), a[k] || '')}</select><button type="button" class="searchable-select-trigger" aria-haspopup="listbox" aria-expanded="false"><span></span>${icon('chevron-down', 16)}</button><div class="searchable-select-menu" hidden><input type="search" class="searchable-select-search" placeholder="ค้นหา${l}…" aria-label="ค้นหา${l}" autocomplete="off"><div class="searchable-select-options" role="listbox"></div></div></div></div>`).join('')}</section>
  </div>
  <div class="mv-extra"><label class="mv-field"><span>${icon('calendar-days', 14)} วันที่ย้าย</span><input type="date" name="moved_on" value="${today}" /></label><label class="mv-field mv-wide"><span>${icon('message-square-text', 14)} เหตุผลการย้าย / หมายเหตุ</span><input name="reason" maxlength="300" placeholder="เช่น ย้ายไปใช้งานที่ห้องประชุม, ส่งคืนงานไอที" /></label></div>
  <p class="mv-summary" id="mv-summary"></p></div>
  <div class="modal-actions af-foot"><button type="button" class="button secondary" id="mv-cancel">ยกเลิก</button><button type="button" class="button primary mv-save" id="mv-save" disabled>${icon('truck', 15)} บันทึกการย้าย</button></div></section>`;
  document.body.appendChild(pop); renderIcons();
  const close = () => pop.remove();
  pop.querySelector('#mv-close').onclick = close; pop.querySelector('#mv-cancel').onclick = close; pop.onclick = e => { if (e.target === pop) close(); };
  const val = k => pop.querySelector(`[name="${k}"]`).value;
  const changed = () => FIELDS.filter(([k]) => (val(k) || '') !== (a[k] || ''));
  const refresh = () => {
    const ch = changed();
    FIELDS.forEach(([k]) => pop.querySelector(`.mv-field[data-k="${k}"]`).classList.toggle('changed', ch.some(([x]) => x === k)));
    pop.querySelector('#mv-summary').innerHTML = ch.length ? `${icon('info', 14)} จะเปลี่ยน ${ch.map(([, l]) => l).join(', ')}` : 'เลือกที่ตั้งใหม่อย่างน้อย 1 รายการ';
    pop.querySelector('#mv-save').disabled = !ch.length || !val('location'); renderIcons();
  };
  const listFor = k => (k === 'assignee' ? assigneesOfDepartment(val('department')) : FIELDS.find(([x]) => x === k)[3]());
  const { sync: ssSync } = bindMoveSelects(pop, { val, listFor, opts, lead: [['', '— ไม่ระบุ —']] });
  pop.querySelector('[name="department"]').addEventListener('change', () => { const sel = pop.querySelector('[name="assignee"]'); sel.innerHTML = opts(assigneesOfDepartment(val('department')), ''); ssSync(sel.closest('.mv-ss')); refresh(); });
  pop.querySelectorAll('select').forEach(sel => sel.addEventListener('change', refresh));
  refresh();
  pop.querySelector('#mv-save').onclick = async () => {
    const patch = Object.fromEntries(changed().map(([k]) => [k, val(k) || null]));
    const btn = pop.querySelector('#mv-save'); btn.disabled = true;
    const movedOn = val('moved_on') || today, reason = pop.querySelector('[name="reason"]').value.trim();
    const error = await saveAssetMove(a, patch, movedOn, reason);
    if (error) { btn.disabled = false; return toast(error, true); }
    close(); toast('บันทึกการย้ายที่ตั้งแล้ว'); onSaved?.();
  };
}
// ---------- Move several assets at once ----------
// A field left on "ไม่เปลี่ยน" keeps each asset's own value; any table cell can also be edited for one asset, and that
// edit wins over the fields at the top. Every asset gets its own 'move' history row.
const MOVE_CLEAR = '__clear__';
function openBulkMove(ids) {
  const FIELDS = [['building', 'อาคาร', 'building-2'], ['floor', 'ชั้น', 'layers'], ['location', 'สถานที่', 'map-pin'], ['department', 'หน่วยงาน', 'network'], ['assignee', 'ผู้รับผิดชอบ', 'user-round']];
  let rows = ids.map(id => assets.find(a => String(a.id) === String(id))).filter(Boolean);
  if (!rows.length) return;
  const lead = [['', '— ไม่เปลี่ยน —'], [MOVE_CLEAR, '— ไม่ระบุ (ล้างค่า) —']];
  const opts = (list, cur, key) => lead.filter(([v]) => v !== MOVE_CLEAR || key !== 'location').map(([v, l]) => `<option value="${v}">${l}</option>`).join('') + [...new Set(otherLast((list || []).filter(Boolean)))].map(v => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('');
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const pop = document.createElement('div'); pop.className = 'modal-backdrop axh-backdrop';
  const val = k => pop.querySelector(`[name="${k}"]`)?.value || '';
  const listFor = k => (k === 'assignee' ? assigneesOfDepartment(val('department')) : k === 'department' ? editableDepartments() : catalogs[MOVE_OPTION_TYPES[k]]);
  pop.innerHTML = `<section class="asset-modal af mv-pop bm-pop" role="dialog" aria-modal="true" aria-labelledby="bm-title"><header class="af-head axd-head"><div class="af-head-icon">${icon('truck', 22)}</div><div class="axd-head-text"><h2 id="bm-title">ย้ายที่ตั้งครุภัณฑ์หลายรายการ</h2><p id="bm-count"></p></div><button type="button" class="icon-button af-close" data-bm-close aria-label="ปิด">${icon('x', 18)}</button></header>
  <div class="af-body"><section class="mv-box mv-to"><h3>${icon('map-pin-check', 16)} ที่ตั้งใหม่ <small>ใช้กับทุกรายการ หรือกดช่องในตารางเพื่อแก้เฉพาะรายการ</small></h3><div class="bm-fields">${FIELDS.map(([k, l, ic]) => `<div class="mv-field" data-k="${k}"><span>${icon(ic, 14)} ${l}</span><div class="searchable-select mv-ss" data-k="${k}"><select name="${k}">${opts(listFor(k), '', k)}</select><button type="button" class="searchable-select-trigger" aria-label="${l}" aria-haspopup="listbox" aria-expanded="false"><span></span>${icon('chevron-down', 16)}</button><div class="searchable-select-menu" hidden><input type="search" class="searchable-select-search" placeholder="ค้นหา${l}…" aria-label="ค้นหา${l}" autocomplete="off"><div class="searchable-select-options" role="listbox"></div></div></div></div>`).join('')}
  <label class="mv-field"><span>${icon('calendar-days', 14)} วันที่ย้าย</span><input type="date" name="moved_on" value="${today}" /></label><label class="mv-field bm-reason"><span>${icon('message-square-text', 14)} เหตุผลการย้าย / หมายเหตุ</span><input name="reason" maxlength="300" placeholder="เช่น ย้ายไปใช้งานที่ห้องประชุม, ส่งคืนงานไอที" /></label></div></section>
  <div class="bm-table-wrap"><table class="bm-table"><thead><tr><th>#</th><th>เลขครุภัณฑ์</th>${FIELDS.map(([, l]) => `<th>${l}</th>`).join('')}<th></th></tr></thead><tbody></tbody></table></div></div>
  <div class="modal-actions af-foot"><p class="mv-summary" id="bm-summary" aria-live="polite"></p><button type="button" class="button secondary" data-bm-close>ยกเลิก</button><button type="button" class="button primary mv-save" id="bm-save" disabled></button></div></section>`;
  document.body.appendChild(pop);
  let busy = false, moved = false;
  const edits = new Map(rows.map(a => [String(a.id), {}])); // per-asset cell edits: id -> { field: value }
  // The asset's values after the move. Like the edit form, a new หน่วยงาน clears an assignee who is not under it.
  const planFor = a => {
    const next = Object.fromEntries(FIELDS.map(([k]) => [k, a[k] || ''])), own = edits.get(String(a.id));
    for (const [k] of FIELDS) { const v = k in own ? own[k] : val(k) === MOVE_CLEAR ? '' : val(k) || null; if (v !== null) next[k] = v; }
    const chosen = 'assignee' in own || (val('assignee') && !('department' in own));
    const dropped = Boolean(!chosen && next.assignee && next.department && next.department !== (a.department || '') && !assigneesOfDepartment(next.department).includes(next.assignee));
    if (dropped) next.assignee = '';
    return { next, dropped };
  };
  const patchFor = a => { const { next } = planFor(a); return Object.fromEntries(FIELDS.filter(([k]) => next[k] !== (a[k] || '')).map(([k]) => [k, next[k] || null])); };
  const moving = () => rows.filter(a => Object.keys(patchFor(a)).length);
  // เรียงลำดับที่หัวคอลัมน์จากค่าเดิม แถวจึงไม่ย้ายที่ระหว่างแก้
  const sorter = columnSort();
  const columns = [null, { label: 'เลขครุภัณฑ์', get: a => a.asset_code }, ...FIELDS.map(([k, label]) => ({ label, get: a => a[k] })), null];
  const refresh = () => {
    FIELDS.forEach(([k]) => pop.querySelector(`.mv-field[data-k="${k}"]`).classList.toggle('changed', Boolean(val(k))));
    pop.querySelector('#bm-count').textContent = `เลือกไว้ ${rows.length} รายการ`;
    pop.querySelector('.bm-table tbody').innerHTML = sorter.rows(columns, rows).map((a, i) => {
      const { next } = planFor(a), id = String(a.id), own = edits.get(id);
      const cells = FIELDS.map(([k, l]) => {
        const changed = next[k] !== (a[k] || '');
        const undo = k in own ? `<button type="button" class="be-undo" data-bm-undo="${escapeHtml(id)}" data-k="${k}" title="ยกเลิกการแก้ช่องนี้" aria-label="ยกเลิกการแก้${l}">${icon('undo-2', 12)}</button>` : '';
        return `<td class="bm-cell ${changed ? 'bm-new' : ''}" data-l="${l}"><button type="button" class="bm-edit" data-bm-cell="${escapeHtml(id)}" data-k="${k}" aria-haspopup="listbox" aria-expanded="false" title="กดเพื่อแก้${l}"><span>${escapeHtml(next[k] || '— ไม่ระบุ —')}</span>${icon('chevron-down', 14)}</button>${changed || undo ? `<small>${changed ? `เดิม: <s>${escapeHtml(a[k] || 'ว่าง')}</s>` : 'คงค่าเดิม'}${undo}</small>` : ''}</td>`;
      }).join('');
      return `<tr><td class="bm-no">${i + 1}</td><td class="bm-asset"><b>${escapeHtml(a.asset_code || '—')}</b><small>${escapeHtml(a.name || '')}</small></td>${cells}<td class="bm-act"><button type="button" class="bm-remove" data-bm-remove="${escapeHtml(a.id)}" title="ไม่ย้ายรายการนี้" aria-label="ไม่ย้าย ${escapeHtml(a.asset_code || a.name || '')}" ${rows.length < 2 ? 'disabled' : ''}>${icon('x', 14)}</button></td></tr>`;
    }).join('');
    sorter.mount({ table: pop.querySelector('.bm-table'), onChange: refresh });
    const jobs = moving(), n = jobs.length, same = rows.length - n, noPlace = jobs.filter(a => !planFor(a).next.location).length, ready = n > 0 && !noPlace;
    const touched = FIELDS.some(([k]) => val(k)) || [...edits.values()].some(own => Object.keys(own).length);
    const cleared = jobs.filter(a => planFor(a).dropped).length;
    pop.querySelector('#bm-summary').innerHTML = `${icon('info', 14)} <span>${noPlace ? `ยังไม่ได้ระบุสถานที่ ${noPlace} รายการ` : !n ? (touched ? 'ทุกรายการอยู่ที่ตั้งนี้แล้ว' : 'เลือกที่ตั้งใหม่ด้านบน หรือกดแก้ในตาราง') : `จะย้าย ${n} รายการ${same ? ` · อีก ${same} รายการไม่เปลี่ยน` : ''}${cleared ? ` · ล้างผู้รับผิดชอบเดิม ${cleared} รายการ เพราะไม่ได้อยู่ในหน่วยงานใหม่` : ''}`}</span>`;
    const btn = pop.querySelector('#bm-save'); btn.disabled = busy || !ready; if (!busy) btn.innerHTML = `${icon('truck', 15)} ${ready ? `บันทึกการย้าย ${n} รายการ` : 'บันทึกการย้าย'}`;
    renderIcons();
  };
  const finish = () => { closeCell(); window.removeEventListener('resize', followCell); document.removeEventListener('keydown', onKey); pop.remove(); if (moved) { renderContent(); renderIcons(); } };
  const cancel = () => { if (busy) return; if ((FIELDS.some(([k]) => val(k)) || moving().length) && !confirm('ยกเลิกการย้ายที่ตั้ง?')) return; finish(); }; // eslint-disable-line no-alert
  const onKey = e => { if (e.key !== 'Escape') return; if (cell) { const { id, key } = cell; closeCell(); focusCell(id, key); } else cancel(); };
  document.addEventListener('keydown', onKey);
  // ---------- Searchable pop-over for one table cell (same look as the bulk edit window) ----------
  let cell = null; // { el, id, key }
  const cellButton = (id, key) => pop.querySelector(`[data-bm-cell="${CSS.escape(id)}"][data-k="${key}"]`);
  const focusCell = (id, key) => cellButton(id, key)?.focus({ preventScroll: true });
  function closeCell() { if (!cell) return; cellButton(cell.id, cell.key)?.setAttribute('aria-expanded', 'false'); cell.el.remove(); cell = null; }
  const cellPlan = () => planFor(rows.find(a => String(a.id) === cell.id)).next;
  // Fixed-position px are multiplied by the root zoom (wide-layout.css), so screen coordinates are divided by it.
  function placeCell() {
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = cellButton(cell.id, cell.key).getBoundingClientRect();
    const vw = window.innerWidth / z, vh = window.innerHeight / z, left = r.left / z, top = r.top / z, bottom = r.bottom / z;
    const width = Math.min(Math.max(r.width / z, 280), vw - 16), below = vh - bottom - 12, down = below >= 200 || below >= top;
    Object.assign(cell.el.style, { left: `${Math.max(8, Math.min(left, vw - width - 8))}px`, width: `${width}px`, maxHeight: `${Math.min(320, down ? below : top - 12)}px`, top: down ? `${bottom + 4}px` : 'auto', bottom: down ? 'auto' : `${vh - top + 4}px` });
  }
  function followCell() {
    if (!cell) return;
    const r = cellButton(cell.id, cell.key).getBoundingClientRect(), box = pop.querySelector('.af-body').getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom) closeCell(); else placeCell();
  }
  function drawCell() {
    const { key } = cell, plan = cellPlan(), q = cell.el.querySelector('input').value.trim(), ql = q.toLocaleLowerCase();
    const base = key === 'assignee' ? assigneesOfDepartment(plan.department) : key === 'department' ? editableDepartments() : catalogs[MOVE_OPTION_TYPES[key]] || [];
    const values = [...new Set([...(plan[key] ? [plan[key]] : []), ...otherLast(base.filter(Boolean))])];
    const found = values.filter(v => v.toLocaleLowerCase().includes(ql)), exact = values.some(v => v.toLocaleLowerCase() === ql);
    const item = (v, label) => `<button type="button" role="option" class="be-pop-opt ${v ? '' : 'be-pop-none'} ${v === plan[key] ? 'on' : ''}" aria-selected="${v === plan[key]}" data-bm-choose="${escapeHtml(v)}">${escapeHtml(label)}${v === plan[key] ? icon('check', 14) : ''}</button>`;
    const add = q && !exact && canManageSettings() ? (key === 'assignee' && !plan.department ? '<div class="be-pop-hint">เลือกหน่วยงานก่อน จึงจะเพิ่มผู้รับผิดชอบได้</div>' : `<button type="button" class="be-pop-add" data-bm-add>${icon('plus', 14)} เพิ่ม “${escapeHtml(q)}” ลงระบบ</button>`) : '';
    cell.el.querySelector('.be-pop-list').innerHTML = (q || key === 'location' ? '' : item('', '— ไม่ระบุ —')) + found.map(v => item(v, v)).join('') + (found.length ? '' : `<div class="be-pop-empty">${q ? `ไม่พบ “${escapeHtml(q)}”` : 'ยังไม่มีรายการ'}</div>`) + add;
    renderIcons();
  }
  const chooseCell = value => {
    const { id, key } = cell, own = edits.get(id); own[key] = value;
    if (key === 'department') delete own.assignee; // the list of people depends on the department
    closeCell(); refresh(); focusCell(id, key);
  };
  function openCell(button) {
    closeCell();
    const key = button.dataset.k, label = FIELDS.find(([k]) => k === key)[1], el = document.createElement('div'); el.className = 'be-pop';
    el.innerHTML = `<label class="be-pop-search">${icon('search', 14)}<input type="search" placeholder="ค้นหา${label}…" aria-label="ค้นหา${label}" autocomplete="off" /></label><div class="be-pop-list" role="listbox"></div>`;
    cell = { el, id: button.dataset.bmCell, key }; button.setAttribute('aria-expanded', 'true');
    pop.querySelector('.bm-pop').after(el); placeCell(); drawCell();
    const input = el.querySelector('input'); input.focus({ preventScroll: true });
    input.addEventListener('input', drawCell);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); (el.querySelector('[data-bm-choose]:not([data-bm-choose=""])') || el.querySelector('[data-bm-add]'))?.click(); } });
    el.addEventListener('click', async e => {
      const pick = e.target.closest('[data-bm-choose]'); if (pick) return chooseCell(pick.dataset.bmChoose);
      const addBtn = e.target.closest('[data-bm-add]'); if (!addBtn) return;
      addBtn.disabled = true;
      const dept = key === 'assignee' ? systemOptions.find(o => o.option_type === 'departments' && o.value === cellPlan().department) : null;
      const opened = cell, saved = await addSystemOption(MOVE_OPTION_TYPES[key], input.value.trim(), dept?.id || null, '', { keepCurrentView: true });
      if (cell !== opened) return;
      if (saved) chooseCell(saved.value); else addBtn.disabled = false;
    });
  }
  pop.querySelector('.af-body').addEventListener('scroll', followCell, true);
  window.addEventListener('resize', followCell);
  const { sync } = bindMoveSelects(pop, { val, listFor, opts, lead });
  pop.addEventListener('click', e => {
    if (e.target.closest('.be-pop')) return;
    const button = e.target.closest('[data-bm-cell]'), wasOpen = cell && button && cell.id === button.dataset.bmCell && cell.key === button.dataset.k, hadCell = Boolean(cell);
    closeCell();
    if (button) { if (!wasOpen) openCell(button); return; }
    if (hadCell && e.target === pop) return;
    const undo = e.target.closest('[data-bm-undo]'); if (undo) { delete edits.get(undo.dataset.bmUndo)[undo.dataset.k]; return refresh(); }
    if (e.target === pop || e.target.closest('[data-bm-close]')) return cancel();
    const del = e.target.closest('[data-bm-remove]'); if (del && !busy) { rows = rows.filter(a => String(a.id) !== del.dataset.bmRemove); refresh(); }
  });
  pop.querySelector('[name="department"]').addEventListener('change', () => {
    const sel = pop.querySelector('[name="assignee"]'), keep = sel.value, list = listFor('assignee');
    sel.innerHTML = opts(list, list.includes(keep) ? keep : '', 'assignee'); if (keep === MOVE_CLEAR) sel.value = keep;
    sync(sel.closest('.mv-ss'));
  });
  // Choosing a value at the top replaces earlier table edits of that field.
  pop.querySelectorAll('select').forEach(sel => sel.addEventListener('change', () => { if (sel.value) edits.forEach(own => { delete own[sel.name]; }); refresh(); }));
  refresh();
  pop.querySelector('#bm-save').onclick = async () => {
    const movedOn = val('moved_on') || today, reason = val('reason').trim();
    const jobs = moving().map(a => [a, patchFor(a)]), btn = pop.querySelector('#bm-save');
    busy = true; pop.querySelector('.bm-pop').inert = true; btn.disabled = true;
    let done = 0, failure = '';
    // One at a time, stopping at the first error, so what was and was not moved stays clear.
    for (const [a, patch] of jobs) {
      btn.textContent = `กำลังบันทึก ${done + 1}/${jobs.length}…`;
      try { failure = await saveAssetMove(a, patch, movedOn, reason); } catch (err) { failure = `ย้ายไม่สำเร็จ: ${err.message}`; }
      if (failure) { failure = `${a.asset_code || a.name}: ${failure}`; break; }
      done += 1; moved = true; selectedAssetIds.delete(String(a.id));
    }
    busy = false; pop.querySelector('.bm-pop').inert = false;
    if (!failure) { selectedAssetIds.clear(); finish(); return toast(`ย้ายที่ตั้ง ${done} รายการเรียบร้อย`); }
    const saved = new Set(jobs.slice(0, done).map(([a]) => a)); rows = rows.filter(a => !saved.has(a)); refresh();
    toast(`${done ? `ย้ายแล้ว ${done} จาก ${jobs.length} รายการ · ` : ''}${failure}`, true);
  };
}
function openInspectionPopup(a, onSaved) {
  const pop = document.createElement('div'); pop.className = 'modal-backdrop axh-backdrop';
  pop.innerHTML = `<section class="asset-modal af ins-pop" role="dialog" aria-modal="true" aria-labelledby="ins-title"><header class="af-head axd-head"><div class="af-head-icon">${icon('clipboard-check', 22)}</div><div class="axd-head-text"><h2 id="ins-title">บันทึกการตรวจสอบ</h2><p>${escapeHtml(a.name || '—')} · ${escapeHtml(a.asset_code || '—')}</p></div><button type="button" class="icon-button af-close" data-close aria-label="ปิด">${icon('x', 18)}</button></header><div class="af-body"><div class="ins-when">${icon('calendar-clock', 15)} ตรวจสอบเมื่อ ${(t => `${t.date} ${t.time}`)(thaiDateTime(new Date()))} · ${escapeHtml(a.location || 'ไม่ระบุสถานที่')}</div>${inspectFormHtml(a.status)}</div><div class="modal-actions af-foot"><button type="button" class="button secondary" data-close>ยกเลิก</button><button type="button" class="button primary" data-save>${icon('save', 15)} บันทึกการตรวจสอบ</button></div></section>`;
  document.body.appendChild(pop); renderIcons(); bindInspectForm(pop);
  const close = () => { pop.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('[data-close]')) close(); });
  pop.querySelector('[data-save]').onclick = async e => { e.currentTarget.disabled = true; if (await saveInspection(a, pop)) { close(); onSaved?.(); } else e.currentTarget.disabled = false; };
}
// การจัดสรรที่ยังใช้อยู่ของครุภัณฑ์ชิ้นนี้ (ยังไม่รับคืน)
function allocationOf(a) {
  const client = supabase && session ? supabase : null;
  if (client && !Allocation.remote.loadedAt) return null;
  Allocation.open(assets.map(x => ({ ...x, age: assetAgeYears(x) })), settingsDepts(), assetTypeOptions().map(o => o.value || o));
  const last = [...Allocation.ledger].reverse().find(e => e.id === String(a.id) && ['grant', 'return'].includes(e.act));
  return last?.act === 'grant' ? last : null;
}
function allocationBoxHtml(a) {
  const e = allocationOf(a); if (!e) return '';
  const v = value => escapeHtml(value || '—');
  const place = [e.location, e.floor ? `ชั้น ${e.floor}` : '', e.building].filter(Boolean).join(' · ');
  const day = new Date(`${e.date}T00:00:00`);
  return `<div class="axd-al"><div class="axd-al-date"><span>จัดสรรเมื่อ</span><b>${day.getDate()}</b><span>${day.toLocaleDateString('th-TH', { month: 'short', year: 'numeric' })}</span></div><div class="axd-al-main"><h3>${icon('package-check', 17)} ข้อมูลการจัดสรร</h3><p><strong>สำหรับ: ${v(e.to)}</strong>${e.person ? ` · ${v(e.person)}` : ''}</p><p>${icon('map-pin', 15)} ${v(place)}</p><p>${icon('sticky-note', 15)} หมายเหตุ: ${v(e.note)}</p><small>เลขที่ ${v(e.no)} · ${e.from === e.to ? 'ภายในหน่วยงาน' : `จาก ${v(e.from)}`}</small></div></div>`;
}
// หน้าที่เปิดก่อนข้อมูลจัดสรรมาถึง: โหลดแล้วเติมกล่องทีหลัง
function fillAllocationBox(root, a) {
  const client = supabase && session ? supabase : null;
  if (!client || !a || Date.now() - Allocation.remote.loadedAt < 60000) return;
  Allocation.load(client).then(() => { const slot = root.querySelector('[data-al-slot]'); if (slot) { slot.innerHTML = allocationBoxHtml(a); renderIcons(); } }, error => console.warn(error.message));
}
function assetInfoGridHtml(a) {
  const row = (label, value) => `<div class="axd-row"><span>${label}</span><em>${escapeHtml(value || '—')}</em></div>`;
  const loan = lentInfo().get(String(a.id));
  const lentBox = !loan ? '' : `<div class="axd-loan"><h3>${icon('arrow-left-right', 16)} อยู่ระหว่างยืม-คืน</h3><div>${[['ผู้ยืม', loan.borrower], ['หน่วยงานผู้ยืม', loan.dept], ['วันที่ยืม', loanDate(loan.start)], ['กำหนดคืน', loanDate(loan.due)], ['เลขที่ใบยืม', loan.no], ['วัตถุประสงค์', loan.purpose]].map(([k, v]) => `<p><span>${k}</span><strong>${escapeHtml(v || '—')}</strong></p>`).join('')}</div></div>`;
  return `${lentBox}<div data-al-slot>${allocationBoxHtml(a)}</div><div class="axd-grid">${row('เลขครุภัณฑ์', a.asset_code)}${row('เลข GFMIS', a.gfmis_code)}${row('ชื่อผลิตภัณฑ์', a.name)}${row('หมวดหมู่ครุภัณฑ์', a.category ? 'ครุภัณฑ์' + normalizeAssetCategory(a.category) : '')}${row('ประเภทอุปกรณ์', a.asset_type)}${row('หมายเลขเครื่อง (S/N)', a.serial_number)}${row('ปีงบประมาณ', a.fiscal_year ? String(a.fiscal_year) : '')}${row('วันที่ได้รับ', thaiLongDate(a.received_date || a.purchase_date))}${row('อายุการใช้งาน (ปี)', ageYearsText(a.received_date || a.purchase_date))}${row('ใช้งานมาแล้ว', usedForText(a.received_date || a.purchase_date))}${row('หน่วยงาน', a.department)}${row('ผู้รับผิดชอบ', a.assignee)}${row('อาคาร', a.building)}${row('ชั้น', a.floor)}${row('สถานที่', a.location)}${isPrinterType(a.asset_type) ? row('หมึก', a.ink_model) + row('ดรัม', a.drum_model) : ''}${a.notes ? `<div class="axd-row axd-notes axd-half"><span>หมายเหตุ</span><em>${escapeHtml(a.notes)}</em></div>` : ''}<div class="axd-row axd-status${a.notes ? ' axd-half' : ''}"><span>สถานะ</span><span class="status-pill ${statusClass(shownStatus(a))}"><i></i>${escapeHtml(shownStatus(a) || '—')}</span></div></div>`;
}
function openAssetDetail(id) {
  let a = assets.find(x => String(x.id) === String(id)); if (!a) return;
  if (!supabase && !a.created_at) a = { ...a, created_at: '2025-07-07T02:12:00Z', created_by_name: 'นายอภิสิทธิ์ สุทธิศาล', updated_at: '2026-12-16T07:45:00Z', updated_by_name: 'เจ้าหน้าที่ไอที ตัวอย่าง' };
  const images = assetImagePaths(a);
  const row = (label, value) => `<div class="axd-row"><span>${label}</span><em>${escapeHtml(value || '—')}</em></div>`;
  const modal = document.createElement('div'); modal.className = 'modal-backdrop';
  const imagesHtml = images.length ? images.map(p => `<img class="asset-thumb" data-image-path="${escapeHtml(p)}" alt="ภาพครุภัณฑ์" />`).join('') : `<div class="axd-noimg">${icon(categoryIcon(a.category), 28)}<span>ไม่มีภาพ</span></div>`;
  const canEdit = canEditAsset(a);
  modal.innerHTML = `<section class="asset-modal af axd" role="dialog" aria-modal="true" aria-labelledby="axd-title"><header class="af-head axd-head"><div class="af-head-icon">${icon('package-search', 22)}</div><div class="axd-head-text"><h2 id="axd-title">ข้อมูลครุภัณฑ์: ${escapeHtml(a.name || '—')}</h2><p>เลขครุภัณฑ์: ${escapeHtml(a.asset_code || '—')}</p></div><button type="button" class="icon-button af-close" id="axd-close" aria-label="ปิด">${icon('x', 18)}</button></header><div class="af-body"><div class="axd-images" id="axd-images">${imagesHtml}</div>${canEdit ? `<div class="axd-image-tools"><button type="button" class="button secondary axd-photo-btn" id="axd-photo">${icon('image-up', 15)} อัปเดตรูปภาพ</button><input type="file" id="axd-photo-input" accept="image/jpeg,image/png,image/webp" multiple hidden /><small>เลือกได้สูงสุด 2 ภาพ · ภาพใหม่จะแทนที่ภาพเดิม</small></div>` : ''}${assetInfoGridHtml(a)}${assetAuditHtml(a)}<div id="axh-box"></div></div><div class="modal-actions af-foot"><button type="button" class="button secondary" id="axd-done">ปิด</button>${canEdit ? `<button type="button" class="button ins-btn" id="ins-open">${icon('clipboard-check', 15)} บันทึกการตรวจสอบ</button>` : ''}${canEdit ? `<button type="button" class="button mv-btn" id="mv-open">${icon('truck', 15)} ย้ายที่ตั้ง</button>` : ''}${canEdit ? `<button type="button" class="button primary" id="axd-edit">${icon('refresh-cw', 15)} อัปเดต</button>` : ''}</div></section>`;
  document.body.append(modal); renderIcons(); loadAssetThumbnails();
  const close = () => modal.remove();
  const reloadHistory = () => { const pill = modal.querySelector('.axd-status .status-pill'); if (pill) { pill.className = `status-pill ${statusClass(shownStatus(a))}`; pill.innerHTML = `<i></i>${escapeHtml(shownStatus(a) || '—')}`; } try { updateRows(); } catch {} return loadAssetHistory(a, modal.querySelector('#axh-box'), modal); };
  reloadHistory(); fillAllocationBox(modal, a);
  modal.querySelector('#ins-open')?.addEventListener('click', () => openInspectionPopup(a, reloadHistory));
  modal.querySelector('#mv-open')?.addEventListener('click', () => openMovePopup(a, () => { close(); openAssetDetail(a.id); try { updateRows(); } catch {} }));
  modal.querySelector('#axd-close').onclick = close; modal.querySelector('#axd-done').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };
  modal.querySelector('#axd-edit')?.addEventListener('click', () => { close(); openAssetModal(a); });
  modal.querySelector('#axd-images').addEventListener('click', e => { const img = e.target.closest('img'); if (!img || !img.src) return; const all = [...modal.querySelectorAll('#axd-images img')].filter(i => i.src); openPhotoViewer(all.map(i => i.src), all.indexOf(img)); });
  const photoBtn = modal.querySelector('#axd-photo'), photoInput = modal.querySelector('#axd-photo-input');
  photoBtn?.addEventListener('click', () => photoInput.click());
  photoInput?.addEventListener('change', async () => {
    const files = Array.from(photoInput.files || []).slice(0, 2); photoInput.value = '';
    if (!files.length) return;
    if (files.some(f => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 10 * 1024 * 1024)) return toast('กรุณาเลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB', true);
    const box = modal.querySelector('#axd-images');
    if (!supabase || !session?.user) {
      box.innerHTML = files.map(f => `<img src="${URL.createObjectURL(f)}" alt="ภาพครุภัณฑ์" />`).join('');
      return toast('โหมดตัวอย่างแสดงภาพได้ชั่วคราว ไม่ได้บันทึกถาวร', true);
    }
    photoBtn.disabled = true; photoBtn.lastChild.textContent = ' กำลังอัปโหลด…';
    try {
      const paths = await uploadAssetImages(a, files);
      const { data, error } = await supabase.from('it_assets').update({ image_paths: paths, image_path: paths[0] || null }).eq('id', a.id).select().single();
      if (error) throw new Error('บันทึกรูปภาพไม่สำเร็จ: ' + error.message);
      Object.assign(a, data);
      box.innerHTML = paths.map(p => `<img class="asset-thumb" data-image-path="${escapeHtml(p)}" alt="ภาพครุภัณฑ์" />`).join('');
      loadAssetThumbnails(); updateRows(); loadAssetThumbnails(); toast('อัปเดตรูปภาพเรียบร้อย');
    } catch (err) { toast(err.message, true); }
    photoBtn.disabled = false; photoBtn.lastChild.textContent = ' อัปเดตรูปภาพ';
  });
}
async function deleteAsset(id) { if (!canDeleteAssets()) return toast('บัญชีนี้ไม่มีสิทธิ์ลบครุภัณฑ์', true); const target = assets.find(a => String(a.id) === String(id)); if (!target || !confirm(`ยืนยันลบ “${target.name}” (${target.asset_code}) หรือไม่?`)) return; if (supabase && session?.user) { const { data, error } = await supabase.from('it_assets').delete().eq('id', id).select('id'); if (error || !data?.length) return toast(`ลบไม่สำเร็จ: ${error?.message || 'ฐานข้อมูลไม่อนุญาตให้บัญชีนี้ลบครุภัณฑ์'}`, true); } assets = assets.filter(a => String(a.id) !== String(id)); renderContent(); renderIcons(); toast('ลบรายการแล้ว'); }

// General users (viewer) only look at the register: no import, template, export or add (buttons hidden, functions guarded).
// The leading tab on GFMIS keeps Excel from showing a long number as 1E+11.
function exportCsv() { if (!canManageAssets()) return toast('ผู้ใช้งานทั่วไปส่งออกรายงานไม่ได้', true); const headers = ['เลขครุภัณฑ์', 'เลข GFMIS', 'ชื่อผลิตภัณฑ์', 'หมวดหมู่ครุภัณฑ์', 'วันที่ได้รับ', 'ปีงบประมาณ', 'สถานที่', 'หน่วยงาน', 'ชั้น', 'อาคาร', 'ผู้รับผิดชอบ', 'สถานะ', 'ภาพอุปกรณ์', 'ยี่ห้อ / รุ่น', 'หมายเลขเครื่อง', 'ประเภทอุปกรณ์', 'หมึก', 'ดรัม/ชุดสร้างภาพ', 'หมายเหตุ', 'อายุการใช้งาน (ปี)', 'ใช้งานมาแล้ว']; const rows = filteredAssets().map(a => [a.asset_code, a.gfmis_code ? `\t${a.gfmis_code}` : '', a.name, a.category, a.received_date || a.purchase_date, a.fiscal_year || thaiFiscalYear(a.received_date || a.purchase_date), a.location, a.department, a.floor, a.building, a.assignee, a.status, a.image_path, a.brand, a.serial_number, a.asset_type, a.ink_model, a.drum_model, a.notes, ageYearsText(a.received_date || a.purchase_date), usedForText(a.received_date || a.purchase_date)]); const csv = '\ufeff' + [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n'); const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `BCN CKR-IT-assets-${new Date().toISOString().slice(0,10)}.csv` }); a.click(); URL.revokeObjectURL(a.href); toast('ส่งออกรายงาน CSV แล้ว'); }

const assetCsvHeaders = ['เลขครุภัณฑ์', 'ชื่อผลิตภัณฑ์', 'หมวดหมู่ครุภัณฑ์', 'วันที่ได้รับ', 'ปีงบประมาณ', 'สถานที่', 'หน่วยงาน', 'ชั้น', 'อาคาร', 'ผู้รับผิดชอบ', 'สถานะ', 'ภาพอุปกรณ์', 'ยี่ห้อ / รุ่น', 'หมายเลขเครื่อง', 'ประเภทอุปกรณ์', 'หมึก', 'ดรัม/ชุดสร้างภาพ'];
function csvCell(value) { return `"${String(value ?? '').replaceAll('"', '""')}"`; }
function downloadAssetCsvTemplate() {
  if (!canManageAssets()) return toast('ผู้ใช้งานทั่วไปดาวน์โหลดแบบฟอร์มไม่ได้', true);
  const example = ['7440-001-001/1', 'เครื่องคอมพิวเตอร์ตัวอย่าง', 'คอมพิวเตอร์', '2026-10-01', '2569', 'ห้องปฏิบัติการ', 'งานเทคโนโลยีสารสนเทศ', '2', 'อาคาร 1', 'ชื่อผู้รับผิดชอบ', 'พร้อมใช้งาน', '', 'ยี่ห้อ / รุ่น', 'SERIAL-001', 'เครื่องคอมพิวเตอร์', '', ''];
  const printerExample = ['7440-001-002/1', 'เครื่องพิมพ์เลเซอร์ตัวอย่าง', 'คอมพิวเตอร์', '2026-10-01', '2569', 'ห้องธุรการ', 'งานเทคโนโลยีสารสนเทศ', '1', 'อาคาร 1', 'ชื่อผู้รับผิดชอบ', 'พร้อมใช้งาน', '', 'Brother HL-L2375DW', 'SERIAL-002', 'เครื่องพิมพ์', 'Brother TN-2460', 'Brother DR-2455'];
  const csv = '\ufeff' + [assetCsvHeaders, example, printerExample].map(row => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'CKR-assets-template.csv' });
  link.click(); URL.revokeObjectURL(url);
}
function parseCsv(text) {
  const delimiter = (text.split(/\r?\n/, 1)[0].match(/;/g) || []).length > (text.split(/\r?\n/, 1)[0].match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && char === delimiter) { row.push(cell.trim()); cell = ''; }
    else if (!quoted && (char === '\n' || char === '\r')) { if (char === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(value => value !== '')) rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  row.push(cell.trim()); if (row.some(value => value !== '')) rows.push(row);
  return rows;
}
function normalizeCsvHeader(value) { return String(value ?? '').replace(/^\ufeff/, '').trim().toLowerCase().replace(/[\s_\-/()]+/g, ''); }
function parseCsvDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let iso;
  if (match) { const year = Number(match[1]) > 2400 ? Number(match[1]) - 543 : Number(match[1]); iso = `${year}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`; }
  else {
    match = text.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
    if (!match) return null;
    let year = Number(match[3]); if (year > 2400) year -= 543;
    iso = `${year}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  }
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}
async function importAssetsCsv(file) {
  if (!canManageAssets()) return toast('ผู้ใช้งานทั่วไปนำเข้าไฟล์ CSV ไม่ได้', true);
  if (!canManageAssets()) return toast('บัญชีนี้ไม่มีสิทธิ์นำเข้าครุภัณฑ์', true);
  try {
    const rows = parseCsv((await file.text()).replace(/^\ufeff/, ''));
    if (rows.length < 2) return toast('ไม่พบแถวข้อมูลในไฟล์ CSV', true);
    const headers = rows[0].map(normalizeCsvHeader);
    const aliases = {
      asset_code: ['เลขครุภัณฑ์', 'รหัสครุภัณฑ์', 'assetcode', 'code'], name: ['ชื่อผลิตภัณฑ์', 'ชื่อครุภัณฑ์', 'ชื่อ', 'name', 'productname'],
      category: ['หมวดหมู่ครุภัณฑ์', 'ประเภท', 'หมวดหมู่', 'category', 'type'], received_date: ['วันที่ได้รับ', 'วันที่จัดซื้อ', 'receiveddate', 'purchasedate', 'date'],
      fiscal_year: ['ปีงบประมาณ', 'fiscalyear'], location: ['สถานที่', 'สถานที่จัดเก็บ', 'location'], department: ['หน่วยงาน', 'department', 'unit'],
      floor: ['ชั้น', 'floor'], building: ['อาคาร', 'building'], assignee: ['ผู้รับผิดชอบ', 'assignee', 'responsible'], status: ['สถานะ', 'status'],
      image_path: ['ภาพอุปกรณ์', 'รูปภาพ', 'imagepath'], brand: ['ยี่ห้อรุ่น', 'ยี่ห้อ', 'รุ่น', 'brand', 'model'], serial_number: ['หมายเลขเครื่อง', 'serialnumber', 'serial'], asset_type: ['ประเภทอุปกรณ์', 'ชนิดอุปกรณ์', 'assettype', 'devicetype'], ink_model: ['หมึก', 'รุ่นหมึก', 'ตลับหมึก', 'ink', 'toner', 'inkmodel'], drum_model: ['ดรัม/ชุดสร้างภาพ', 'ดรัม', 'ชุดสร้างภาพ', 'drum', 'imagingunit', 'drummodel'], details: ['หมายเหตุ', 'รายละเอียด', 'เพิ่มเติม', 'details', 'notes']
    };
    const indexes = Object.fromEntries(Object.entries(aliases).map(([key, names]) => [key, headers.findIndex(header => names.some(name => normalizeCsvHeader(name) === header))]));
    if (indexes.name < 0) return toast('ไม่พบคอลัมน์ “ชื่อผลิตภัณฑ์” ในหัวตาราง', true);
    const knownStatuses = new Set(statusMetrics.flatMap(metric => metric.matches));
    const currentCodes = new Set(assets.map(asset => String(asset.asset_code || '').trim().toLowerCase()).filter(Boolean));
    const batchCodes = new Set(); const pending = []; let skipped = 0, missingPrinterSupplies = 0;
    const previewRows = [];
    for (const cells of rows.slice(1)) {
      const value = key => indexes[key] >= 0 ? String(cells[indexes[key]] ?? '').trim() : '';
      const name = value('name'); const assetCode = value('asset_code');
      const skip = reason => { skipped++; previewRows.push({ cells, status: 'skip', reason }); };
      if (!name) { skip('ไม่มีชื่อผลิตภัณฑ์'); continue; }
      if (assetCode && currentCodes.has(assetCode.toLowerCase())) { skip('เลขครุภัณฑ์นี้มีในระบบแล้ว'); continue; }
      if (assetCode && batchCodes.has(assetCode.toLowerCase())) { skip('เลขครุภัณฑ์ซ้ำกับแถวก่อนหน้าในไฟล์'); continue; }
      if (assetCode) batchCodes.add(assetCode.toLowerCase());
      const date = parseCsvDate(value('received_date'));
      const fiscalYearText = value('fiscal_year');
      const fiscalYear = fiscalYearText ? Number(fiscalYearText.replace(/[^0-9]/g, '')) : date ? Number(thaiFiscalYear(date)) : null;
      const statusText = value('status');
      const assetType = value('asset_type'), inkModel = value('ink_model'), drumModel = value('drum_model');
      if (isPrinterType(assetType) && (!inkModel || !drumModel)) { skip(`เครื่องพิมพ์ต้องระบุ${!inkModel && !drumModel ? 'หมึกและดรัม' : !inkModel ? 'หมึก' : 'ดรัม'}`); missingPrinterSupplies++; if (assetCode) batchCodes.delete(assetCode.toLowerCase()); continue; }
      const ownDepartments = isDepartmentScoped() ? editableDepartments() : [];
      const department = value('department') || (ownDepartments.length === 1 ? ownDepartments[0] : '');
      const invalid = !canEditDepartment(department) ? (department ? `หน่วยงาน “${department}” ไม่ใช่หน่วยงานที่บัญชีนี้รับผิดชอบ` : 'ไม่ระบุหน่วยงาน') : value('received_date') && !date ? `วันที่ได้รับ “${value('received_date')}” อ่านไม่ได้` : fiscalYearText && !Number.isFinite(fiscalYear) ? `ปีงบประมาณ “${fiscalYearText}” ไม่ถูกต้อง` : statusText && !knownStatuses.has(statusText) ? `สถานะ “${statusText}” ไม่มีในระบบ` : '';
      if (invalid) { skip(invalid); if (assetCode) batchCodes.delete(assetCode.toLowerCase()); continue; }
      const categoryText = value('category');
      previewRows.push({ cells, status: 'new', note: !categoryText ? 'ไม่ระบุหมวดหมู่ · จะบันทึกเป็น อื่น ๆ' : !categoryOption(categoryText) ? `หมวดหมู่ “${categoryText}” ยังไม่มีในตั้งค่าระบบ` : '' });
      pending.push({ asset_code: assetCode || null, name, category: value('category') || 'อื่น ๆ', received_date: date, purchase_date: date, fiscal_year: fiscalYear, location: value('location') || null, department: department || null, floor: value('floor') || null, building: value('building') || null, assignee: value('assignee') || null, status: statusText || 'พร้อมใช้งาน', image_path: value('image_path') || null, brand: value('brand') || null, serial_number: value('serial_number') || null, asset_type: assetType || null, ink_model: inkModel || null, drum_model: drumModel || null, notes: value('details') || null });
    }
    const printerNote = missingPrinterSupplies ? ` (เครื่องพิมพ์ที่ไม่มีข้อมูลหมึก/ดรัม ${missingPrinterSupplies} แถว)` : '';
    const usedColumns = new Set(Object.values(indexes).filter(index => index >= 0));
    if (!await csvPreview({ title: 'นำเข้าครุภัณฑ์จากไฟล์ CSV', fileName: file.name, headers: rows[0], rows: previewRows, usedColumns, confirmLabel: 'นำเข้า' })) return;
    if (!pending.length) return toast(`ไม่มีรายการใหม่ให้นำเข้า · ข้าม ${skipped} แถว${printerNote}`, true);
    if (supabase && session?.user) {
      const records = pending.map(record => ({ ...record, created_by: session.user.id }));
      let { data, error } = await supabase.from('it_assets').insert(records).select();
      if (isMissingPrinterColumnError(error)) ({ data, error } = await supabase.from('it_assets').insert(records.map(withoutPrinterColumns)).select());
      if (error) return toast(`นำเข้าไม่สำเร็จ: ${error.message}`, true);
      assets = [...(data || []), ...assets];
    } else {
      assets = [...pending.map((record, index) => ({ ...record, id: `local-import-${Date.now()}-${index}` })), ...assets];
      saveDemoAssets();
    }
    renderContent(); renderIcons(); toast(`นำเข้าสำเร็จ ${pending.length} รายการ · ข้าม ${skipped} แถว${printerNote}`, Boolean(missingPrinterSupplies));
  } catch (error) { toast(`อ่านไฟล์ CSV ไม่สำเร็จ: ${error.message}`, true); }
}

function canManageAssets() { return can('manageAssets', userRole, Boolean(supabase)); }
async function initializeSession(nextSession) {
  session = nextSession; userRole = null; userFullName = '';
  void checkServiceHealth();
  if (!session) { assets = loadDemoAssets(); systemOptions = loadDemoSystemOptions(); applySystemOptions(); view = 'dashboard'; renderLogin(); return; }
  const { data, error } = await supabase.from('user_roles').select('*').eq('user_id', session.user.id).single();
  if (error || !data || !roleInfo(data.role)) { await supabase.auth.signOut(); session = null; renderLogin(); notifyLogin('บัญชีนี้ยังไม่ได้รับสิทธิ์เข้าระบบ โปรดติดต่อผู้ดูแลระบบสูงสุด', true); return; }
  if (data.is_active === false) { await supabase.auth.signOut(); session = null; renderLogin(); notifyLogin('บัญชีนี้ถูกปิดการใช้งาน โปรดติดต่อผู้ดูแลระบบสูงสุด', true); return; }
  userRole = data.role; userDepartmentIds = (data.department_ids || []).map(String); userFullName = data.full_name || ''; await Promise.all([loadAssets(), loadSystemOptions(), loadMenuVisibility(supabase)]); renderApp();
}

// อ่านทีละ 500 รายการจนครบ เพราะ Supabase จำกัดจำนวนแถวต่อครั้ง
async function fetchAllAssets() {
  const size = 500; const all = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from('it_assets').select('*').order('created_at', { ascending: false }).order('id').range(from, from + size - 1);
    if (error) return { data: null, error };
    all.push(...data); if (data.length < size) return { data: all, error: null };
  }
}
async function loadAssets() { if (!supabase || !session?.user) return; await loadBorrow(supabase).catch(() => {}); const { data, error } = await fetchAllAssets(); if (!error && data) assets = data; else if (error) toast(`โหลดข้อมูลไม่ได้: ${error.message}`, true); }
async function signOut() { if (supabase) await supabase.auth.signOut(); session = null; userRole = null; userFullName = ''; assets = loadDemoAssets(); systemOptions = loadDemoSystemOptions(); applySystemOptions(); view = 'dashboard'; renderLogin(); }
let toastTimer; function toast(message, error = false) { let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.append(el); } el.className = `toast ${error ? 'toast-error' : ''}`; el.innerHTML = `${icon(error ? 'circle-alert' : 'circle-check', 17)}<span>${escapeHtml(message)}</span>`; renderIcons(); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 3000); }

function renderScan() {
  const id = scanTargetId();
  const asset = assets.find(x => String(x.id) === String(id) || (x.asset_code && x.asset_code === id));
  const root = document.querySelector('#app');
  const goHome = () => { clearScanTarget(); view = 'dashboard'; activeNav = 'หน้าแรกแดชบอร์ด'; renderApp(); };
  renderScanPage({ root, asset, infoHtml: asset ? assetInfoGridHtml(asset) : '', icon, renderIcons, escapeHtml, normalizeAssetCategory, statusClass, thaiDateTime, canEdit: canEditAsset(asset),
    onHome: goHome,
    onInspect: () => openInspectionPopup(asset, () => renderScan()),
    onMove: () => openMovePopup(asset, () => renderScan()),
    onHistory: () => openAssetHistoryFor(asset),
    onEdit: () => { clearScanTarget(); view = 'assets'; activeNav = 'ทะเบียนครุภัณฑ์'; renderApp(); openAssetModal(asset); },
    loadImages: box => {
      const paths = asset ? assetImagePaths(asset) : []; if (!paths.length) return;
      box.innerHTML = `<div class="sp-track">${paths.map((p, n) => `<div class="sp-slide"><img class="asset-thumb" data-image-path="${escapeHtml(p)}" alt="ภาพครุภัณฑ์ ${n + 1}" /></div>`).join('')}</div>${paths.length > 1 ? `<button type="button" class="sp-nav prev" aria-label="ภาพก่อนหน้า">${icon('chevron-left', 22)}</button><button type="button" class="sp-nav next" aria-label="ภาพถัดไป">${icon('chevron-right', 22)}</button><div class="sp-dots">${paths.map((_, n) => `<i class="${n ? '' : 'on'}"></i>`).join('')}</div><span class="sp-count">1 / ${paths.length}</span>` : ''}`;
      renderIcons();
      const track = box.querySelector('.sp-track'), dots = [...box.querySelectorAll('.sp-dots i')], count = box.querySelector('.sp-count');
      const cur = () => Math.round(track.scrollLeft / track.clientWidth);
      const go = n => track.scrollTo({ left: Math.max(0, Math.min(paths.length - 1, n)) * track.clientWidth, behavior: 'smooth' });
      track.addEventListener('scroll', () => { const n = cur(); dots.forEach((d, k) => d.classList.toggle('on', k === n)); if (count) count.textContent = `${n + 1} / ${paths.length}`; }, { passive: true });
      box.querySelector('.sp-nav.prev')?.addEventListener('click', e => { e.stopPropagation(); go(cur() - 1); });
      box.querySelector('.sp-nav.next')?.addEventListener('click', e => { e.stopPropagation(); go(cur() + 1); });
      track.addEventListener('click', e => { const img = e.target.closest('img'); if (!img?.src) return; const all = [...track.querySelectorAll('img')].filter(i => i.src); openPhotoViewer(all.map(i => i.src), all.indexOf(img)); });
      loadAssetThumbnails();
    } });
  fillAllocationBox(root, asset);
}

async function boot() { startBackgroundServiceHealthChecks(); if (supabase) { const { data: { session: savedSession } } = await supabase.auth.getSession(); supabase.auth.onAuthStateChange((_event, nextSession) => { setTimeout(() => initializeSession(nextSession), 0); }); if (savedSession) { await initializeSession(savedSession); return; } } renderLogin(); }
boot();
