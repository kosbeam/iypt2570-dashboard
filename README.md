# กระดานเตรียมโจทย์ IYPT 2570

เว็บ dashboard แบบอ่านอย่างเดียว (HTML/CSS/JS ล้วน) เปิดด้วยลิงก์เข้าใช้ (`…/#k=KEY`) จึงจะเห็นข้อมูล

ข้อมูลอยู่ใน Google Sheet ส่วนตัว เว็บขอข้อมูลผ่าน Apps Script (`apps-script/Code.js`)
ซึ่งตรวจ key ฝั่งเซิร์ฟเวอร์ก่อนส่งข้อมูล

- ดูลิงก์: เมนู Dashboard ใน Sheet หรือรัน `showDashboardLink`
- รีเซ็ต key: เมนูเดียวกัน หรือรัน `rotateDashboardKey`
- URL ของ web app ตั้งที่ `config.js`
