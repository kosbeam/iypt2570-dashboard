// Google Sheet ที่เว็บอ่านข้อมูล (ต้องตั้งแชร์เป็น "ทุกคนที่มีลิงก์ – ผู้มีสิทธิ์อ่าน")
window.DASHBOARD = {
  sheetId: "1WCs4ajxDmzxYANfKJwO8msxI04iAZvO29Z4b7pBsqHA",
  csvUrl(sheet, range) {
    const q = new URLSearchParams({ tqx: "out:csv", sheet, headers: "1" });
    if (range) q.set("range", range);
    return `https://docs.google.com/spreadsheets/d/${this.sheetId}/gviz/tq?${q}`;
  },
};
