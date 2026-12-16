// วางโค้ดนี้ใน Apps Script ของ Google Sheet (ส่วนขยาย > Apps Script)
// key เก็บใน Script Properties ไม่อยู่ในชีตและไม่อยู่ใน GitHub

const SITE = 'https://kosbeam.github.io/iypt2570-dashboard/';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Dashboard')
    .addItem('ดูลิงก์เข้าใช้', 'showLink')
    .addItem('รีเซ็ตลิงก์ (ยกเลิกลิงก์เก่า)', 'resetKey')
    .addToUi();
}

// สุ่ม 32 ตัวอักษร ตัดตัวที่อ่านสับสน (I, O, 0, 1) ออก
function newKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  return bytes.map((b) => chars[(b + 256) % 32]).join('');
}

function resetKey() {
  const key = newKey();
  PropertiesService.getScriptProperties().setProperty('KEY', key);
  alertLink('สร้างลิงก์ใหม่แล้ว ลิงก์เก่าใช้ไม่ได้', key);
}

function showLink() {
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key) return resetKey();
  alertLink('ลิงก์เข้าใช้ (ใครมีลิงก์นี้จะเปิดดูได้)', key);
}

function alertLink(title, key) {
  const ui = SpreadsheetApp.getUi();
  ui.alert(title, SITE + '#k=' + key, ui.ButtonSet.OK);
}

function doPost(e) {
  let given = '';
  try { given = String(JSON.parse(e.postData.contents).key || ''); } catch (err) {}
  const real = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!real || given !== real) {
    Utilities.sleep(1000); // ชะลอการเดา key
    return json({ ok: false });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return json({
    ok: true,
    sheetUrl: ss.getUrl(),
    overview: rows(ss, 'ภาพรวม', 'A4:H16'),
    plan: rows(ss, 'แผนรายข้อ'),
    gear: rows(ss, 'อุปกรณ์'),
    refs: rows(ss, 'อ้างอิง_Kit'),
  });
}

function rows(ss, name, a1) {
  const sheet = ss.getSheetByName(name);
  if (!sheet) return [];
  const values = (a1 ? sheet.getRange(a1) : sheet.getDataRange()).getDisplayValues();
  const head = values.shift().map(String);
  return values
    .filter((r) => r.some((c) => c !== ''))
    .map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), String(r[i]).trim()])));
}

function json(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
