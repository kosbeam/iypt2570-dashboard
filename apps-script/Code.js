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

// ---------------------------------------------------------------- เว็บ

// ช่องที่แก้จากเว็บได้เท่านั้น ชนิด: text, number, date หรือรายการตัวเลือก
const SHEETS = {
  overview: {
    name: 'ภาพรวม', head: 4, last: 16, id: 'ชื่อไทย',
    edit: {
      'สถานะงาน': ['ยังไม่เริ่ม', 'เตรียมอุปกรณ์', 'ทดลองเบื้องต้น', 'เก็บข้อมูล', 'วิเคราะห์', 'เสร็จ'],
      'ผู้รับผิดชอบ': 'text', 'กำหนดเสร็จ': 'date',
    },
  },
  plan: {
    name: 'แผนรายข้อ', head: 1, id: 'ชื่อโจทย์',
    edit: {
      'ฟิสิกส์ที่ต้องศึกษา': 'text', 'ตัวแปรหลักที่จะเปลี่ยน': 'text', 'สิ่งที่ต้องวัด': 'text',
      'การทดลองแรก': 'text', 'ข้อควรระวัง/ความปลอดภัย': 'text',
    },
  },
  gear: {
    name: 'อุปกรณ์', head: 1, id: 'รายการ',
    edit: {
      'หมวด': ['อุปกรณ์หลัก', 'เครื่องมือวัด', 'วัสดุสิ้นเปลือง', 'ซอฟต์แวร์', 'ความปลอดภัย'],
      'รายการ': 'text', 'สเปก/ขนาดที่แนะนำ': 'text', 'จำนวน': 'number', 'หน่วย': 'text', 'ใช้ทำอะไร': 'text',
      'ความสำคัญ': ['จำเป็น', 'เสริม'], 'แหล่งหา': 'text',
      'สถานะ': ['ยังไม่ตรวจ', 'มีแล้ว', 'ยืมได้', 'ต้องซื้อ', 'ไม่ใช้'],
      'ราคา/หน่วย (บาท)': 'number', 'หมายเหตุ/ความปลอดภัย': 'text',
    },
  },
  refs: {
    name: 'อ้างอิง_Kit', head: 1, id: 'รายการอ้างอิง',
    edit: { 'สถานะการอ่าน': ['ยังไม่อ่าน', 'กำลังอ่าน', 'อ่านแล้ว'] },
  },
};

class UserError extends Error {}

// { key }                                             → อ่านทั้งหมด
// { key, id, action:'update', sheet, row, was, values } → แก้หนึ่งแถว
// { key, id, action:'addGear', problem, values }        → เพิ่มอุปกรณ์
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents) || {}; } catch (err) {}
  const real = PropertiesService.getScriptProperties().getProperty(KEY_PROP);
  if (!real || String(body.key || '') !== real) {
    Utilities.sleep(1000); // ชะลอการเดา key
    return json({ ok: false });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    if (body.action) write(ss, body);
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: err instanceof UserError ? err.message : 'บันทึกลง Sheet ไม่สำเร็จ ลองอีกครั้ง' });
  }
  const out = { ok: true };
  Object.keys(SHEETS).forEach((k) => { out[k] = rows(ss, SHEETS[k]); });
  return json(out);
}

function write(ss, body) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new UserError('มีคนกำลังบันทึกอยู่ ลองอีกครั้ง');
  try {
    // กดซ้ำหรือเน็ตหลุดระหว่างทาง คำขอเดิมจะไม่ถูกบันทึกสองครั้ง
    const cache = CacheService.getScriptCache();
    const id = 'req-' + String(body.id || '').slice(0, 60);
    if (cache.get(id)) return;
    if (body.action === 'update') updateRow(ss, body);
    else if (body.action === 'addGear') addGear(ss, body);
    else throw new UserError('ไม่รู้จักคำสั่งนี้');
    SpreadsheetApp.flush();
    cache.put(id, '1', 3600);
  } finally {
    lock.releaseLock();
  }
}

function updateRow(ss, body) {
  const conf = Object.prototype.hasOwnProperty.call(SHEETS, body.sheet) ? SHEETS[body.sheet] : null;
  if (!conf) throw new UserError('ไม่รู้จักตารางนี้');
  const sheet = ss.getSheetByName(conf.name);
  const head = header(sheet, conf);
  const row = Number(body.row);
  if (!Number.isInteger(row) || row <= conf.head || row > (conf.last || sheet.getLastRow())) throw new UserError('ไม่พบแถวนี้ใน Sheet');
  const current = sheet.getRange(row, col(head, conf.id)).getDisplayValue().trim();
  if (!current || current !== String(body.was || '')) throw new UserError('แถวนี้ใน Sheet เปลี่ยนไปแล้ว รีเฟรชหน้าเว็บแล้วแก้ใหม่');
  put(ss, sheet, head, row, clean(conf, body.values));
}

