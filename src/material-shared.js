// รายการกลาง: ชื่อ ภาพ และรายละเอียดของวัสดุมีชุดเดียว ใช้ร่วมกันทุกหน่วยงาน
// ส่วนยอดคงเหลือ ขั้นต่ำ และสถานที่จัดเก็บเป็นของคลังแต่ละหน่วยงาน
const LIST_FIELDS = ['sku', 'name', 'category', 'material_type', 'unit', 'reserved_for', 'compatible_models', 'description', 'image_path', 'image_data', 'created_at', 'updated_at'];
const STOCK_FIELDS = ['quantity', 'minimum_quantity', 'location', 'counted_at'];
const EMPTY_STOCK = { quantity: 0, minimum_quantity: 0, location: null, counted_at: null };
const pick = (row, fields) => Object.fromEntries(fields.filter(field => row[field] !== undefined).map(field => [field, row[field]]));

const rowId = (listId, department) => `${listId}@${department}`;
export const sharedPart = record => pick(record, LIST_FIELDS);
export const stockPart = record => pick(record, STOCK_FIELDS);

// หนึ่งแถวต่อหนึ่งวัสดุในแต่ละคลัง คลังที่ยังไม่เคยลงยอดก็มีรายการครบ
export function rowsForStores(list, stock, departments) {
  const held = new Map(stock.map(row => [rowId(row.list_id, row.department), row]));
  return departments.flatMap(department => list.map(entry => {
    const id = rowId(entry.id, department);
    const own = held.get(id) || {};
    return { ...sharedPart(entry), ...EMPTY_STOCK, ...stockPart(own), id: own.id || id, list_id: entry.id, department };
  }));
}
// แยกแถวกลับเป็นรายการกลางและยอดของแต่ละคลัง
export function splitRows(rows) {
  const list = new Map(); const stock = [];
  rows.forEach(row => {
    if (!list.has(row.list_id)) list.set(row.list_id, { id: row.list_id, ...sharedPart(row) });
    if (row.counted_at || Number(row.quantity) || Number(row.minimum_quantity) || row.location) stock.push({ list_id: row.list_id, department: row.department, ...stockPart(row) });
  });
  return { list: [...list.values()], stock };
}
// คลังที่ยังไม่เคยมีวัสดุนี้ยังไม่มีแถวในฐานข้อมูล รหัสแถวจึงเป็นแบบชั่วคราว
export const notOpened = item => String(item.id).includes('@');
export const sameInAllStores = (rows, item) => rows.filter(row => row.list_id === item.list_id);
