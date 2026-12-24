-- รายการวัสดุ 119 รายการจากไฟล์ "รายการพัสดุ.xlsx" (ไฟล์มีเฉพาะชื่อ จึงยังไม่มียอด ให้ลงยอดในหน้า "นับยอด")
-- รันซ้ำได้: รายการที่มีรหัสหรือชื่อนี้อยู่แล้วจะไม่ถูกเพิ่มซ้ำ และยอดเดิมไม่เปลี่ยน
begin;

-- ตัวเลือกในหน้าตั้งค่าระบบ: ถ้ายังไม่เคยบันทึกหมวดนั้น ให้บันทึกค่าเริ่มต้นของระบบไปด้วย เพื่อไม่ให้ค่าเริ่มต้นหายไป
with wanted(option_type, defaults, extra) as (values
  ('material_categories', array['วัสดุสำนักงาน', 'วัสดุคอมพิวเตอร์', 'อุปกรณ์โสตทัศนูปกรณ์', 'วัสดุทำความสะอาด'], array['วัสดุคอมพิวเตอร์', 'วัสดุสำนักงาน']),
  ('material_units', array['ชิ้น', 'กล่อง', 'ตลับ', 'ขวด', 'รีม', 'ม้วน', 'ชุด', 'เส้น'], array['กล่อง', 'ก้อน', 'ขวด', 'ชุด', 'ซอง', 'ด้าม', 'ตลับ', 'ม้วน', 'รีม', 'หลอด', 'ห่อ', 'อัน', 'เครื่อง', 'เล่ม', 'แท่ง', 'แผ่น', 'ใบ'])
), picked as (
  select w.option_type, d.v, d.n from wanted w, unnest(w.defaults) with ordinality d(v, n)
  where not exists (select 1 from public.system_options o where o.option_type = w.option_type)
  union all
  select w.option_type, e.v, 100 + e.n from wanted w, unnest(w.extra) with ordinality e(v, n)
)
insert into public.system_options (option_type, value, sort_order)
select option_type, v, min(n)::integer from picked group by option_type, v
on conflict (option_type, value) do nothing;