function addGear(ss, body) {
  const conf = SHEETS.gear;
  const values = clean(conf, body.values);
  if (!values['รายการ']) throw new UserError('กรอกชื่ออุปกรณ์ก่อน');
  const p = Number(body.problem);
  const problem = rows(ss, SHEETS.overview).find((o) => Number(o['ข้อ']) === p);
  if (p !== 0 && !problem) throw new UserError('ไม่พบโจทย์ข้อนี้');

  const sheet = ss.getSheetByName(conf.name);
  const head = header(sheet, conf);
  // ทำสำเนาแถวสุดท้าย เพื่อให้ได้รูปแบบ ตัวเลือก และสูตรรวมเงินเหมือนเดิม แล้วค่อยล้างข้อมูล
  const last = sheet.getLastRow();
  sheet.insertRowAfter(last);
  const row = last + 1;
  sheet.getRange(last, 1, 1, head.length).copyTo(sheet.getRange(row, 1, 1, head.length));
  Object.keys(conf.edit).forEach((name) => sheet.getRange(row, col(head, name)).clearContent());
  sheet.getRange(row, col(head, 'ข้อ')).setValue(p || 'ทุกข้อ');
  sheet.getRange(row, col(head, 'โจทย์')).setValue(p ? problem['ชื่อไทย'] : 'ใช้ร่วมกันทุกข้อ');
  put(ss, sheet, head, row, Object.assign({ 'สถานะ': 'ยังไม่ตรวจ' }, values));
}

// ตรวจทุกช่องก่อนเขียน ช่องที่ไม่อยู่ในรายการแก้ได้จะถูกปฏิเสธ
function clean(conf, values) {
  const out = {};
  Object.keys(values || {}).forEach((name) => {
    const type = Object.prototype.hasOwnProperty.call(conf.edit, name) ? conf.edit[name] : null;
    if (!type) throw new UserError('แก้ช่องนี้จากเว็บไม่ได้');
    const v = String(values[name] == null ? '' : values[name]).trim();
    if (Array.isArray(type)) {
      if (type.indexOf(v) < 0) throw new UserError('เลือก' + name + 'จากรายการ');
    } else if (type === 'number') {
      if (v !== '' && !(Number(v) >= 0 && Number(v) < 1e9)) throw new UserError(name + ' ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
    } else if (type === 'date') {
      if (v !== '' && !/^20\d\d-\d\d-\d\d$/.test(v)) throw new UserError(name + ' ไม่ใช่วันที่ที่ถูกต้อง');
    } else if (v.length > 2000) throw new UserError(name + ' ยาวเกิน 2,000 ตัวอักษร');
    if (name === conf.id && !v) throw new UserError('ช่อง' + name + 'ว่างไม่ได้');
    out[name] = v;
  });
  if (!Object.keys(out).length) throw new UserError('ไม่มีข้อมูลให้บันทึก');
  return out;
}

function put(ss, sheet, head, row, values) {
  Object.keys(values).forEach((name) => {
    const cell = sheet.getRange(row, col(head, name));
    const v = values[name];
    const conf = Object.keys(SHEETS).map((k) => SHEETS[k]).find((c) => c.name === sheet.getName());
    const type = conf.edit[name];
    if (v === '') cell.clearContent();
    else if (type === 'number') cell.setValue(Number(v));
    else if (type === 'date') cell.setValue(Utilities.parseDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
    else if (Array.isArray(type)) cell.setValue(v);
    // rich text เก็บเป็นตัวอักษรตรง ๆ ข้อความที่ขึ้นต้นด้วย = จึงไม่กลายเป็นสูตร
    else cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(v).build());
  });
}

function header(sheet, conf) {
  return sheet.getRange(conf.head, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map((h) => h.trim());
}

function col(head, name) {
  const i = head.indexOf(name);
  if (i < 0) throw new UserError('ไม่พบคอลัมน์ ' + name + ' ใน Sheet');
  return i + 1;
}

// แต่ละแถวมี _row = เลขแถวใน Sheet ส่วนช่องวันที่มี "<ชื่อช่อง>_iso" สำหรับฟอร์ม
function rows(ss, conf) {
  const sheet = ss.getSheetByName(conf.name);
  const last = conf.last || sheet.getLastRow();
  const range = sheet.getRange(conf.head, 1, last - conf.head + 1, sheet.getLastColumn());
  const shown = range.getDisplayValues();
  const head = shown[0].map((h) => h.trim());
  const dates = Object.keys(conf.edit).filter((n) => conf.edit[n] === 'date');
  const raw = dates.length ? range.getValues() : null;
  const out = [];
  for (let i = 1; i < shown.length; i++) {
    if (!shown[i].some((c) => c !== '')) continue;
    const o = { _row: conf.head + i };
    head.forEach((h, j) => { if (h) o[h] = shown[i][j].trim(); });
    dates.forEach((n) => {
      const v = raw[i][head.indexOf(n)];
      o[n + '_iso'] = v instanceof Date ? Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '';
    });
    out.push(o);
  }
  return out;
}

function json(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
