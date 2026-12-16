// วางโค้ดนี้ใน Apps Script ของ Google Sheet (ส่วนขยาย > Apps Script)
// key เก็บใน Script Properties ไม่อยู่ในชีตและไม่อยู่ใน GitHub

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Dashboard')
    .addItem('ดู key ปัจจุบัน', 'showKey')
    .addItem('รีเซ็ต key', 'resetKey')
    .addToUi();
}

function resetKey() {
  const key = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
  PropertiesService.getScriptProperties().setProperty('KEY', key);
  SpreadsheetApp.getUi().alert('key ใหม่ (key เก่าใช้ไม่ได้แล้ว)', key, SpreadsheetApp.getUi().ButtonSet.OK);
}

function showKey() {
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key) return resetKey();
  SpreadsheetApp.getUi().alert('key ปัจจุบัน', key, SpreadsheetApp.getUi().ButtonSet.OK);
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
