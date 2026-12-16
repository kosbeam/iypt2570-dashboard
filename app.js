(() => {
  const cfg = window.DASHBOARD;
  const main = document.getElementById("main");
  const spectrum = document.getElementById("spectrum");
  const state = { data: null, problem: 0, tab: "plan", status: "", kind: "", query: "" };
  const STORE = "iypt2570-key";
  // ลิงก์เข้าใช้มีรูปแบบ …/#k=KEY เก็บ key ไว้ในเครื่องแล้วลบออกจากแถบที่อยู่
  function takeKeyFromHash() {
    const key = new URLSearchParams(location.hash.slice(1)).get("k");
    if (!key) return false;
    localStorage.setItem(STORE, key);
    history.replaceState(null, "", location.pathname + location.search);
    return true;
  }
  const editLink = document.getElementById("edit");
  const logout = document.getElementById("logout");
  const scope = document.querySelector(".scope");
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => Number(String(v ?? "").replace(/[,\s]/g, "")) || 0;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const isReady = (s) => s === "มีแล้ว" || s === "ยืมได้";

  function lock(message) {
    state.data = null;
    spectrum.innerHTML = "";
    scope.hidden = editLink.hidden = logout.hidden = true;
    document.getElementById("reload").hidden = true;
    document.getElementById("updated").textContent = "";
    main.innerHTML = `<form id="gate" class="gate"><h2>ใส่ key เพื่อเปิดกระดาน</h2>
      <label for="key">ลิงก์เข้าใช้หรือ key ของทีม</label>
      <input id="key" type="password" autocomplete="current-password" required>
      <button type="submit" class="button primary">เปิดกระดาน</button>
      <p class="gate-msg" role="alert">${esc(message || "")}</p>
      <p class="sub">ขอลิงก์เข้าใช้จากผู้ดูแลทีม</p></form>`;
  }

  async function load() {
    const key = localStorage.getItem(STORE);
    if (!cfg.apiUrl) { lock("ยังไม่ได้ตั้งค่า URL ของ Apps Script ใน config.js"); return; }
    if (!key) { lock(); return; }
    document.getElementById("updated").textContent = "กำลังโหลด";
    if (!state.data) main.innerHTML = `<p class="loading">กำลังตรวจ key และอ่านข้อมูล</p>`;
    try {
      // ส่งเป็นข้อความธรรมดา เพื่อให้ Apps Script รับได้โดยไม่ต้อง preflight
      const res = await fetch(cfg.apiUrl, { method: "POST", body: JSON.stringify({ key }) });
      const body = await res.json();
      if (!body.ok) { localStorage.removeItem(STORE); lock("ลิงก์หรือ key นี้ใช้ไม่ได้ อาจถูกรีเซ็ตแล้ว"); return; }
      const { overview, plan, gear, refs } = body;
      editLink.href = body.sheetUrl;
      scope.hidden = editLink.hidden = logout.hidden = false;
      document.getElementById("reload").hidden = false;
      // แถวอุปกรณ์ที่ใช้ร่วมกันมีช่อง "ข้อ" เป็นข้อความ จึงนับเป็น 0
      const gearRows = gear.filter((g) => g["รายการ"]).map((g) => ({ ...g, p: num(g["ข้อ"]) }));
      const problems = overview.filter((o) => num(o["ข้อ"]) > 0).map((o) => {
        const p = num(o["ข้อ"]);
        const mine = gearRows.filter((g) => g.p === p);
        const myRefs = refs.filter((r) => num(r["ข้อ"]) === p);
        return {
          p, th: o["ชื่อไทย"], en: o["ชื่อโจทย์ (EN)"], kit: o["ข้อใน Kit"], ease: o["ความง่าย (1–5)"],
          status: o["สถานะงาน"] || "ยังไม่เริ่ม", owner: o["ผู้รับผิดชอบ"], due: o["กำหนดเสร็จ"],
          plan: plan.find((r) => num(r["ข้อ"]) === p) || {},
          gear: mine, refs: myRefs,
          ready: mine.filter((g) => isReady(g["สถานะ"])).length,
          budget: mine.filter((g) => g["สถานะ"] === "ต้องซื้อ").reduce((s, g) => s + num(g["รวม (บาท)"]), 0),
          read: myRefs.filter((r) => r["สถานะการอ่าน"] === "อ่านแล้ว").length,
        };
      });
      state.data = { problems, shared: gearRows.filter((g) => g.p === 0), gear: gearRows, refs };
      document.getElementById("updated").textContent = `อัปเดตเมื่อ ${new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.`;
      render();
    } catch (err) {
      lock("เชื่อมต่อข้อมูลไม่ได้ ตรวจอินเทอร์เน็ตแล้วใส่ key อีกครั้ง");
    }
  }

  // ความยาวคลื่น → สี (ประมาณ) เรียงข้อ 1–10 จากม่วงไปแดง
  const COLORS = ["#8b5cf6", "#5b6bff", "#2f9bff", "#19c6e0", "#22d39a", "#7ddc3f", "#e6dc35", "#ffb020", "#ff7a2f", "#ff4d4d"];

  function renderSpectrum() {
    spectrum.innerHTML = state.data.problems.map((x, i) => {
      const r = x.gear.length ? x.ready / x.gear.length : 0;
      return `<button type="button" class="line" data-go="${x.p}" aria-pressed="${state.problem === x.p}"
        style="--c:${COLORS[i % 10]};--o:${0.5 + 0.5 * r};--glow:${r}"
        aria-label="ข้อ ${x.p} ${esc(x.th)} อุปกรณ์พร้อม ${x.ready} จาก ${x.gear.length}">
        <i></i><span><b>${x.p}</b><span>${esc(x.th)}</span><small>${x.ready}/${x.gear.length}</small></span></button>`;
    }).join("");
  }

  const statusTag = (s) => `<span class="tag ${isReady(s) ? "ok" : s === "ต้องซื้อ" ? "buy" : ""}">${esc(s || "ยังไม่ตรวจ")}</span>`;
  const baht = (n) => (n ? n.toLocaleString("th-TH") : "–");

  function gearTable(rows) {
    const list = state.status ? rows.filter((g) => (g["สถานะ"] || "ยังไม่ตรวจ") === state.status) : rows;
    const options = ["ยังไม่ตรวจ", "มีแล้ว", "ยืมได้", "ต้องซื้อ", "ไม่ใช้"];
    return `<div class="filters"><label>สถานะ <select id="status"><option value="">ทั้งหมด</option>${options.map((o) => `<option ${o === state.status ? "selected" : ""}>${o}</option>`).join("")}</select></label></div>` +
      (list.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>รายการ</th><th class="num">จำนวน</th><th>แหล่งหา</th><th>สถานะ</th><th class="num">รวม (บาท)</th></tr></thead><tbody>${list.map((g) => `
        <tr><td class="cite"><b>${esc(g["รายการ"])}</b><span class="sub">${esc([g["สเปก/ขนาดที่แนะนำ"], g["ใช้ทำอะไร"]].filter(Boolean).join(" · "))}</span>${g["หมายเหตุ/ความปลอดภัย"] ? `<span class="sub">หมายเหตุ: ${esc(g["หมายเหตุ/ความปลอดภัย"])}</span>` : ""}</td>
        <td class="num" data-label="จำนวน">${esc(g["จำนวน"])} ${esc(g["หน่วย"])}</td>
        <td data-label="แหล่งหา">${esc(g["แหล่งหา"])}<span class="sub">${esc(g["ความสำคัญ"])}</span></td>
        <td>${statusTag(g["สถานะ"])}</td>
        <td class="num" data-label="รวม (บาท)">${baht(num(g["รวม (บาท)"]))}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="empty">ไม่มีรายการในสถานะนี้ เลือก “ทั้งหมด” เพื่อดูรายการอื่น</p>`);
  }

  function refRows(rows) {
    const q = state.query.toLowerCase();
    const list = rows.filter((r) => (!state.kind || r["ประเภท"] === state.kind) && (!q || r["รายการอ้างอิง"].toLowerCase().includes(q)));
    if (!list.length) return `<p class="empty">ไม่พบรายการ ลองลบคำค้นหรือเลือกประเภทอื่น</p>`;
    return `<p class="empty">แสดง ${list.length} รายการ</p><div class="table-wrap"><table class="stack"><thead><tr><th>รายการ</th><th>ประเภท</th><th>สถานะ</th></tr></thead><tbody>${list.map((r) => {
      const url = /^https?:\/\//.test(r["ลิงก์"]) ? r["ลิงก์"] : "";
      return `<tr><td class="cite">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(r["รายการอ้างอิง"])}</a>` : esc(r["รายการอ้างอิง"])}</td>
        <td data-label="ประเภท">${esc(r["ประเภท"])}</td><td>${statusTag(r["สถานะการอ่าน"] === "อ่านแล้ว" ? "มีแล้ว" : "").replace(/>[^<]*</, `>${esc(r["สถานะการอ่าน"] || "ยังไม่อ่าน")}<`)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }

  function refsPanel(rows) {
    const kinds = [...new Set(rows.map((r) => r["ประเภท"]))];
    return `<div class="filters"><input id="query" type="search" placeholder="ค้นชื่อเรื่องหรือผู้แต่ง" aria-label="ค้นหารายการอ้างอิง" value="${esc(state.query)}">
      <label>ประเภท <select id="kind"><option value="">ทั้งหมด</option>${kinds.map((k) => `<option ${k === state.kind ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></label></div>
      <div id="refs">${refRows(rows)}</div>`;
  }

  function renderOverview() {
    const { problems, shared, gear, refs } = state.data;
    const ready = gear.filter((g) => isReady(g["สถานะ"])).length;
    const budget = gear.filter((g) => g["สถานะ"] === "ต้องซื้อ").reduce((s, g) => s + num(g["รวม (บาท)"]), 0);
    return `<ul class="totals"><li><strong>${ready}/${gear.length}</strong>อุปกรณ์พร้อมแล้ว</li><li><strong>${baht(budget)}</strong>บาทที่ต้องซื้อ</li><li><strong>${refs.filter((r) => r["สถานะการอ่าน"] === "อ่านแล้ว").length}/${refs.length}</strong>อ้างอิงที่อ่านแล้ว</li></ul>
      <div class="table-wrap"><table class="stack"><thead><tr><th>โจทย์</th><th>สถานะงาน</th><th>ผู้รับผิดชอบ</th><th>กำหนดเสร็จ</th><th>อุปกรณ์พร้อม</th><th class="num">ต้องซื้อ (บาท)</th><th class="num">อ่านแล้ว</th></tr></thead><tbody>
      ${problems.map((x) => `<tr data-go="${x.p}"><td><button type="button" class="link-btn" data-go="${x.p}">${x.p}. ${esc(x.th)}</button><span class="sub">${esc(x.en)}</span></td>
        <td data-label="สถานะงาน">${esc(x.status)}</td><td data-label="ผู้รับผิดชอบ">${esc(x.owner || "ยังไม่กำหนด")}</td><td data-label="กำหนดเสร็จ">${esc(x.due || "ยังไม่กำหนด")}</td>
        <td data-label="อุปกรณ์พร้อม">${x.ready}/${x.gear.length}<div class="bar"><i style="width:${pct(x.ready, x.gear.length)}%"></i></div></td>
        <td class="num" data-label="ต้องซื้อ (บาท)">${baht(x.budget)}</td><td class="num" data-label="อ่านแล้ว">${x.read}/${x.refs.length}</td></tr>`).join("")}
      </tbody></table></div>
      <h3 style="margin:32px 0 12px">อุปกรณ์ที่ใช้ร่วมกันทุกข้อ</h3>${gearTable(shared)}`;
  }

  function renderProblem(x) {
    const tabs = [["plan", "แผนการทดลอง"], ["gear", `อุปกรณ์ ${x.gear.length}`], ["refs", `อ้างอิง ${x.refs.length}`]];
    const fields = ["ฟิสิกส์ที่ต้องศึกษา", "ตัวแปรหลักที่จะเปลี่ยน", "สิ่งที่ต้องวัด", "การทดลองแรก", "ข้อควรระวัง/ความปลอดภัย", "อ้างอิงใน Kit (หน้า)"];
    const panel = state.tab === "gear" ? gearTable(x.gear) : state.tab === "refs" ? refsPanel(x.refs)
      : `<dl class="plan">${fields.map((f) => `<dt>${f}</dt><dd>${esc(x.plan[f] || "ยังไม่ได้กรอก")}</dd>`).join("")}</dl>`;
    return `<div class="problem-head"><div><h2>ข้อ ${x.p} ${esc(x.th)}</h2><p>${esc(x.en)}</p></div><button type="button" data-go="0">กลับไปดูทุกข้อ</button></div>
      <ul class="facts"><li>สถานะ: ${esc(x.status)}</li><li>ผู้รับผิดชอบ: ${esc(x.owner || "ยังไม่กำหนด")}</li><li>กำหนดเสร็จ: ${esc(x.due || "ยังไม่กำหนด")}</li><li>ความง่าย: ${esc(x.ease)} จาก 5</li></ul>
      <div class="tabs" role="tablist">${tabs.map(([k, label]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${state.tab === k}">${label}</button>`).join("")}</div>
      <div role="tabpanel">${panel}</div>`;
  }

  function render() {
    renderSpectrum();
    const x = state.data.problems.find((p) => p.p === state.problem);
    main.innerHTML = x ? renderProblem(x) : renderOverview();
  }

  function go(p) {
    Object.assign(state, { problem: p, tab: "plan", status: "", kind: "", query: "" });
    history.replaceState(null, "", p ? `#p=${p}` : location.pathname + location.search);
    render();
  }

  document.addEventListener("click", (e) => {
    if (!state.data) return;
    if (e.target.closest("a")) return;
    const goEl = e.target.closest("[data-go]");
    const tabEl = e.target.closest("[data-tab]");
    if (goEl) {
      const line = goEl.classList.contains("line"), p = Number(goEl.dataset.go);
      go(line && p === state.problem ? 0 : p);
      if (line && innerWidth <= 820) main.scrollIntoView({ block: "start" });
    }
    else if (tabEl) { state.tab = tabEl.dataset.tab; state.status = ""; render(); }
  });
  main.addEventListener("change", (e) => {
    if (e.target.id === "status") { state.status = e.target.value; render(); document.getElementById("status")?.focus(); }
    if (e.target.id === "kind") {
      state.kind = e.target.value;
      document.getElementById("refs").innerHTML = refRows(state.data.problems.find((p) => p.p === state.problem).refs);
    }
  });
  main.addEventListener("input", (e) => {
    if (e.target.id !== "query") return;
    state.query = e.target.value;
    document.getElementById("refs").innerHTML = refRows(state.data.problems.find((p) => p.p === state.problem).refs);
  });
  document.getElementById("reload").addEventListener("click", load);
  logout.addEventListener("click", () => { localStorage.removeItem(STORE); lock(); });
  main.addEventListener("submit", (e) => {
    e.preventDefault();
    const key = document.getElementById("key").value.trim().split("#k=").pop();
    if (!key) return;
    localStorage.setItem(STORE, key);
    load();
  });

  takeKeyFromHash();
  state.problem = Number(new URLSearchParams(location.hash.slice(1)).get("p")) || 0;
  addEventListener("hashchange", () => { if (takeKeyFromHash()) { state.data = null; load(); } });
  load();
})();