create temporary table seed_materials (sku text, name text, category text, material_type text, unit text, reserved_for text, compatible_models text) on commit drop;
insert into seed_materials values
  ('COM-001', 'หมึก Hp CE4 35A', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet P1005, HP LaserJet P1006'),
  ('COM-002', 'หมึก Hp CE2 85A', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet Pro P1102, HP LaserJet Pro P1104, HP LaserJet Pro P1106, HP LaserJet Pro P1107, HP LaserJet Pro P1108, HP LaserJet Pro P1109, HP LaserJet Pro M1132, HP LaserJet Pro M1136, HP LaserJet Pro M1212, HP LaserJet Pro M1217'),
  ('COM-003', 'หมึก Hp CF2 30A', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet Pro M203, HP LaserJet Pro MFP M227'),
  ('COM-004', 'หมึก Hp CF2 17A', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet Pro M102, HP LaserJet Pro MFP M130'),
  ('COM-005', 'หมึก HP GT53 (1W22AA)', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ขวด', null, 'HP Smart Tank 400 series, HP Smart Tank 500 series, HP Smart Tank 600 series, HP Smart Tank 700 series, HP Ink Tank 100 series, HP Ink Tank 300 series, HP Ink Tank 400 series, HP DeskJet GT 5800 series'),
  ('COM-006', 'หมึก HP GT52 (สีฟ้า)', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ขวด', null, 'HP Smart Tank 400 series, HP Smart Tank 500 series, HP Smart Tank 600 series, HP Smart Tank 700 series, HP Ink Tank 100 series, HP Ink Tank 300 series, HP Ink Tank 400 series, HP DeskJet GT 5800 series'),
  ('COM-007', 'หมึก HP GT52 (สีแดงม่วง)', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ขวด', null, 'HP Smart Tank 400 series, HP Smart Tank 500 series, HP Smart Tank 600 series, HP Smart Tank 700 series, HP Ink Tank 100 series, HP Ink Tank 300 series, HP Ink Tank 400 series, HP DeskJet GT 5800 series'),
  ('COM-008', 'หมึก HP GT52 (สีเหลือง)', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ขวด', null, 'HP Smart Tank 400 series, HP Smart Tank 500 series, HP Smart Tank 600 series, HP Smart Tank 700 series, HP Ink Tank 100 series, HP Ink Tank 300 series, HP Ink Tank 400 series, HP DeskJet GT 5800 series'),
  ('COM-009', 'หมึก TN-451 BK', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L8260CDN, Brother HL-L8360CDW, Brother MFC-L8690CDW, Brother MFC-L8900CDW'),
  ('COM-010', 'หมึก TN-451 C', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L8260CDN, Brother HL-L8360CDW, Brother MFC-L8690CDW, Brother MFC-L8900CDW'),
  ('COM-011', 'หมึก TN-451 M', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L8260CDN, Brother HL-L8360CDW, Brother MFC-L8690CDW, Brother MFC-L8900CDW'),
  ('COM-012', 'หมึก TN-451 Y', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L8260CDN, Brother HL-L8360CDW, Brother MFC-L8690CDW, Brother MFC-L8900CDW'),
  ('COM-013', 'หมึก HP CF2 80A', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet Pro 400 M401, HP LaserJet Pro 400 MFP M425'),
  ('COM-014', 'หมึก HP laserjet 145 (w1450A)', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet Pro 3003, HP LaserJet Pro MFP 3101, HP LaserJet Pro MFP 3102, HP LaserJet Pro MFP 3103'),
  ('COM-015', 'หมึก HP laserjet 151A สีดำ', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'HP LaserJet Pro 4003, HP LaserJet Pro MFP 4103'),
  ('COM-016', 'หมึก Brother-TN2150', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-2140, Brother HL-2142, Brother HL-2150N, Brother HL-2170W, Brother DCP-7040, Brother MFC-7340, Brother MFC-7440N, Brother MFC-7840W'),
  ('COM-017', 'หมึก Brother-TN2380', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L2320D, Brother HL-L2360DN, Brother HL-L2365DW, Brother DCP-L2520D, Brother DCP-L2540DW, Brother MFC-L2700D, Brother MFC-L2700DW, Brother MFC-L2740DW'),
  ('COM-018', 'หมึก Brother-TN1000', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-1110, Brother HL-1111, Brother HL-1112, Brother HL-1210W, Brother DCP-1510, Brother DCP-1512, Brother MFC-1810, Brother MFC-1815, Brother MFC-1910W'),
  ('COM-019', 'หมึก Brother TN2480', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L2370DN, Brother HL-L2375DW, Brother DCP-L2531DW, Brother DCP-L2535DW, Brother DCP-L2550DW, Brother MFC-L2710DW, Brother MFC-L2715DW, Brother MFC-L2750DW, Brother MFC-L2770DW'),
  ('COM-020', 'หมึก TN-267 BK', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L3230CDN, Brother HL-L3270CDW, Brother DCP-L3551CDW, Brother MFC-L3735CDN, Brother MFC-L3750CDW, Brother MFC-L3770CDW'),
  ('COM-021', 'หมึก TN-263 C', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L3230CDN, Brother HL-L3270CDW, Brother DCP-L3551CDW, Brother MFC-L3735CDN, Brother MFC-L3750CDW, Brother MFC-L3770CDW'),
  ('COM-022', 'หมึก TN-263 M', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L3230CDN, Brother HL-L3270CDW, Brother DCP-L3551CDW, Brother MFC-L3735CDN, Brother MFC-L3750CDW, Brother MFC-L3770CDW'),
  ('COM-023', 'หมึก TN-263 Y', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Brother HL-L3230CDN, Brother HL-L3270CDW, Brother DCP-L3551CDW, Brother MFC-L3735CDN, Brother MFC-L3750CDW, Brother MFC-L3770CDW'),
  ('COM-024', 'หมึก T-5528P (เครื่องถ่ายเอกสาร) (พัสดุ)', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'ตลับ', null, 'Toshiba e-STUDIO 5528A, Toshiba e-STUDIO 6528A'),
  ('COM-025', 'Drump HP CF232A', 'วัสดุคอมพิวเตอร์', 'ดรัม', 'ชุด', null, 'HP LaserJet Pro M203, HP LaserJet Pro MFP M227'),
  ('COM-026', 'Drump HP CF219A', 'วัสดุคอมพิวเตอร์', 'ดรัม', 'ชุด', null, 'HP LaserJet Pro M102, HP LaserJet Pro MFP M130'),
  ('COM-027', 'Drump DR-1000 Brother', 'วัสดุคอมพิวเตอร์', 'ดรัม', 'ชุด', null, 'Brother HL-1110, Brother HL-1111, Brother HL-1112, Brother HL-1210W, Brother DCP-1510, Brother DCP-1512, Brother MFC-1810, Brother MFC-1815, Brother MFC-1910W'),
  ('COM-028', 'Drump DR-2125 Brother', 'วัสดุคอมพิวเตอร์', 'ดรัม', 'ชุด', null, 'Brother HL-2140, Brother HL-2142, Brother HL-2150N, Brother HL-2170W, Brother DCP-7040, Brother MFC-7340, Brother MFC-7440N, Brother MFC-7840W'),
  ('COM-029', 'Drump DR-2380 Brother', 'วัสดุคอมพิวเตอร์', 'ดรัม', 'ชุด', null, 'Brother HL-L2320D, Brother HL-L2360DN, Brother HL-L2365DW, Brother DCP-L2520D, Brother DCP-L2540DW, Brother MFC-L2700D, Brother MFC-L2700DW, Brother MFC-L2740DW'),
  ('COM-030', 'Drump DR-2455 Brother', 'วัสดุคอมพิวเตอร์', 'ดรัม', 'ชุด', null, 'Brother HL-L2370DN, Brother HL-L2375DW, Brother DCP-L2531DW, Brother DCP-L2535DW, Brother DCP-L2550DW, Brother MFC-L2710DW, Brother MFC-L2715DW, Brother MFC-L2750DW, Brother MFC-L2770DW'),
  ('COM-031', 'หมึก Duplo รุ่น G14 Black (24 กล่องเล็ก/ 1 ลัง)เครื่อง copyprint', 'วัสดุคอมพิวเตอร์', 'หมึกพิมพ์', 'กล่อง', null, 'Duplo DP-G205, Duplo DP-G215, Duplo DP-G225, Duplo DP-G305, Duplo DP-G315, Duplo DP-G325'),
  ('OFF-001', 'กระดาษ A4 70 แกรม', 'วัสดุสำนักงาน', 'กระดาษ', 'รีม', null, null),
  ('OFF-002', 'กระดาษ A4 80 แกรม Double A', 'วัสดุสำนักงาน', 'กระดาษ', 'รีม', 'งานทะเบียนและรายงานผล', null),
  ('OFF-003', 'กระดาษ Xerox F14 80 แกรม', 'วัสดุสำนักงาน', 'กระดาษ', 'รีม', null, null),
  ('OFF-004', 'กระดาษปกการ์ด 120 แกรม A4 สีเขียว', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-005', 'กระดาษปกการ์ด 120 แกรม A4 สีชมพู', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-006', 'กระดาษปกการ์ด 120 แกรม A4 สีเหลือง', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-007', 'กระดาษปกการ์ด 120 แกรม A4 สีฟ้า', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-008', 'กระดาษปกการ์ด 180 แกรม A4 สีเขียว', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-009', 'กระดาษปกการ์ด 180 แกรม A4 สีฟ้า', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-010', 'กระดาษปกการ์ด 180 แกรม A4 สีชมพู', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-011', 'กระดาษปกการ์ด 180 แกรม A4 สีเหลือง', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-012', 'กระดาษปกการ์ดขาว KTV A4 180 แกรม สีขาว เควัน', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-013', 'กระดาษคำตอบอัตโนมัติ (60ข้อ)', 'วัสดุสำนักงาน', 'กระดาษ', 'แผ่น', 'งานทะเบียนและรายงานผล', null),
  ('OFF-014', 'กระดาษคำตอบอัตโนมัติ (80ข้อ)', 'วัสดุสำนักงาน', 'กระดาษ', 'แผ่น', 'งานทะเบียนและรายงานผล', null),
  ('OFF-015', 'กระดาษคำตอบอัตโนมัติ (120ข้อ)', 'วัสดุสำนักงาน', 'กระดาษ', 'แผ่น', 'งานทะเบียนและรายงานผล', null),
  ('OFF-016', 'กระดาษไขแม่พิมพ์ รุ่น CPMT15', 'วัสดุสำนักงาน', 'กระดาษ', 'ม้วน', 'งานทะเบียนและรายงานผล', null),
  ('OFF-017', 'กระดาษกาวย่น 2 นิ้ว สีชมพู', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-018', 'กระดาษกาวย่น 2 นิ้ว สีเขียว', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-019', 'กระดาษกาวย่น 2 นิ้ว สีครีม', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-020', 'กระดาษกาวย่น 2 นิ้ว สีเหลือง', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-021', 'กระดาษกาวย่น 1.5 นิ้ว สีชมพู', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-022', 'กระดาษกาวย่น 1.5 นิ้ว สีเขียว', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-023', 'กระดาษกาวย่น 1.5 นิ้ว สีครีม', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-024', 'กระดาษกาวย่น 1.5 นิ้ว สีเหลือง', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-025', 'กระดาษคาร์บอน สีน้ำเงิน', 'วัสดุสำนักงาน', 'กระดาษ', 'กล่อง', null, null),
  ('OFF-026', 'กระดาษสติ๊กเกอร์ สีเขียว ขนาด A4', 'วัสดุสำนักงาน', 'กระดาษ', 'ห่อ', null, null),
  ('OFF-027', 'กรรไกรตัดกระดาษ ขนาด 8 นิ้ว', 'วัสดุสำนักงาน', 'กรรไกรและคัตเตอร์', 'อัน', null, null),
  ('OFF-028', 'กรรไกรตัดกระดาษ ขนาด 6 นิ้ว', 'วัสดุสำนักงาน', 'กรรไกรและคัตเตอร์', 'อัน', null, null),
  ('OFF-029', 'กาวน้ำใส 30 CC ตราม้า', 'วัสดุสำนักงาน', 'กาวและเทป', 'ขวด', null, null),
  ('OFF-030', 'กาว 2 หน้า บาง 1 นิ้ว', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-031', 'กาว 2 หน้า บาง 0.5 นิ้ว', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-032', 'กาว UHU 21g', 'วัสดุสำนักงาน', 'กาวและเทป', 'แท่ง', null, null),
  ('OFF-033', 'เครื่องคิดเลข (12หลัก)', 'วัสดุสำนักงาน', 'อื่น ๆ', 'เครื่อง', null, null),
  ('OFF-034', 'คลิปหนีบกระดาษ สีดำ เบอร์ 108 (12 ตัว/กล่อง)', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-035', 'คลิปหนีบกระดาษ สีดำ เบอร์ 109 (12 ตัว/กล่อง)', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-036', 'คลิปหนีบกระดาษ สีดำ เบอร์ 110 (12 ตัว/กล่อง)', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-037', 'คลิปหนีบกระดาษ สีดำ เบอร์ 112 (12 ตัว/กล่อง)', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-038', 'คลิปหนีบกระดาษ สีดำ เบอร์ 113 (12 ตัว/กล่อง)', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-039', 'เชือกขาว-แดง', 'วัสดุสำนักงาน', 'อื่น ๆ', 'ม้วน', null, null),
  ('OFF-040', 'ซองราชการ พับ 4 สีขาว มีครุฑสีขาว', 'วัสดุสำนักงาน', 'ซองเอกสาร', 'ซอง', null, null),
  ('OFF-041', 'ซองน้ำตาลพับ 2 ครึ่ง A4 มีครุฑ', 'วัสดุสำนักงาน', 'ซองเอกสาร', 'ซอง', null, null),
  ('OFF-042', 'ซองน้ำตาล A4 ขยายข้าง มีครุฑ', 'วัสดุสำนักงาน', 'ซองเอกสาร', 'ซอง', null, null),
  ('OFF-043', 'ซองน้ำตาล A4 ไม่ขยายข้าง มีครุฑ', 'วัสดุสำนักงาน', 'ซองเอกสาร', 'ซอง', null, null),
  ('OFF-044', 'ซองน้ำตาล F14 ขยายข้าง (ใหญ่)', 'วัสดุสำนักงาน', 'ซองเอกสาร', 'ซอง', null, null),
  ('OFF-045', 'ซองถนอมเอกสาร', 'วัสดุสำนักงาน', 'ซองเอกสาร', 'ซอง', null, null),
  ('OFF-046', 'ดินสอ 2B', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'แท่ง', 'งานทะเบียนและรายงานผล', null),
  ('OFF-047', 'ตลับชาด No.2 สีน้ำเงิน', 'วัสดุสำนักงาน', 'ตรายางและตลับชาด', 'ตลับ', null, null),
  ('OFF-048', 'ตลับชาด No.2 สีแดง', 'วัสดุสำนักงาน', 'ตรายางและตลับชาด', 'ตลับ', null, null),
  ('OFF-049', 'ตัวแม็กซ์เย็บกระดาษ No.10', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'อัน', null, null),
  ('OFF-050', 'ตัวแม็กซ์เย็บกระดาษ HD50', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'อัน', null, null),
  ('OFF-051', 'ตรายาง วันที่ ไทย (๑/๑/๖๙)', 'วัสดุสำนักงาน', 'ตรายางและตลับชาด', 'อัน', null, null),
  ('OFF-052', 'ตรายาง วันที่ อารบิค (1/1/69)', 'วัสดุสำนักงาน', 'ตรายางและตลับชาด', 'อัน', null, null),
  ('OFF-053', 'เทปใส ขนาด 1 นิ้ว', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-054', 'เทปใส ขนาด 2 นิ้ว', 'วัสดุสำนักงาน', 'กาวและเทป', 'ม้วน', null, null),
  ('OFF-055', 'แท่นตัดเทปใส แกน 1 นิ้ว', 'วัสดุสำนักงาน', 'กาวและเทป', 'อัน', null, null),
  ('OFF-056', 'แท่นตัดเทปใส แกน 2 นิ้ว', 'วัสดุสำนักงาน', 'กาวและเทป', 'อัน', null, null),
  ('OFF-057', 'ปากกาเขียนไวท์บอร์ด สีน้ำเงิน', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ด้าม', null, null),
  ('OFF-058', 'ปากกาเขียนไวท์บอร์ด สีแดง', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ด้าม', null, null),
  ('OFF-059', 'ปากกาเขียนไวท์บอร์ด สีดำ', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ด้าม', null, null),
  ('OFF-060', 'ปากกาเคมี 2 หัว สีน้ำเงิน', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ด้าม', null, null),
  ('OFF-061', 'ปากกาเคมี 2 หัว สีแดง', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ด้าม', null, null),
  ('OFF-062', 'ปากกาเคมี 2 หัว สีดำ', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ด้าม', null, null),
  ('OFF-063', 'ยางลบดินสอ', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'ก้อน', 'งานทะเบียนและรายงานผล', null),
  ('OFF-064', 'ลวดเย็บกระดาษ No.10', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-065', 'ลวดเย็บกระดาษ No.35', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-066', 'ลวดเย็บกระดาษ 88R (กลาง)', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-067', 'ลวดเสียบกระดาษ', 'วัสดุสำนักงาน', 'คลิปและลวดเย็บ', 'กล่อง', null, null),
  ('OFF-068', 'ลิ้นแฟ้ม', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'กล่อง', null, null),
  ('OFF-069', 'น้ำหมึกเติมตลับชาด สีแดง', 'วัสดุสำนักงาน', 'ตรายางและตลับชาด', 'ขวด', null, null),
  ('OFF-070', 'น้ำหมึกเติมตลับชาด สีน้ำเงิน', 'วัสดุสำนักงาน', 'ตรายางและตลับชาด', 'ขวด', null, null),
  ('OFF-071', 'ใบมีดคัตเตอร์ใหญ่', 'วัสดุสำนักงาน', 'กรรไกรและคัตเตอร์', 'หลอด', null, null),
  ('OFF-072', 'ใบมีดคัตเตอร์เล็ก', 'วัสดุสำนักงาน', 'กรรไกรและคัตเตอร์', 'หลอด', null, null),
  ('OFF-073', 'มีดคัตเตอร์ใหญ่', 'วัสดุสำนักงาน', 'กรรไกรและคัตเตอร์', 'อัน', null, null),
  ('OFF-074', 'มีดคัตเตอร์เล็กแบบเหล็ก', 'วัสดุสำนักงาน', 'กรรไกรและคัตเตอร์', 'อัน', null, null),
  ('OFF-075', 'สมุดบันทึก NO.5 มุมมัน 70 g', 'วัสดุสำนักงาน', 'สมุดและทะเบียน', 'เล่ม', null, null),
  ('OFF-076', 'สมุดบัญชี แบบ 2224', 'วัสดุสำนักงาน', 'สมุดและทะเบียน', 'เล่ม', null, null),
  ('OFF-077', 'สมุดบัญชี แบบ 2220', 'วัสดุสำนักงาน', 'สมุดและทะเบียน', 'เล่ม', null, null),
  ('OFF-078', 'สมุดมุมมัน 4/100', 'วัสดุสำนักงาน', 'สมุดและทะเบียน', 'เล่ม', null, null),
  ('OFF-079', 'สมุดทะเบียนรับ', 'วัสดุสำนักงาน', 'สมุดและทะเบียน', 'เล่ม', null, null),
  ('OFF-080', 'สมุดทะเบียนส่ง', 'วัสดุสำนักงาน', 'สมุดและทะเบียน', 'เล่ม', null, null),
  ('OFF-081', 'ไส้ Praker Rallerball สีน้ำเงิน (ขนาด เส้น 0.5)', 'วัสดุสำนักงาน', 'ปากกาและดินสอ', 'อัน', null, null),
  ('OFF-082', 'แฟ้มเสนอเซ็น สีม่วง', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'เล่ม', null, null),
  ('OFF-083', 'แฟ้มเสนอเซ็น สีเขียว', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'เล่ม', null, null),
  ('OFF-084', 'แฟ้มเสนอเซ็น สีแดง', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'เล่ม', null, null),
  ('OFF-085', 'แฟ้มเสนอเซ็น สีเหลือง', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'เล่ม', null, null),
  ('OFF-086', 'แฟ้มเสนอเซ็น สีส้ม', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'เล่ม', null, null),
  ('OFF-087', 'แฟ้มเสนอเซ็น สีน้ำเงิน', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'เล่ม', null, null),
  ('OFF-088', 'ลังเก็บเอกสาร (พลาสติก)', 'วัสดุสำนักงาน', 'แฟ้มและจัดเก็บเอกสาร', 'ใบ', null, null);

insert into public.system_options (option_type, value, sort_order, department_id)
select 'material_types', s.material_type, case when s.material_type = 'อื่น ๆ' then 999 else min(s.n)::integer end, c.id
from (select material_type, category, row_number() over () as n from seed_materials) s
join public.system_options c on c.option_type = 'material_categories' and c.value = s.category
group by s.material_type, c.id
on conflict (option_type, value) do nothing;

-- เทียบชื่อโดยไม่สนช่องว่าง ตัวพิมพ์เล็กใหญ่ และคำว่า HP เช่น "หมึก CE285A" คือ "หมึก Hp CE2 85A"
create or replace function pg_temp.name_key(p text) returns text language sql immutable as
$$ select regexp_replace(regexp_replace(lower(p), '\s+', '', 'g'), '^หมึกhp', 'หมึก') $$;

update public.inventory_materials m
set material_type = coalesce(m.material_type, s.material_type), reserved_for = coalesce(m.reserved_for, s.reserved_for),
  compatible_models = coalesce(m.compatible_models, s.compatible_models)
from seed_materials s
where m.sku = s.sku or pg_temp.name_key(m.name) = pg_temp.name_key(s.name);

insert into public.inventory_materials (sku, name, category, material_type, unit, reserved_for, compatible_models)
select s.sku, s.name, s.category, s.material_type, s.unit, s.reserved_for, s.compatible_models
from seed_materials s
where not exists (
  select 1 from public.inventory_materials m
  where m.sku = s.sku or pg_temp.name_key(m.name) = pg_temp.name_key(s.name)
);

commit;

select category as "หมวดหมู่", count(*) as "จำนวนรายการ" from public.inventory_materials group by category order by category;
