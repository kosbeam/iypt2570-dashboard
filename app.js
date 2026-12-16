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
  const scope = document.querySelector(".scope");
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => Number(String(v ?? "").replace(/[,\s]/g, "")) || 0;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const isReady = (s) => s === "มีแล้ว" || s === "ยืมได้";

  function lock(message) {
    state.data = null;
    spectrum.innerHTML = "";
    scope.hidden = true;
    document.getElementById("updated").textContent = "";
    main.innerHTML = `<p class="loading" role="alert">${esc(message)}</p>`;
  }

  async function call(payload) {
    // ส่งเป็นข้อความธรรมดา เพื่อให้ Apps Script รับได้โดยไม่ต้อง preflight
    const res = await fetch(cfg.apiUrl, { method: "POST", body: JSON.stringify({ key: localStorage.getItem(STORE), ...payload }) });
    const body = await res.json();
    if (!body.ok && !body.error) {
      localStorage.removeItem(STORE);
      dialog.close();
      lock("ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากผู้ดูแลทีม");
      throw Object.assign(new Error("locked"), { locked: true });
    }
    if (!body.ok) throw Object.assign(new Error(body.error), { shown: true });
    return body;
  }

  function ingest({ overview, plan, gear, refs }) {
    // แถวอุปกรณ์ที่ใช้ร่วมกันมีช่อง "ข้อ" เป็นข้อความ จึงนับเป็น 0
    const gearRows = gear.filter((g) => g["รายการ"]).map((g) => ({ ...g, p: num(g["ข้อ"]) }));
    const problems = overview.filter((o) => num(o["ข้อ"]) > 0).map((o) => {
      const p = num(o["ข้อ"]);
      const mine = gearRows.filter((g) => g.p === p);
      const myRefs = refs.filter((r) => num(r["ข้อ"]) === p);
      const iso = o["กำหนดเสร็จ_iso"];
      return {
        p, src: o, th: o["ชื่อไทย"], en: o["ชื่อโจทย์ (EN)"], ease: o["ความง่าย (1–5)"],
        status: o["สถานะงาน"] || "ยังไม่เริ่ม", owner: o["ผู้รับผิดชอบ"],
        due: iso ? new Date(`${iso}T00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : o["กำหนดเสร็จ"],
        plan: plan.find((r) => num(r["ข้อ"]) === p) || {},
        gear: mine, refs: myRefs,
        ready: mine.filter((g) => isReady(g["สถานะ"])).length,
        budget: mine.filter((g) => g["สถานะ"] === "ต้องซื้อ").reduce((s, g) => s + num(g["รวม (บาท)"]), 0),
        read: myRefs.filter((r) => r["สถานะการอ่าน"] === "อ่านแล้ว").length,
      };
    });
    state.data = { problems, shared: gearRows.filter((g) => g.p === 0), gear: gearRows, refs };
    document.getElementById("updated").textContent = `อัปเดตเมื่อ ${new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.`;
    scope.hidden = false;
    render();
  }

  async function load() {
    if (!cfg.apiUrl) { lock("ยังไม่ได้ตั้งค่า URL ของ Apps Script ใน config.js"); return; }
    if (!localStorage.getItem(STORE)) { lock("เปิดกระดานด้วยลิงก์ที่ได้จากผู้ดูแลทีม"); return; }
    document.getElementById("updated").textContent = "กำลังโหลด";
    if (!state.data) main.innerHTML = `<p class="loading">กำลังอ่านข้อมูล</p>`;
    try { ingest(await call({})); }
    catch (err) { if (!err.locked) lock("เชื่อมต่อข้อมูลไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้านี้"); }
  }

  // ---------- แก้ไขและบันทึกลง Sheet
  const WORK = ["ยังไม่เริ่ม", "เตรียมอุปกรณ์", "ทดลองเบื้องต้น", "เก็บข้อมูล", "วิเคราะห์", "เสร็จ"];
  const GEAR = ["ยังไม่ตรวจ", "มีแล้ว", "ยืมได้", "ต้องซื้อ", "ไม่ใช้"];
  const READ = ["ยังไม่อ่าน", "กำลังอ่าน", "อ่านแล้ว"];
  const FORMS = {
    overview: { id: "ชื่อไทย", fields: [["สถานะงาน", WORK], ["ผู้รับผิดชอบ", "text"], ["กำหนดเสร็จ", "date"]] },
    plan: { id: "ชื่อโจทย์", fields: ["ฟิสิกส์ที่ต้องศึกษา", "ตัวแปรหลักที่จะเปลี่ยน", "สิ่งที่ต้องวัด", "การทดลองแรก", "ข้อควรระวัง/ความปลอดภัย"].map((f) => [f, "area"]) },
    gear: { id: "รายการ", fields: [["รายการ", "text"], ["สเปก/ขนาดที่แนะนำ", "area"], ["ใช้ทำอะไร", "area"], ["จำนวน", "number"], ["หน่วย", "text"],
      ["ราคา/หน่วย (บาท)", "number"], ["สถานะ", GEAR], ["หมวด", ["อุปกรณ์หลัก", "เครื่องมือวัด", "วัสดุสิ้นเปลือง", "ซอฟต์แวร์", "ความปลอดภัย"]],
      ["ความสำคัญ", ["จำเป็น", "เสริม"]], ["แหล่งหา", "text"], ["หมายเหตุ/ความปลอดภัย", "area"]] },
    refs: { id: "รายการอ้างอิง", fields: [["สถานะการอ่าน", READ]] },
  };
  const dialog = document.getElementById("editor");
  const toastEl = document.getElementById("toast");
  let editing = null, toastTimer = 0;

  function toast(text, bad) {
    toastEl.textContent = text;
    toastEl.className = bad ? "toast bad" : "toast";
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    if (text !== "กำลังบันทึก") toastTimer = setTimeout(() => { toastEl.hidden = true; }, bad ? 8000 : 3000);
  }
  const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const failText = (err) => (err.shown ? err.message : "บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง");
  const options = (list, value) => (list.includes(value) ? list : [value, ...list]).map((o) => `<option value="${esc(o)}" ${o === value ? "selected" : ""}>${esc(o || "ยังไม่ได้เลือก")}</option>`).join("");
  const findRow = (sheet, row) => sheet === "overview" ? state.data.problems.find((x) => x.src._row === row)?.src
    : sheet === "plan" ? state.data.problems.find((x) => x.plan._row === row)?.plan
    : state.data[sheet].find((r) => r._row === row);

  // ค่าที่แสดงในฟอร์ม: วันที่ใช้รูปแบบ ISO ตัวเลขเอาจุลภาคออก
  const fieldValue = (src, name, type) => type === "date" ? src[`${name}_iso`] || "" : type === "number" ? String(src[name] ?? "").replace(/,/g, "") : src[name] ?? "";

  function openEditor(opts) {
    const src = opts.src || { "จำนวน": "1", "สถานะ": "ยังไม่ตรวจ", "หมวด": "อุปกรณ์หลัก", "ความสำคัญ": "จำเป็น" };
    editing = { ...opts, src, reqId: newId() };
    dialog.innerHTML = `<form class="editor" novalidate><h2>${esc(opts.title)}</h2>${opts.sub ? `<p class="sub">${esc(opts.sub)}</p>` : ""}
      <div class="fields">${FORMS[opts.sheet].fields.map(([name, type], i) => {
        const v = fieldValue(src, name, type), at = `id="f${i}" name="${esc(name)}"`;
        const input = Array.isArray(type) ? `<select ${at}>${options(type, v)}</select>`
          : type === "area" ? `<textarea ${at} rows="${opts.sheet === "plan" ? 4 : 2}" maxlength="2000">${esc(v)}</textarea>`
          : `<input ${at} type="${type}" value="${esc(v)}" ${type === "number" ? 'min="0" step="any" inputmode="decimal"' : type === "text" ? 'maxlength="2000"' : ""}>`;
        return `<div class="field ${type === "area" || name === "รายการ" ? "wide" : ""}"><label for="f${i}">${esc(name)}</label>${input}</div>`;
      }).join("")}</div>
      <div class="editor-actions"><p class="editor-msg" role="alert"></p><button type="button" data-close>ยกเลิก</button><button type="submit" class="button primary">${opts.add ? "เพิ่มอุปกรณ์" : "บันทึก"}</button></div></form>`;
    dialog.showModal();
  }

  async function submitEditor(form) {
    const msg = form.querySelector(".editor-msg"), btn = form.querySelector("[type=submit]");
    const bad = [...form.elements].find((el) => el.willValidate && !el.checkValidity());
    if (bad) { msg.textContent = `ตรวจช่อง “${bad.name}” ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไปหรือวันที่ที่ถูกต้อง`; bad.focus(); return; }
    const { sheet, src, add, problem, reqId } = editing;
    const values = {};
    for (const [name, type] of FORMS[sheet].fields) {
      const v = form.elements[name].value.trim();
      if (add ? v : v !== String(fieldValue(src, name, type)).trim()) values[name] = v;
    }
    const idField = FORMS[sheet].id;
    if (idField in form.elements && !form.elements[idField].value.trim()) { msg.textContent = "กรอกชื่ออุปกรณ์ก่อน"; form.elements[idField].focus(); return; }
    if (!Object.keys(values).length) { dialog.close(); return; }
    msg.textContent = ""; btn.disabled = true;
    const label = btn.textContent; btn.textContent = "กำลังบันทึก";
    try {
      const body = await call(add ? { id: reqId, action: "addGear", problem, values }
        : { id: reqId, action: "update", sheet, row: src._row, was: src[idField], values });
      if (add) state.status = "";
      dialog.close();
      ingest(body);
      toast(add ? "เพิ่มอุปกรณ์ลง Sheet แล้ว" : "บันทึกลง Sheet แล้ว");
    } catch (err) {
      if (err.locked) return;
      msg.textContent = failText(err);
      btn.disabled = false; btn.textContent = label;
    }
  }

  // เปลี่ยนสถานะจากตารางโดยตรง บันทึกทันที
  async function quickSave(select) {
    const { sheet, field } = select.dataset, row = Number(select.dataset.row), src = findRow(sheet, row);
    select.disabled = true;
    toast("กำลังบันทึก");
    try {
      ingest(await call({ id: newId(), action: "update", sheet, row, was: src[FORMS[sheet].id], values: { [field]: select.value } }));
      toast("บันทึกลง Sheet แล้ว");
    } catch (err) {
      if (err.locked) return;
      select.disabled = false; select.value = src[field];
      toast(failText(err), true);
    }
  }

  dialog.addEventListener("submit", (e) => { e.preventDefault(); submitEditor(e.target); });
  dialog.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) dialog.close(); });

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

  const tone = (s) => (isReady(s) || s === "อ่านแล้ว" ? "ok" : s === "ต้องซื้อ" || s === "กำลังอ่าน" ? "buy" : "");
  const statusSelect = (sheet, r, field, list) => {
    const v = r[field] || list[0];
    return `<select class="tag ${tone(v)}" data-sheet="${sheet}" data-row="${r._row}" data-field="${field}" aria-label="${field} ${esc(r[FORMS[sheet].id])}">${options(list, v)}</select>`;
  };
  const baht = (n) => (n ? n.toLocaleString("th-TH") : "–");

  function gearTable(rows, problem) {
    const list = state.status ? rows.filter((g) => (g["สถานะ"] || "ยังไม่ตรวจ") === state.status) : rows;
    return `<div class="filters"><label>สถานะ <select id="status"><option value="">ทั้งหมด</option>${GEAR.map((o) => `<option ${o === state.status ? "selected" : ""}>${o}</option>`).join("")}</select></label>
      <button type="button" class="button primary" data-add="${problem}">เพิ่มอุปกรณ์</button></div>` +
      (list.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>รายการ</th><th class="num">จำนวน</th><th>แหล่งหา</th><th>สถานะ</th><th class="num">รวม (บาท)</th><th><span class="vh">แก้ไข</span></th></tr></thead><tbody>${list.map((g) => `
        <tr><td class="cite"><b>${esc(g["รายการ"])}</b><span class="sub">${esc([g["สเปก/ขนาดที่แนะนำ"], g["ใช้ทำอะไร"]].filter(Boolean).join(" · "))}</span>${g["หมายเหตุ/ความปลอดภัย"] ? `<span class="sub">หมายเหตุ: ${esc(g["หมายเหตุ/ความปลอดภัย"])}</span>` : ""}</td>
        <td class="num" data-label="จำนวน">${esc(g["จำนวน"])} ${esc(g["หน่วย"])}</td>
        <td data-label="แหล่งหา">${esc(g["แหล่งหา"])}<span class="sub">${esc(g["ความสำคัญ"])}</span></td>
        <td>${statusSelect("gear", g, "สถานะ", GEAR)}</td>
        <td class="num" data-label="รวม (บาท)">${baht(num(g["รวม (บาท)"]))}</td>
        <td><button type="button" class="link-btn" data-edit="gear" data-row="${g._row}" aria-label="แก้ไข ${esc(g["รายการ"])}">แก้ไข</button></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="empty">ไม่มีรายการในสถานะนี้ เลือก “ทั้งหมด” เพื่อดูรายการอื่น</p>`);
  }

  function refRows(rows) {
    const q = state.query.toLowerCase();
    const list = rows.filter((r) => (!state.kind || r["ประเภท"] === state.kind) && (!q || r["รายการอ้างอิง"].toLowerCase().includes(q)));
    if (!list.length) return `<p class="empty">ไม่พบรายการ ลองลบคำค้นหรือเลือกประเภทอื่น</p>`;
    return `<p class="empty">แสดง ${list.length} รายการ</p><div class="table-wrap"><table class="stack"><thead><tr><th>รายการ</th><th>ประเภท</th><th>สถานะ</th></tr></thead><tbody>${list.map((r) => {
      const url = /^https?:\/\//.test(r["ลิงก์"]) ? r["ลิงก์"] : "";
      return `<tr><td class="cite">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(r["รายการอ้างอิง"])}</a>` : esc(r["รายการอ้างอิง"])}</td>
        <td data-label="ประเภท">${esc(r["ประเภท"])}</td><td>${statusSelect("refs", r, "สถานะการอ่าน", READ)}</td></tr>`;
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
      <h3 style="margin:32px 0 12px">อุปกรณ์ที่ใช้ร่วมกันทุกข้อ</h3>${gearTable(shared, 0)}`;
  }

  function renderProblem(x) {
    const tabs = [["plan", "แผนการทดลอง"], ["gear", `อุปกรณ์ ${x.gear.length}`], ["refs", `อ้างอิง ${x.refs.length}`]];
    const fields = ["ฟิสิกส์ที่ต้องศึกษา", "ตัวแปรหลักที่จะเปลี่ยน", "สิ่งที่ต้องวัด", "การทดลองแรก", "ข้อควรระวัง/ความปลอดภัย", "อ้างอิงใน Kit (หน้า)"];
    const panel = state.tab === "gear" ? gearTable(x.gear, x.p) : state.tab === "refs" ? refsPanel(x.refs)
      : `<p class="plan-edit"><button type="button" data-edit="plan" data-row="${x.plan._row}">แก้แผนการทดลอง</button></p><dl class="plan">${fields.map((f) => `<dt>${f}</dt><dd>${esc(x.plan[f] || "ยังไม่ได้กรอก")}</dd>`).join("")}</dl>`;
    return `<div class="problem-head"><div><h2>ข้อ ${x.p} ${esc(x.th)}</h2><p>${esc(x.en)}</p></div><button type="button" data-go="0">กลับไปดูทุกข้อ</button></div>
      <ul class="facts"><li>สถานะ: ${esc(x.status)}</li><li>ผู้รับผิดชอบ: ${esc(x.owner || "ยังไม่กำหนด")}</li><li>กำหนดเสร็จ: ${esc(x.due || "ยังไม่กำหนด")}</li><li>ความง่าย: ${esc(x.ease)} จาก 5</li><li><button type="button" class="link-btn" data-edit="overview" data-row="${x.src._row}">แก้สถานะและผู้รับผิดชอบ</button></li></ul>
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
    const editEl = e.target.closest("[data-edit]");
    const addEl = e.target.closest("[data-add]");
    if (editEl) {
      const sheet = editEl.dataset.edit, src = findRow(sheet, Number(editEl.dataset.row));
      openEditor({ sheet, src, title: { gear: "แก้ไขอุปกรณ์", plan: "แก้แผนการทดลอง", overview: "แก้สถานะและผู้รับผิดชอบ" }[sheet], sub: sheet === "gear" ? "" : src[FORMS[sheet].id] });
      return;
    }
    if (addEl) {
      const p = Number(addEl.dataset.add), x = state.data.problems.find((q) => q.p === p);
      openEditor({ sheet: "gear", add: true, problem: p, title: "เพิ่มอุปกรณ์", sub: x ? `ข้อ ${p} ${x.th}` : "ใช้ร่วมกันทุกข้อ" });
      return;
    }
    if (goEl) {
      const line = goEl.classList.contains("line"), p = Number(goEl.dataset.go);
      go(line && p === state.problem ? 0 : p);
      if (line && innerWidth <= 820) main.scrollIntoView({ block: "start" });
    }
    else if (tabEl) { state.tab = tabEl.dataset.tab; state.status = ""; render(); }
  });
  main.addEventListener("change", (e) => {
    if (e.target.dataset.field) { quickSave(e.target); return; }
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
  takeKeyFromHash();
  state.problem = Number(new URLSearchParams(location.hash.slice(1)).get("p")) || 0;
  addEventListener("hashchange", () => { if (takeKeyFromHash()) { state.data = null; load(); } });
  load();
})();
