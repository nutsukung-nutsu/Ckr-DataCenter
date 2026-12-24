// ไอคอนและสีของหมวดหมู่/ประเภทวัสดุ ใช้ร่วมกันในหน้าคลังวัสดุและหน้าตั้งค่า
const TYPE_ICONS = { หมึกพิมพ์: 'printer', ดรัม: 'cylinder', กระดาษ: 'file-text', กาวและเทป: 'sticky-note', ปากกาและดินสอ: 'pencil', ซองเอกสาร: 'mail', แฟ้มและจัดเก็บเอกสาร: 'folder', คลิปและลวดเย็บ: 'paperclip', กรรไกรและคัตเตอร์: 'scissors', ตรายางและตลับชาด: 'stamp', สมุดและทะเบียน: 'notebook' };
export const typeIcon = type => TYPE_ICONS[type] || 'package';
const CATEGORIES = [[/คอมพิวเตอร์/, 'monitor', '#1a7fc4'], [/สำนักงาน/, 'briefcase', '#0e8a80'], [/โสตทัศน/, 'projector', '#7257c7'], [/ความสะอาด/, 'spray-can', '#2f9560'], [/ไฟฟ้า/, 'zap', '#b9770e'], [/ก่อสร้าง|ช่าง/, 'hammer', '#b4552d'], [/แพทย์|พยาบาล|วิทยาศาสตร์/, 'stethoscope', '#c2456b']];
export const categoryLook = name => { const hit = CATEGORIES.find(([pattern]) => pattern.test(name)); return { icon: hit?.[1] || 'package', color: hit?.[2] || '#5b7780' }; };
