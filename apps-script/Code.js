// key เก็บใน Script Properties ไม่อยู่ในชีตและไม่อยู่ใน GitHub
// วิธีเดียวกับ dashboard ระบบลงทะเบียน QR:
//   showDashboardLink()  ดูลิงก์ปัจจุบัน ไม่เปลี่ยน key
//   rotateDashboardKey() สร้าง key ใหม่ ลิงก์เก่าใช้ไม่ได้ทันที
// รันจาก editor แล้วดูลิงก์ใน Execution log หรือกดจากเมนู Dashboard ในชีต

const SITE = 'https://kosbeam.github.io/iypt2570-dashboard/';
const KEY_PROP = 'DASHBOARD_KEY';
const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 ตัว ตัด I O 0 1 ที่อ่านสับสน

function rotateDashboardKey() {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  const key = bytes.map((b) => TOKEN_ALPHABET.charAt(b & 31)).join('');
  PropertiesService.getScriptProperties().setProperty(KEY_PROP, key);
  const link = SITE + '#k=' + key;
  Logger.log('ลิงก์ dashboard ใหม่ (ลิงก์เก่าใช้ไม่ได้แล้ว):\n' + link);
  return link;
}

function showDashboardLink() {
  const key = PropertiesService.getScriptProperties().getProperty(KEY_PROP);
  if (!key) return rotateDashboardKey();
  const link = SITE + '#k=' + key;
  Logger.log('ลิงก์ dashboard:\n' + link);
  return link;
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Dashboard')
    .addItem('ดูลิงก์เข้าใช้', 'menuShowLink')
    .addItem('รีเซ็ต key (ยกเลิกลิงก์เก่า)', 'menuRotateKey')
    .addToUi();
}

function menuShowLink() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('ลิงก์เข้าใช้ (ใครมีลิงก์นี้จะเปิดดูได้)', showDashboardLink(), ui.ButtonSet.OK);
}

function menuRotateKey() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.alert('รีเซ็ต key?', 'ลิงก์เก่าที่แจกไปแล้วจะใช้ไม่ได้ทันที', ui.ButtonSet.OK_CANCEL);
  if (answer === ui.Button.OK) ui.alert('ลิงก์ใหม่', rotateDashboardKey(), ui.ButtonSet.OK);
}

function doPost(e) {
  let given = '';
  try { given = String(JSON.parse(e.postData.contents).key || ''); } catch (err) {}
  const real = PropertiesService.getScriptProperties().getProperty(KEY_PROP);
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
