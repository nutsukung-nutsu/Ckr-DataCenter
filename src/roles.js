// Five access levels. Keep these keys in sync with supabase/migrations/202612150001_four_level_user_roles.sql
// , 202612220001_supply_staff_manages_assets.sql and 202612220002_department_recorders.sql, 202612240004_material_stores.sql (materials)
export const ROLES = [
  { key: 'super_admin', label: 'ผู้ดูแลระบบสูงสุด', short: 'Admin', icon: 'shield-check', tone: 'admin', description: 'จัดการได้ทุกส่วน รวมถึงผู้ใช้งาน สิทธิ์ และตั้งค่าระบบ' },
  { key: 'it_staff', label: 'เจ้าหน้าที่ไอที', short: 'IT', icon: 'monitor-cog', tone: 'it', description: 'เพิ่ม แก้ไข นำเข้าครุภัณฑ์ IT และรายชื่อผู้รับผิดชอบ' },
  { key: 'supply_staff', label: 'เจ้าหน้าที่พัสดุ', short: 'พัสดุ', icon: 'warehouse', tone: 'supply', description: 'จัดการครุภัณฑ์ คลังวัสดุ และตั้งค่าระบบได้ทั้งหมด ยกเว้นผู้ใช้งานและสิทธิ์' },
  { key: 'dept_staff', label: 'ผู้ลงข้อมูลหน่วยงาน', short: 'หน่วยงาน', icon: 'building-2', tone: 'dept', description: 'เพิ่ม แก้ไข ตรวจสอบครุภัณฑ์ และจัดการคลังวัสดุ เฉพาะหน่วยงานที่กำหนดให้' },
  { key: 'viewer', label: 'ผู้ใช้งานทั่วไป', short: 'ทั่วไป', icon: 'user-round', tone: 'viewer', description: 'ดูแดชบอร์ด ทะเบียนครุภัณฑ์ และคลังวัสดุได้อย่างเดียว' },
];

const roleMap = Object.fromEntries(ROLES.map(role => [role.key, role]));
// Older databases may still hold asset_manager until the migration runs; treat it as IT staff.
const normalize = role => (role === 'asset_manager' ? 'it_staff' : role);

export const roleInfo = role => roleMap[normalize(role)] || null;
export const roleLabel = role => roleInfo(role)?.label || 'ยังไม่กำหนดสิทธิ์';

// What each role can do. The database enforces the same rules with RLS.
// scoped = the role has the permission only for the departments assigned to that user (user_roles.department_ids).
export const PERMISSIONS = [
  { key: 'view', label: 'ดูแดชบอร์ด ทะเบียนครุภัณฑ์ และคลังวัสดุ', roles: ['super_admin', 'it_staff', 'supply_staff', 'dept_staff', 'viewer'] },
  { key: 'manageAssets', label: 'เพิ่ม / แก้ไข / นำเข้า CSV ครุภัณฑ์ และอัปโหลดภาพ', roles: ['super_admin', 'it_staff', 'supply_staff'], scoped: ['dept_staff'] },
  { key: 'manageGfmis', label: 'กรอกเลข GFMIS ของครุภัณฑ์', roles: ['super_admin', 'supply_staff'] },
  { key: 'deleteAssets', label: 'ลบครุภัณฑ์', roles: ['super_admin', 'supply_staff'] },
  { key: 'manageMaterialList', label: 'เพิ่มวัสดุ แก้ไขชื่อ และอัปโหลดภาพในรายการกลางของคลังวัสดุ', roles: ['super_admin', 'it_staff', 'supply_staff'] },
  { key: 'manageMaterials', label: 'รับเข้า รับการจัดสรร เบิกจ่าย และนับยอดวัสดุ', roles: ['super_admin', 'supply_staff'], scoped: ['it_staff', 'dept_staff'] },
  { key: 'allocateMaterials', label: 'จัดสรรวัสดุให้หน่วยงานอื่น และยกเลิกก่อนหน่วยงานรับ', roles: ['super_admin', 'supply_staff'], scoped: ['it_staff'] },
  { key: 'importAssignees', label: 'เพิ่ม / นำเข้ารายชื่อผู้รับผิดชอบครุภัณฑ์', roles: ['super_admin', 'it_staff', 'supply_staff'] },
  { key: 'manageSettings', label: 'ตั้งค่าระบบ (หมวดหมู่ สถานะ สถานที่ หน่วยงาน ฯลฯ)', roles: ['super_admin', 'supply_staff'] },
  { key: 'manageMenus', label: 'กำหนดเมนูที่ผู้ลงข้อมูลหน่วยงานและผู้ใช้งานทั่วไปมองเห็น', roles: ['super_admin', 'it_staff', 'supply_staff'] },
  { key: 'manageUsers', label: 'จัดการผู้ใช้งาน กำหนดสิทธิ์ และปิดการใช้งานบัญชี', roles: ['super_admin'] },
];
const permissionMap = Object.fromEntries(PERMISSIONS.map(permission => [permission.key, [...permission.roles, ...(permission.scoped || [])]]));

// hasSupabase=false is the local demo mode, where everything is allowed.
export function can(permission, role, hasSupabase = true) {
  if (!hasSupabase) return true;
  return (permissionMap[permission] || []).includes(normalize(role));
}
