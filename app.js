(() => {
  const cfg = window.DASHBOARD;
  const main = document.getElementById("main");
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
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => Number(String(v ?? "").replace(/[,\s]/g, "")) || 0;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const isReady = (s) => s === "มีแล้ว" || s === "ยืมได้";
  const isNeeded = (g) => g["สถานะ"] !== "ไม่ใช้";
  // รายการที่ยังไม่ได้กรอกราคาก็ต้องนับด้วย จึงบอกจำนวนรายการคู่กับยอดเงิน
  const buyText = (rows) => {
    const list = rows.filter((g) => g["สถานะ"] === "ต้องซื้อ"), sum = list.reduce((s, g) => s + num(g["รวม (บาท)"]), 0);
    return list.length ? `${list.length} รายการ${sum ? ` (${baht(sum)} บาท)` : ""}` : "";
  };

  function lock(message) {
    state.data = null;
    document.body.style.removeProperty("--c");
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
    const problems = overview.filter((o) => num(o["ข้อ"]) > 0).map((o, i) => {
      const p = num(o["ข้อ"]);
      const mine = gearRows.filter((g) => g.p === p);
      const myRefs = refs.filter((r) => num(r["ข้อ"]) === p);
      const iso = o["กำหนดเสร็จ_iso"];
      const status = o["สถานะงาน"] || WORK[0];
      const needed = mine.filter(isNeeded).length, ready = mine.filter((g) => isReady(g["สถานะ"])).length;
      // เปอร์เซ็นต์ของข้อ = เฉลี่ยขั้นงานกับอุปกรณ์ที่พร้อม ถ้าขั้นงานเป็น "เสร็จ" ให้เต็ม 100
      const stagePct = pct(Math.max(0, WORK.indexOf(status)), WORK.length - 1), gearPct = pct(ready, needed);
      const progress = stagePct === 100 || !needed ? stagePct : Math.round((stagePct + gearPct) / 2);
      return {
        p, i, src: o, th: o["ชื่อไทย"], en: o["ชื่อโจทย์ (EN)"], ease: o["ความง่าย (1–5)"],
        status, owner: o["ผู้รับผิดชอบ"], needed, ready, stagePct, gearPct, progress,
        due: iso ? new Date(`${iso}T00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : o["กำหนดเสร็จ"],
        plan: plan.find((r) => num(r["ข้อ"]) === p) || {},
        gear: mine, refs: myRefs,
        buy: buyText(mine),
        read: myRefs.filter((r) => r["สถานะการอ่าน"] === "อ่านแล้ว").length,
      };
    });
    state.data = { problems, shared: gearRows.filter((g) => g.p === 0), gear: gearRows, refs };
    document.getElementById("updated").textContent = `อัปเดตเมื่อ ${new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.`;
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
      <div class="editor-actions"><p class="editor-msg" role="alert"></p><button type="button" class="btn" data-close>ยกเลิก</button><button type="submit" class="btn primary">${opts.add ? "เพิ่มอุปกรณ์" : "บันทึก"}</button></div></form>`;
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

  // เปลี่ยนสถานะจากหน้าเว็บโดยตรง บันทึกทันที
  async function quickSave(el, value) {
    const { sheet, field } = el.dataset, row = Number(el.dataset.row), src = findRow(sheet, row);
    el.disabled = true;
    toast("กำลังบันทึก");
    try {
      ingest(await call({ id: newId(), action: "update", sheet, row, was: src[FORMS[sheet].id], values: { [field]: value } }));
      if (document.activeElement === document.body) document.getElementById(el.id)?.focus({ preventScroll: true });
      toast("บันทึกลง Sheet แล้ว");
    } catch (err) {
      if (err.locked) return;
      el.disabled = false;
      if (el.matches("select")) el.value = src[field] || FORMS[sheet].fields.find(([f]) => f === field)[1][0];
      toast(failText(err), true);
    }
  }

  dialog.addEventListener("submit", (e) => { e.preventDefault(); submitEditor(e.target); });
  dialog.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) dialog.close(); });

  // สีของข้อ 1–10 ไล่ตามความยาวคลื่นจากม่วงไปแดง แต่ละวงไล่สีไปหาข้อถัดไป
  const COLORS = ["#7c3aed", "#4f5be8", "#1f78e0", "#0b8fb3", "#0e9380", "#3c9140", "#b98600", "#d0690a", "#db4a2b", "#cf2455", "#a3128a"];
  const color = (i) => COLORS[i % 10];
  document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${COLORS.slice(0, 10).map((c, i) =>
    `<linearGradient id="g${i}" x1="1" y1="0" x2="0" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${COLORS[i + 1]}"/></linearGradient>`).join("")}</defs></svg>`);

  // วาดวงที่ค่าเดิมก่อน แล้ว growRings เลื่อนไปค่าใหม่ จึงเห็นวงขยับเมื่อความคืบหน้าเปลี่ยน
  const shown = {};
  const dash = (v) => `${v} 100`;
  const ring = (x, label) => `<span class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="53"/>
    <circle class="arc ${x.progress ? "" : "zero"}" cx="60" cy="60" r="53" pathLength="100" stroke="url(#g${x.i % 10})" stroke-dasharray="${dash(shown[x.p] || 0)}" data-to="${x.progress}"/></svg><b>${label ?? `${x.progress}<small>%</small>`}</b></span>`;
  function growRings() {
    main.getBoundingClientRect();
    main.querySelectorAll(".arc").forEach((a) => a.setAttribute("stroke-dasharray", dash(a.dataset.to)));
    state.data.problems.forEach((x) => { shown[x.p] = x.progress; });
  }

  const tone = (s) => (isReady(s) || s === "อ่านแล้ว" ? "ok" : s === "ต้องซื้อ" || s === "กำลังอ่าน" ? "buy" : "");
  const statusSelect = (sheet, r, field, list) => {
    const v = r[field] || list[0];
    return `<select class="tag ${tone(v)}" id="s-${sheet}-${r._row}" data-sheet="${sheet}" data-row="${r._row}" data-field="${field}" aria-label="${field} ${esc(r[FORMS[sheet].id])}">${options(list, v)}</select>`;
  };
  const baht = (n) => (n ? n.toLocaleString("th-TH") : "–");

  function gearTable(rows, problem) {
    const list = state.status ? rows.filter((g) => (g["สถานะ"] || "ยังไม่ตรวจ") === state.status) : rows;
    const count = (o) => rows.filter((g) => (g["สถานะ"] || GEAR[0]) === o).length;
    const chip = (o, text, n) => `<button type="button" class="chip" id="chip-${o}" data-status="${o}" aria-pressed="${state.status === o}">${text} ${n}</button>`;
    return `<div class="tools"><div class="chips" role="group" aria-label="กรองตามสถานะ">${chip("", "ทั้งหมด", rows.length)}${GEAR.filter((o) => count(o) || o === state.status).map((o) => chip(o, o, count(o))).join("")}</div>
      <button type="button" class="btn primary" data-add="${problem}">เพิ่มอุปกรณ์</button></div><div class="panel">` +
      (list.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>รายการ</th><th class="num">จำนวน</th><th>แหล่งหา</th><th>สถานะ</th><th class="num">รวม (บาท)</th><th><span class="vh">แก้ไข</span></th></tr></thead><tbody>${list.map((g) => `
        <tr><td class="cite"><b>${esc(g["รายการ"])}</b>${[g["สเปก/ขนาดที่แนะนำ"], g["ใช้ทำอะไร"], g["หมายเหตุ/ความปลอดภัย"] && `หมายเหตุ: ${g["หมายเหตุ/ความปลอดภัย"]}`].filter(Boolean).map((t) => `<span class="sub">${esc(t)}</span>`).join("")}</td>
        <td class="num" data-label="จำนวน">${esc(g["จำนวน"])} ${esc(g["หน่วย"])}</td>
        <td data-label="แหล่งหา">${esc(g["แหล่งหา"])}<span class="sub">${esc(g["ความสำคัญ"])}</span></td>
        <td>${statusSelect("gear", g, "สถานะ", GEAR)}</td>
        <td class="num ${num(g["รวม (บาท)"]) ? "" : "no-price"}" data-label="รวม (บาท)">${baht(num(g["รวม (บาท)"]))}</td>
        <td><button type="button" class="text-btn" data-edit="gear" data-row="${g._row}" aria-label="แก้ไข ${esc(g["รายการ"])}">แก้ไข</button></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="empty none">${rows.length ? "ไม่มีรายการในสถานะนี้ เลือก “ทั้งหมด” เพื่อดูรายการอื่น" : "ยังไม่มีอุปกรณ์ กด “เพิ่มอุปกรณ์” เพื่อใส่รายการแรก"}</p>`) + `</div>`;
  }

  function refRows(rows) {
    const q = state.query.toLowerCase();
    const list = rows.filter((r) => (!state.kind || r["ประเภท"] === state.kind) && (!q || r["รายการอ้างอิง"].toLowerCase().includes(q)));
    if (!list.length) return `<p class="empty">ไม่พบรายการ ลองลบคำค้นหรือเลือกประเภทอื่น</p>`;
    return `<p class="empty count">แสดง ${list.length} รายการ</p><div class="panel"><div class="table-wrap"><table class="stack"><thead><tr><th>รายการ</th><th>ประเภท</th><th>สถานะ</th></tr></thead><tbody>${list.map((r) => {
      const url = /^https?:\/\//.test(r["ลิงก์"]) ? r["ลิงก์"] : "";
      return `<tr><td class="cite">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(r["รายการอ้างอิง"])}</a>` : esc(r["รายการอ้างอิง"])}</td>
        <td data-label="ประเภท">${esc(r["ประเภท"])}</td><td>${statusSelect("refs", r, "สถานะการอ่าน", READ)}</td></tr>`;
    }).join("")}</tbody></table></div></div>`;
  }

  function refsPanel(rows) {
    const kinds = [...new Set(rows.map((r) => r["ประเภท"]))];
    const chip = (k, text, n) => `<button type="button" class="chip" id="kind-${esc(k)}" data-kind="${esc(k)}" aria-pressed="${state.kind === k}">${esc(text)} ${n}</button>`;
    return `<div class="tools"><input id="query" type="search" placeholder="ค้นชื่อเรื่องหรือผู้แต่ง" aria-label="ค้นหารายการอ้างอิง" value="${esc(state.query)}">
      <div class="chips" role="group" aria-label="กรองตามประเภท">${chip("", "ทั้งหมด", rows.length)}${kinds.map((k) => chip(k, k, rows.filter((r) => r["ประเภท"] === k).length)).join("")}</div></div>
      <div id="refs">${refRows(rows)}</div>`;
  }

  function renderOverview() {
    const { problems, shared, gear } = state.data;
    const needed = gear.filter(isNeeded).length, ready = gear.filter((g) => isReady(g["สถานะ"])).length, buy = buyText(gear);
    const all = problems.length ? Math.round(problems.reduce((s, x) => s + x.progress, 0) / problems.length) : 0;
    return `<p class="lead">ทีมเตรียมไปแล้ว ${all}% จากโจทย์ ${problems.length} ข้อ อุปกรณ์พร้อม ${ready} จาก ${needed} รายการ${buy ? ` ต้องซื้ออีก ${buy}` : ""}</p>
      <p class="lead-more">เปอร์เซ็นต์ของแต่ละข้อเฉลี่ยจากขั้นงานและอุปกรณ์ที่พร้อม กดที่โจทย์เพื่อดูแผนและอัปเดตงาน</p>
      <ul class="board">${problems.map((x) => `<li class="tile" data-go="${x.p}" style="--c:${color(x.i)}">${ring(x)}
        <div class="tile-body"><button type="button" class="tile-name" data-go="${x.p}" aria-label="ข้อ ${x.p} ${esc(x.th)} คืบหน้า ${x.progress}%">${x.p}. ${esc(x.th)}</button>
        <p class="tile-stage">${esc(x.status)}</p>
        <dl class="mini"><div><dt>อุปกรณ์พร้อม</dt><dd>${x.ready}/${x.needed}</dd></div>${x.buy ? `<div><dt>ต้องซื้อ</dt><dd>${x.buy}</dd></div>` : ""}
        ${x.owner ? `<div><dt>ดูแลโดย</dt><dd>${esc(x.owner)}</dd></div>` : ""}${x.due ? `<div><dt>กำหนด</dt><dd>${esc(x.due)}</dd></div>` : ""}</dl></div></li>`).join("")}</ul>
      <section class="block"><h3>อุปกรณ์ที่ใช้ร่วมกันทุกข้อ</h3>${gearTable(shared, 0)}</section>`;
  }

  function renderProblem(x) {
    const tabs = [["plan", "แผนการทดลอง"], ["gear", `อุปกรณ์ ${x.gear.length}`], ["refs", `อ้างอิง ${x.refs.length}`]];
    const fields = ["ฟิสิกส์ที่ต้องศึกษา", "ตัวแปรหลักที่จะเปลี่ยน", "สิ่งที่ต้องวัด", "การทดลองแรก", "ข้อควรระวัง/ความปลอดภัย", "อ้างอิงใน Kit (หน้า)"];
    const panel = state.tab === "gear" ? gearTable(x.gear, x.p) : state.tab === "refs" ? refsPanel(x.refs)
      : `<div class="panel"><dl class="plan">${fields.map((f) => `<dt>${f}</dt><dd>${esc(x.plan[f] || "ยังไม่ได้กรอก")}</dd>`).join("")}</dl><p class="plan-edit"><button type="button" class="btn" data-edit="plan" data-row="${x.plan._row}">แก้แผนการทดลอง</button></p></div>`;
    const at = WORK.indexOf(x.status);
    return `<nav class="jump" aria-label="เลือกโจทย์"><button type="button" class="btn" data-go="0">ดูทุกข้อ</button>
      ${state.data.problems.map((q) => `<button type="button" class="jump-ring" data-go="${q.p}" style="--c:${color(q.i)}" ${q === x ? 'aria-current="page"' : ""} title="${esc(q.th)}" aria-label="ข้อ ${q.p} ${esc(q.th)} คืบหน้า ${q.progress}%">${ring(q, q.p)}</button>`).join("")}</nav>
      <section class="hero">${ring(x)}
        <div><h2>${x.p}. ${esc(x.th)}</h2><p class="en" lang="en">${esc(x.en)}</p>
          <p class="sub how">ขั้นงาน ${x.stagePct}% อุปกรณ์พร้อม ${x.gearPct}% (${x.ready} จาก ${x.needed} รายการ)</p>
          <dl class="facts"><div><dt>ผู้รับผิดชอบ</dt><dd>${esc(x.owner || "ยังไม่กำหนด")}</dd></div><div><dt>กำหนดเสร็จ</dt><dd>${esc(x.due || "ยังไม่กำหนด")}</dd></div>
          <div><dt>ต้องซื้อ</dt><dd>${x.buy || "ไม่มี"}</dd></div><div><dt>อ่านแล้ว</dt><dd>${x.read} จาก ${x.refs.length}</dd></div><div><dt>ความง่าย</dt><dd>${esc(x.ease)} จาก 5</dd></div>
          <button type="button" class="text-btn" data-edit="overview" data-row="${x.src._row}">แก้ผู้รับผิดชอบและกำหนดเสร็จ</button></dl></div>
        <p class="stages-label" id="stages-label">ตอนนี้ถึงขั้นไหน กดเพื่อบันทึก</p>
        <ol class="stages" aria-labelledby="stages-label">${WORK.map((w, i) => `<li><button type="button" class="stage ${i < at ? "past" : ""}" id="stage-${i}" data-stage="${w}" data-sheet="overview" data-field="สถานะงาน" data-row="${x.src._row}" aria-pressed="${i === at}">${w}</button></li>`).join("")}</ol></section>
      <div class="tabs" role="tablist">${tabs.map(([k, label]) => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${state.tab === k}">${label}</button>`).join("")}</div>
      <div role="tabpanel" aria-labelledby="tab-${state.tab}">${panel}</div>`;
  }

  function render() {
    const focusId = main.contains(document.activeElement) ? document.activeElement.id : "";
    const x = state.data.problems.find((p) => p.p === state.problem);
    if (x) document.body.style.setProperty("--c", color(x.i)); else document.body.style.removeProperty("--c");
    main.innerHTML = x ? renderProblem(x) : renderOverview();
    growRings();
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  }

  function go(p) {
    Object.assign(state, { problem: p, tab: "plan", status: "", kind: "", query: "" });
    history.pushState(null, "", p ? `#p=${p}` : location.pathname + location.search);
    render();
    scrollTo(0, 0);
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
      openEditor({ sheet, src, title: { gear: "แก้ไขอุปกรณ์", plan: "แก้แผนการทดลอง", overview: "แก้ผู้รับผิดชอบและกำหนดเสร็จ" }[sheet], sub: sheet === "gear" ? "" : src[FORMS[sheet].id] });
      return;
    }
    if (addEl) {
      const p = Number(addEl.dataset.add), x = state.data.problems.find((q) => q.p === p);
      openEditor({ sheet: "gear", add: true, problem: p, title: "เพิ่มอุปกรณ์", sub: x ? `ข้อ ${p} ${x.th}` : "ใช้ร่วมกันทุกข้อ" });
      return;
    }
    const chipEl = e.target.closest("[data-status]"), kindEl = e.target.closest("[data-kind]"), stageEl = e.target.closest("[data-stage]");
    if (stageEl) { if (stageEl.getAttribute("aria-pressed") !== "true") quickSave(stageEl, stageEl.dataset.stage); }
    else if (chipEl) { state.status = chipEl.dataset.status; render(); }
    else if (kindEl) { state.kind = kindEl.dataset.kind; render(); }
    else if (tabEl) { state.tab = tabEl.dataset.tab; state.status = ""; render(); }
    else if (goEl) go(Number(goEl.dataset.go));
  });
  main.addEventListener("change", (e) => { if (e.target.matches("select[data-field]")) quickSave(e.target, e.target.value); });
  main.addEventListener("input", (e) => {
    if (e.target.id !== "query") return;
    state.query = e.target.value;
    document.getElementById("refs").innerHTML = refRows(state.data.problems.find((p) => p.p === state.problem).refs);
  });
  takeKeyFromHash();
  const problemFromHash = () => Number(new URLSearchParams(location.hash.slice(1)).get("p")) || 0;
  state.problem = problemFromHash();
  // ปุ่มย้อนกลับของเบราว์เซอร์พากลับไปหน้าก่อนหน้า
  addEventListener("popstate", () => {
    if (!state.data || problemFromHash() === state.problem) return;
    Object.assign(state, { problem: problemFromHash(), tab: "plan", status: "", kind: "", query: "" });
    dialog.close();
    render();
  });
  addEventListener("hashchange", () => { if (takeKeyFromHash()) { state.data = null; load(); } });
  load();
})();
