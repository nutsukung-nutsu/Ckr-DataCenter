// รุ่นเครื่องพิมพ์ที่ใช้หมึกหรือดรัมแต่ละรหัสได้ ใช้เติมช่อง "ใช้กับเครื่องพิมพ์รุ่น" ให้อัตโนมัติ
// รหัสเป็นแบบเดียวกับที่ supplyCodes() คืนค่า (เช่น CE285A = 85A, TN-2360 = TN2380)
const list = (prefix, models) => models.split(' ').map(model => `${prefix} ${model}`);
const TN2150 = list('Brother', 'HL-2140 HL-2142 HL-2150N HL-2170W DCP-7040 MFC-7340 MFC-7440N MFC-7840W');
const TN2380 = list('Brother', 'HL-L2320D HL-L2360DN HL-L2365DW DCP-L2520D DCP-L2540DW MFC-L2700D MFC-L2700DW MFC-L2740DW');
const TN1000 = list('Brother', 'HL-1110 HL-1111 HL-1112 HL-1210W DCP-1510 DCP-1512 MFC-1810 MFC-1815 MFC-1910W');
const TN2480 = list('Brother', 'HL-L2370DN HL-L2375DW DCP-L2531DW DCP-L2535DW DCP-L2550DW MFC-L2710DW MFC-L2715DW MFC-L2750DW MFC-L2770DW');
const M227 = ['HP LaserJet Pro M203', 'HP LaserJet Pro MFP M227'];
const M130 = ['HP LaserJet Pro M102', 'HP LaserJet Pro MFP M130'];
const GT = ['HP Smart Tank 400 series', 'HP Smart Tank 500 series', 'HP Smart Tank 600 series', 'HP Smart Tank 700 series', 'HP Ink Tank 100 series', 'HP Ink Tank 300 series', 'HP Ink Tank 400 series', 'HP DeskJet GT 5800 series'];

export const PRINTER_MODELS = {
  '35A': list('HP LaserJet', 'P1005 P1006'),
  '85A': list('HP LaserJet Pro', 'P1102 P1104 P1106 P1107 P1108 P1109 M1132 M1136 M1212 M1217'),
  '30A': M227, '32A': M227, '17A': M130, '19A': M130, GT52: GT, GT53: GT,
  '80A': ['HP LaserJet Pro 400 M401', 'HP LaserJet Pro 400 MFP M425'],
  '145A': ['HP LaserJet Pro 3003', 'HP LaserJet Pro MFP 3101', 'HP LaserJet Pro MFP 3102', 'HP LaserJet Pro MFP 3103'],
  '151A': ['HP LaserJet Pro 4003', 'HP LaserJet Pro MFP 4103'],
  TN451: list('Brother', 'HL-L8260CDN HL-L8360CDW MFC-L8690CDW MFC-L8900CDW'),
  TN267: list('Brother', 'HL-L3230CDN HL-L3270CDW DCP-L3551CDW MFC-L3735CDN MFC-L3750CDW MFC-L3770CDW'),
  TN2150, DR2125: TN2150, TN2380, DR2355: TN2380, TN1000, DR1000: TN1000, TN2480, DR2455: TN2480,
  T5528: ['Toshiba e-STUDIO 5528A', 'Toshiba e-STUDIO 6528A'],
  G14: list('Duplo', 'DP-G205 DP-G215 DP-G225 DP-G305 DP-G315 DP-G325'),
};
