# กระดานเตรียมโจทย์ IYPT 2570

เว็บ dashboard (HTML/CSS/JS ล้วน) แก้ข้อมูลและเพิ่มอุปกรณ์จากเว็บแล้วบันทึกลง Google Sheet เปิดด้วยลิงก์เข้าใช้ (`…/#k=KEY`) จึงจะเห็นข้อมูล

ข้อมูลอยู่ใน Google Sheet ส่วนตัว เว็บขอข้อมูลผ่าน Apps Script (`apps-script/Code.js`)
ซึ่งตรวจ key ฝั่งเซิร์ฟเวอร์ก่อนส่งข้อมูล

- ดูลิงก์: เมนู Dashboard ใน Sheet หรือรัน `showDashboardLink`
- รีเซ็ต key: เมนูเดียวกัน หรือรัน `rotateDashboardKey`
- URL ของ web app ตั้งที่ `config.js`
- ใครมีลิงก์เข้าใช้จะแก้ข้อมูลได้ ช่องที่แก้ได้กำหนดใน `SHEETS` ของ `apps-script/Code.js`
- อัปเดต Apps Script: `clasp push` แล้ว `clasp update-deployment <deploymentId>` เพื่อให้ URL เดิมใช้โค้ดใหม่
