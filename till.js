// تبويب "ورديات الكاشير" في الإدارة
(() => {
  const box = $("tabTill");
  let days = 1, sortBy = "bills";
  const when = t => t ? new Date(t).toLocaleString("ar-EG", { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const from = () => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (days === 30) d.setDate(1);
    return days > 0 ? d.toISOString() : "2020-01-01T00:00:00Z";
  };
  let data = null;
  function shift(s) {
    const expected = Number(s.sales) + Number(s.opening || 0);
    const diff = s.counted === null ? null : Math.round((s.counted - expected) * 100) / 100;
    return `<div class="card"><div class="row"><b>👤 ${esc(s.name)}</b><span class="muted">${when(s.start)} ← ${s.end ? when(s.end) : "شغال دلوقتي 🟢"}</span></div>
      <div>الفواتير: ${s.bills} — البيع: <b>${money(s.sales)}</b></div>
      <div class="muted">أول الوردية: ${s.opening === null ? "ماكتبش" : money(s.opening)} — المفروض في الدرج: ${money(expected)}</div>
      ${s.end ? `<div>${diff === null ? '<span class="muted">ماكتبش الفلوس اللي عدها</span>' : `عد: ${money(s.counted)} — ${diff === 0 ? "✅ مظبوط" : `<b class="warn">${diff > 0 ? "زيادة " : "عجز "}${money(Math.abs(diff))}</b>`}`}</div><button class="red" data-delshift="${s.id}">🗑️ امسح الوردية</button>`
        : `<button class="light" data-close="${s.id}">اقفل الوردية</button>`}</div>`;
  }
  const openDays = new Set();
  function byDay() {
    const groups = {};
    for (const s of data.shifts) (groups[dayKey(s.start)] ??= []).push(s);
    return Object.keys(groups).sort().reverse().map(k => {
      const list = groups[k];
      return `<details data-shiftday="${k}" ${openDays.has(k) ? "open" : ""}><summary class="card"><b>📅 ${dayName(k)}</b>
        <div>ورديات: ${list.length} | فواتير: ${list.reduce((t, s) => t + Number(s.bills), 0)} | البيع: <b>${money(list.reduce((t, s) => t + Number(s.sales), 0))}</b></div></summary>${list.map(shift).join("")}</details>`;
    }).join("");
  }
  box.addEventListener("toggle", e => {
    const k = e.target.dataset.shiftday;
    if (k) e.target.open ? openDays.add(k) : openDays.delete(k);
  }, true);
  function draw() {
    const list = [...data.customers].sort((a, b) => b[sortBy] - a[sortBy]);
    box.innerHTML = `<h2>👤 الكاشيرية</h2><div class="card">
      ${data.cashiers.map(c => `<div class="row" style="padding:5px 0"><span>${esc(c.name)}${c.active ? "" : " (موقوف)"}</span>
        <span><button class="light" data-pin="${c.id}">تغيير الرمز</button> <button class="${c.active ? "red" : "light"}" data-active="${c.id}" data-to="${!c.active}">${c.active ? "وقف" : "رجّع"}</button></span></div>`).join("")}
      <button data-new style="width:100%">➕ كاشير جديد</button></div>
      <div style="display:flex;gap:6px">${[[1, "النهارده"], [30, "الشهر"], [0, "الكل"], [-1, "📅 الأيام"]].map(([d, t]) => `<button data-days="${d}" class="${d === days ? "" : "light"}" style="flex:1">${t}</button>`).join("")}</div>
      <h2>🕒 الورديات</h2>${(days < 0 ? byDay() : data.shifts.map(shift).join("")) || '<p class="muted">مفيش ورديات.</p>'}
      <h2>📱 عملاء الكاشير (${list.length} رقم)</h2>
      <div style="display:flex;gap:6px;margin-bottom:8px"><button data-sort="bills" class="${sortBy === "bills" ? "" : "light"}" style="flex:1">أكتر رقم اشترى</button><button data-sort="total" class="${sortBy === "total" ? "" : "light"}" style="flex:1">أكتر رقم سحب فلوس</button></div>
      ${list.map((c, n) => `<div class="card"><div class="row"><b>${n + 1}. <span dir="ltr">${esc(c.phone)}</span> ${esc(c.name)}</b></div>
        <div>اشترى ${c.bills} مرة — بـ <b>${money(c.total)}</b></div><div class="muted">آخر مرة: ${when(c.last)}</div></div>`).join("") || '<p class="muted">مفيش أرقام.</p>'}`;
  }
  async function load() {
    const r = await db.rpc("till_report", { p_from: from() });
    if (r.error) return box.innerHTML = `<p class="warn">${r.error.code === "PGRST202" ? "لازم تشغّل ملف cashier.sql في Supabase الأول" : esc(r.error.message)}</p>`;
    data = r.data;
    // الورديات الممسوحة (لو ملف المسح لسه ما اتشغلش بنعرض الكل)
    const gone = await db.rpc("till_deleted_shifts");
    const ids = new Set((gone.data || []).map(String));
    data.shifts = data.shifts.filter(s => !ids.has(String(s.id)));
    draw();
  }
  const run = async (name, args) => {
    const { error } = await db.rpc(name, args);
    if (error) alert(error.code === "PGRST202" ? "لازم تشغّل كود المسح في Supabase الأول" : error.code === "23505" ? "الاسم ده موجود قبل كده" : error.message);
    load();
  };
  const askPin = () => { const p = prompt("اكتب الرمز (من 4 لـ 8 أرقام)"); return p === null ? null : latin(p); };
  $("tabs").addEventListener("click", e => { if (e.target.dataset.tab === "Till") load(); });
  box.addEventListener("click", e => {
    const d = e.target.dataset;
    if (d.days !== undefined) { days = Number(d.days); load(); }
    else if (d.sort) { sortBy = d.sort; draw(); }
    else if (d.new !== undefined) {
      const name = prompt("اسم الكاشير"); if (!name) return;
      const pin = askPin(); if (pin !== null) run("till_save_cashier", { p_id: null, p_name: name, p_pin: pin });
    } else if (d.pin) { const pin = askPin(); if (pin !== null) run("till_save_cashier", { p_id: Number(d.pin), p_name: "", p_pin: pin }); }
    else if (d.active) { if (confirm("متأكد؟")) run("till_set_active", { p_id: Number(d.active), p_active: d.to === "true" }); }
    else if (d.close) { if (confirm("تقفل الوردية دي؟")) run("till_force_close", { p_shift: Number(d.close) }); }
    else if (d.delshift) { if (confirm("تمسح الوردية دي؟ الفواتير والمبيعات هتفضل زي ما هي.")) run("till_delete_shift", { p_shift: Number(d.delshift) }); }
  });
})();
// زرار مسح الجرد
new MutationObserver(() => {
  for (const d of document.querySelectorAll("#countOld > details:not([data-del])")) {
    d.dataset.del = 1;
    const id = Number(d.querySelector("summary b").textContent.replace(/\D/g, ""));
    const b = document.createElement("button");
    b.type = "button"; b.className = "red"; b.style.width = "100%"; b.textContent = "🗑️ امسح الجرد ده";
    b.onclick = async () => {
      if (!confirm("تمسح جرد #" + id + " نهائي؟ كميات المخزن هتفضل زي ما هي.")) return;
      const { error } = await db.rpc("delete_stocktake", { p_id: id });
      if (error) return alert(error.code === "PGRST202" ? "لازم تشغّل كود المسح في Supabase الأول" : "حصلت مشكلة: " + error.message);
      loadCounts();
    };
    d.append(b);
  }
}).observe($("countOld"), { childList: true });
