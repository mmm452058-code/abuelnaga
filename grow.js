// إدارة: المواعيد، مناطق التوصيل، النقط، الكوبونات، الأصناف الراكدة
(() => {
  const HELP = "لازم تشغّل ملف grow.sql في Supabase الأول. ";
  const bad = error => { if (error) alert((/PGRST20|42P01|42703/.test(error.code) ? HELP : "") + (error.code === "23505" ? "الاسم ده موجود قبل كده" : error.message)); return !!error; };
  const box = (id, html) => { const d = document.createElement("div"); d.id = id; d.innerHTML = html; return d; };

  // ---- المواعيد والنقط ----
  $("tabSettings").prepend(box("hoursBox", `<h2>⏰ مواعيد المحل</h2><form class="card">
    <button type="button" data-shut style="width:100%"></button>
    <p class="muted">لو عايزه يفتح ويقفل لوحده، حدد المواعيد (بتوقيت مصر). سيبهم فاضيين لو شغال 24 ساعة.</p>
    <div class="row"><label class="muted" style="flex:1">يفتح<input type="time" name="open_at"></label><label class="muted" style="flex:1">يقفل<input type="time" name="close_at"></label></div>
    <button style="width:100%">حفظ المواعيد</button></form>`));
  $("tabSettings").append(
    box("zonesBox", `<h2>📍 مناطق التوصيل</h2><p class="muted">أول ما تضيف منطقة، الزبون لازم يختار منها، وسعرها بيمشي بدل مصاريف التوصيل اللي فوق. اللي منطقته مش هنا مش هيقدر يطلب توصيل.</p>
      <div data-list></div><form class="card"><input name="name" placeholder="اسم المنطقة" required maxlength="60">
      <div class="row"><input name="fee" inputmode="decimal" placeholder="سعر التوصيل" required><input name="min_order" inputmode="decimal" placeholder="أقل طلب (اختياري)"></div>
      <button style="width:100%">➕ أضف المنطقة</button></form>`),
    box("pointsBox", `<h2>⭐ نقط الزباين</h2><form class="card"><p class="muted">الزبون ياخد نقط لما الطلب يوصله، ويستخدمها خصم في الطلب اللي بعده. سيبها صفر لو مش عايز نقط.</p>
      <label class="muted">نقطة على كل كام جنيه مشتريات<input name="points_every" inputmode="decimal" placeholder="مثلاً 10"></label>
      <label class="muted">النقطة بتساوي كام جنيه خصم<input name="point_value" inputmode="decimal" placeholder="مثلاً 0.10"></label>
      <div data-sum class="price"></div><button style="width:100%">حفظ النقط</button>
      <button type="button" class="light" data-look style="width:100%;margin-top:6px">🔍 نقط زبون برقمه</button>
      <button type="button" class="red" data-zero style="width:100%;margin-top:6px">صفّر نقط كل الزباين</button></form>`));
  const hours = $("hoursBox").querySelector("form"), points = $("pointsBox").querySelector("form"), zoneForm = $("zonesBox").querySelector("form");
  async function save(values, ok) {
    const { data, error } = await db.from("settings").update(values).eq("id", 1).select();
    if (bad(error)) return;
    if (!data.length) return alert("متحفظش، اتأكد إنك داخل بحساب صاحب المحل");
    await loadSettings(); fill(); alert(ok);
  }
  function pointSum() {
    const a = num(points.points_every.value), b = num(points.point_value.value);
    points.querySelector("[data-sum]").textContent = a > 0 && b > 0 ? "يعني اللي يشتري بـ 1000 ج.م ياخد خصم " + money(Math.floor(1000 / a) * b) : "النقط مقفولة";
  }
  function fill() {
    hours.open_at.value = settings.open_at || ""; hours.close_at.value = settings.close_at || "";
    const b = hours.querySelector("[data-shut]");
    b.className = settings.closed ? "" : "red";
    b.textContent = settings.closed ? "🔓 المحل مقفول دلوقتي - دوس تفتحه" : "🔒 اقفل الطلبات دلوقتي";
    points.points_every.value = Number(settings.points_every) || ""; points.point_value.value = Number(settings.point_value) || "";
    pointSum();
    $("zonesBox").querySelector("[data-list]").innerHTML = zones.map(z => `<div class="card row"><span><b>${esc(z.name)}</b><br><span class="muted">توصيل ${money(z.fee)}${Number(z.min_order) ? " | أقل طلب " + money(z.min_order) : ""}</span></span>
      <span><button class="light" data-fee="${z.id}">✏️ السعر</button> <button class="red" data-drop="${z.id}">🗑️</button></span></div>`).join("") || '<p class="muted">لسه مفيش مناطق، فالسعر واحد للكل.</p>';
  }
  hours.onsubmit = e => {
    e.preventDefault();
    const a = hours.open_at.value, b = hours.close_at.value;
    if (!a !== !b) return alert("اكتب ميعاد الفتح والقفل الاتنين، أو سيبهم فاضيين");
    save({ open_at: a, close_at: b }, a ? "✅ اتحفظ: من " + hourText(a) + " لـ " + hourText(b) : "✅ اتحفظ: شغال 24 ساعة");
  };
  hours.querySelector("[data-shut]").onclick = () => {
    const to = !settings.closed;
    if (confirm(to ? "تقفل الطلبات؟ الزبون هيشوف إن المحل مقفول لحد ما تفتحه بإيدك." : "تفتح الطلبات؟")) save({ closed: to }, to ? "🔒 الطلبات اتقفلت" : "🔓 الطلبات اتفتحت");
  };
  points.oninput = pointSum;
  points.onsubmit = e => {
    e.preventDefault();
    const a = num(points.points_every.value || "0"), b = num(points.point_value.value || "0");
    if (!(a >= 0) || !(b >= 0) || (a > 0) !== (b > 0)) return alert("اكتب الرقمين صح، أو سيبهم فاضيين");
    if (a > 0 && b / a > 0.2 && !confirm("كده الخصم " + Math.round(b / a * 100) + "% من المشتريات، ده كتير. متأكد؟")) return;
    save({ points_every: a, point_value: b }, a ? "✅ النقط شغالة" : "النقط اتقفلت");
  };
  points.querySelector("[data-look]").onclick = async () => {
    const phone = prompt("رقم موبايل الزبون"); if (!phone) return;
    const { data, error } = await db.rpc("points_of", { p_phone: phone });
    if (!bad(error)) alert("معاه " + data + " نقطة = " + money(data * settings.point_value));
  };
  points.querySelector("[data-zero]").onclick = async () => {
    if (prompt("هتصفّر نقط كل الزباين ومش هترجع.\nللتأكيد اكتب: صفر") !== "صفر") return;
    const { error } = await db.rpc("clear_points"); if (!bad(error)) alert("النقط اتصفرت ✅");
  };

  // ---- المناطق ----
  async function zoneDone(q, ok) { const { error } = await q; if (bad(error)) return false; await loadSettings(); fill(); if (ok) alert(ok); return true; }
  zoneForm.onsubmit = async e => {
    e.preventDefault();
    const name = zoneForm.elements.name.value.trim(), fee = num(zoneForm.fee.value), min_order = num(zoneForm.min_order.value || "0");
    if (!name || !(fee >= 0) || !(min_order >= 0)) return alert("راجع الاسم والأرقام");
    if (await zoneDone(db.from("zones").insert({ name, fee, min_order }))) zoneForm.reset();
  };
  $("zonesBox").addEventListener("click", e => {
    const { fee, drop } = e.target.dataset, z = zones.find(x => String(x.id) === (fee || drop));
    if (!z) return;
    if (drop) { if (confirm("تشيل منطقة " + z.name + "؟" + (zones.length === 1 ? " دي آخر منطقة، فالسعر هيرجع واحد للكل." : ""))) zoneDone(db.from("zones").delete().eq("id", z.id)); return; }
    const typed = prompt("سعر التوصيل لـ " + z.name, z.fee); if (typed === null) return;
    const value = num(typed); if (!typed.trim() || !(value >= 0)) return alert("اكتب رقم صح");
    const low = prompt("أقل طلب لـ " + z.name + " (صفر لو مفيش)", z.min_order); if (low === null) return;
    const least = num(low || "0"); if (!(least >= 0)) return alert("اكتب رقم صح");
    zoneDone(db.from("zones").update({ fee: value, min_order: least }).eq("id", z.id));
  });

  // ---- الكوبونات ----
  const WHO = { all: "كل الزباين", new: "أول طلب بس", away: "اللي ماطلبش من شهر" };
  const tab = document.createElement("button");
  tab.dataset.tab = "Coupons"; tab.className = "light"; tab.style.flex = "1"; tab.textContent = "🎟️ الكوبونات";
  $("tabs").append(tab);
  const page = box("tabCoupons", `<h2>🎟️ الكوبونات</h2><form class="card">
    <input name="code" placeholder="الكود، مثلاً WELCOME10" required maxlength="30" autocomplete="off">
    <select name="kind"><option value="percent">خصم نسبة %</option><option value="amount">خصم مبلغ (ج.م)</option></select>
    <input name="value" inputmode="decimal" placeholder="قيمة الخصم" required>
    <select name="who">${Object.entries(WHO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}<option value="count">✍️ اكتب عدد الكوبونات</option></select>
    <input name="max_uses" inputmode="numeric" placeholder="عدد الكوبونات (اختياري)">
    <input name="max_discount" inputmode="decimal" placeholder="أقصى خصم بالجنيه (اختياري)">
    <input name="min_order" inputmode="decimal" placeholder="أقل طلب (اختياري)">
    <label class="muted">ينتهي يوم (اختياري)<input type="date" name="expires"></label>
    <button style="width:100%">➕ اعمل الكوبون</button><p class="muted">كل رقم موبايل يستخدم الكوبون مرة واحدة بس. الخصم على الأصناف مش على التوصيل.</p></form><div data-list></div>`);
  page.hidden = true; $("tabDisc").after(page);
  const cf = page.querySelector("form"); let coupons = [], drawn = "";
  const usedBy = {};
  // "اكتب عدد الكوبونات": العدد يبقى مطلوب، ومتاح لأي زبون لحد ما يخلص
  const countField = () => {
    const on = cf.elements.who.value === "count", f = cf.elements.max_uses;
    f.required = on; f.placeholder = on ? "اكتب عدد الكوبونات، مثلاً 50" : "عدد الكوبونات (اختياري)";
    return on ? f : null;
  };
  cf.elements.who.onchange = () => countField()?.focus();
  cf.addEventListener("reset", () => setTimeout(countField));
  async function loadCoupons(quiet = false) {
    const [list, used] = await Promise.all([db.from("coupons").select("*").order("created_at", { ascending: false }),
      fetchAll(() => db.from("orders").select("id,coupon,discount,status,phone,customer_name,created_at").not("coupon", "is", null).order("id"))]);
    const out = page.querySelector("[data-list]");
    if (list.error) { if (!quiet) out.innerHTML = `<p class="warn">${HELP}</p>`; return; }
    if (used.error && quiet) return;
    coupons = list.data;
    const today = new Date().toLocaleDateString("en-CA");
    const html = coupons.map(c => {
      const mine = (used.data || []).filter(o => o.coupon === c.name && o.status !== "ملغي"), dead = c.expires && c.expires < today, full = c.max_uses && mine.length >= c.max_uses;
      usedBy[c.name] = mine.length;
      return `<div class="card"><div class="row"><b dir="ltr">${esc(c.name)}</b><b class="${full || (c.active && !dead) ? "price" : "warn"}">${full ? "✅ تم الاستخدام" : dead ? "انتهى" : c.active ? "شغال" : "موقوف"}</b></div>
        <div>خصم ${c.kind === "percent" ? Number(c.value) + "%" : money(c.value)}${c.max_discount ? " بحد أقصى " + money(c.max_discount) : ""} | ${WHO[c.who]}</div>
        <div class="muted">${[Number(c.min_order) ? "أقل طلب " + money(c.min_order) : "", c.expires ? "ينتهي " + c.expires : "", c.max_uses ? "" : "استخدموه " + mine.length + " مرة"].filter(Boolean).join(" | ")}</div>
        ${c.max_uses ? `<div>🎟️ العدد: <b>${c.max_uses}</b> | اتستخدم: <b>${mine.length}</b> | باقي: <b class="${full ? "warn" : "price"}">${Math.max(0, c.max_uses - mine.length)}</b></div>` : ""}
        ${mine.length ? `<details ${mine.length === 1 ? "open" : ""}><summary>👤 مين استخدمه (${mine.length})</summary>${mine.slice(-50).reverse().map(o => `<div style="padding:6px 0;border-top:1px solid #eee"><b dir="ltr">${esc(o.phone)}</b>${o.customer_name === COUNTER ? "" : " " + esc(o.customer_name)} | خصم ${money(o.discount)}
          <div class="muted">${o.customer_name === COUNTER ? "🧾 من المحل" : "🛵 من التطبيق"} | فاتورة #${esc(o.id)} | ${new Date(o.created_at).toLocaleString("ar-EG", { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" })}</div></div>`).join("")}</details>` : ""}
        ${full ? "" : `<button class="light" data-flip="${esc(c.name)}">${c.active ? "وقّفه" : "شغّله"}</button> `}<button class="light" data-many="${esc(c.name)}">🔢 ${c.max_uses ? "غيّر العدد" : "حدد العدد"}</button> <button class="red" data-kill="${esc(c.name)}">🗑️ امسح</button></div>`;
    }).join("") || '<p class="muted">لسه مفيش كوبونات.</p>';
    if (html !== drawn || !out.innerHTML) out.innerHTML = drawn = html;
  }
  // يتحدّث لوحده والخانة مفتوحة
  setInterval(() => { if (!document.hidden && location.hash === "#owner" && !$("panel").hidden && !page.hidden) loadCoupons(true); }, 15000);
  cf.onsubmit = async e => {
    e.preventDefault();
    const v = k => cf.elements[k].value.trim(), opt = k => v(k) ? num(v(k)) : null;
    const row = { name: latin(v("code")).toUpperCase().replace(/\s/g, ""), kind: v("kind"), value: num(v("value")), who: v("who") === "count" ? "all" : v("who"),
      max_discount: opt("max_discount"), min_order: opt("min_order") ?? 0, max_uses: opt("max_uses"), expires: v("expires") || null };
    if (!row.name || !(row.value > 0) || (row.kind === "percent" && row.value > 100) || (row.max_discount !== null && !(row.max_discount > 0)) || !(row.min_order >= 0) ||
      (row.max_uses !== null && !(Number.isInteger(row.max_uses) && row.max_uses > 0))) return alert("راجع الأرقام");
    if (row.kind === "percent" && row.value > 30 && !confirm("خصم " + row.value + "% كبير، ممكن تخسر. متأكد؟")) return;
    const { error } = await db.from("coupons").insert(row);
    if (!bad(error)) { cf.reset(); loadCoupons(); alert("✅ الكوبون " + row.name + " جاهز، ابعته للزباين"); }
  };
  page.addEventListener("click", async e => {
    const { flip, kill, many } = e.target.dataset, c = coupons.find(x => x.name === (flip || kill || many));
    if (c && many) {
      const used = usedBy[c.name] || 0;
      const typed = prompt("عدد الكوبونات كله - " + c.name + "\nاتستخدم منه " + used + ". سيبه فاضي لو من غير عدد", c.max_uses ?? "");
      if (typed === null) return;
      const max_uses = typed.trim() ? num(typed) : null;
      if (max_uses !== null && !(Number.isInteger(max_uses) && max_uses > 0)) return alert("اكتب عدد صحيح");
      if (max_uses !== null && max_uses < used) return alert("اتستخدم منه " + used + " خلاص، اكتب رقم مش أقل من كده. لو عايز توقفه دوس وقّفه");
      const { error } = await db.from("coupons").update({ max_uses }).eq("name", c.name);
      if (!bad(error)) loadCoupons();
      return;
    }
    if (!c || (kill && !confirm("تمسح كوبون " + c.name + "؟"))) return;
    const q = kill ? db.from("coupons").delete() : db.from("coupons").update({ active: !c.active });
    const { error } = await q.eq("name", c.name);
    if (!bad(error)) loadCoupons();
  });

  // ---- الأصناف الراكدة ----
  const slow = box("slowBox", `<details class="card"><summary><b>🐌 الأصناف الراكدة</b></summary><p class="muted">بضاعة عندك منها كمية ومااتباعش منها حاجة ولا دخل منها جديد في المدة دي.</p>
    <div style="display:flex;gap:6px">${[14, 30, 60, 90].map(d => `<button class="light" data-slow="${d}" style="flex:1;padding:10px 4px">${d} يوم</button>`).join("")}</div><div data-list></div></details>`);
  $("report").after(slow);
  // أول ما الخانة تتفتح تعرض 14 يوم لوحدها
  slow.querySelector("details").ontoggle = e => { if (e.target.open && !slow.querySelector("[data-slow]:not(.light)")) slow.querySelector("[data-slow]").click(); };
  slow.onclick = async e => {
    const days = Number(e.target.dataset.slow); if (!days) return;
    slow.querySelectorAll("[data-slow]").forEach(b => b.classList.toggle("light", b !== e.target));
    const out = slow.querySelector("[data-list]"); out.innerHTML = '<p class="muted">جاري الحساب...</p>';
    const { data, error } = await db.rpc("slow_items", { p_days: days });
    if (error) { out.innerHTML = `<p class="warn">${error.code === "PGRST202" ? HELP : esc(error.message)}</p>`; return; }
    const total = data.reduce((t, x) => t + Number(x.value || 0), 0), noCost = data.filter(x => x.value === null).length;
    out.innerHTML = data.length ? `<p><b>${data.length} صنف${noCost < data.length ? `، فلوسك اللي نايمة فيهم: <span class="warn">${money(total)}</span>` : ""}</b>${noCost ? `<br><span class="muted">${noCost} منهم من غير سعر جملة ومش محسوبين في الفلوس</span>` : ""}</p>` + data.slice(0, 200).map(x => `<div style="padding:8px 0;border-top:1px solid #eee"><b>${esc(x.name)}</b>
      <div class="muted">عندك ${esc(qtyText(Number(x.stock), x.kg))} | ${x.value === null ? "من غير سعر جملة" : "بـ " + money(x.value)} | آخر بيع: ${x.last ? new Date(x.last).toLocaleDateString("ar-EG") : "ماتباعش خالص"}</div></div>`).join("") : '<p class="price">✅ مفيش أصناف راكدة في المدة دي.</p>';
  };
  $("tabs").addEventListener("click", e => {
    if (e.target.dataset.tab === "Settings") loadSettings().then(fill);
    if (e.target.dataset.tab === "Coupons") loadCoupons();
  });
  fill();
})();

// واجهة الزبون: زرار تحديث + "في الطريق" في طلباتي
(() => {
  loadMine = async () => {
    const tracks = (store("abu_tracks") || []).slice(0, 5);
    if (!tracks.length) return;
    const [mine, way] = await Promise.all([db.rpc("my_orders", { tracks }), db.rpc("my_way", { tracks })]);
    if (mine.error || !mine.data) return;
    const going = new Set((way.data || []).map(String));
    $("mine").hidden = !mine.data.length;
    $("myOrders").innerHTML = mine.data.map(o => `<div class="card row"><span>طلب #${esc(o.id)}<br><span class="muted">${money(o.total)}</span></span><b>${going.has(String(o.id)) ? "🛵 في الطريق" : o.status === "اتسلم" ? "✅ تم التوصيل" : esc(o.status)}</b></div>`).join("");
  };
  // بيحدّث البيانات من غير ما السلة أو العنوان المكتوب يضيعوا
  let busy = false;
  async function refresh(b) {
    if (busy) return;
    busy = true;
    const old = b.innerHTML;
    b.disabled = true; b.innerHTML = b.dataset.go ? "⏳<br>بيحدّث" : "⏳ بيحدّث";
    try {
      const { error } = await db.from("settings").select("id").limit(1);
      if (error) throw error;
      await Promise.all([loadProducts(), loadSettings(), loadMine(), loadAvailable(), loadBest()]);
      showCart(); showOpen();
      b.innerHTML = b.dataset.go ? "✅<br>اتحدّثت" : "✅ اتحدّثت";
    } catch (e) { b.innerHTML = b.dataset.go ? "⚠️<br>النت ضعيف" : "⚠️ النت ضعيف"; }
    setTimeout(() => { b.innerHTML = old; b.disabled = false; busy = false; }, 1200);
  }
  const tab = document.createElement("button");
  tab.type = "button"; tab.dataset.go = "refresh"; tab.innerHTML = "🔄<br>تحديث";
  tab.onclick = e => { e.stopPropagation(); refresh(tab); };
  $("nav").append(tab);
  const near = document.createElement("button");
  near.type = "button"; near.className = "light"; near.textContent = "🔄 تحديث";
  near.onclick = () => refresh(near);
  const title = $("mine").querySelector("h2");
  title.className = "row"; title.append(near);
  // أول ما الزبون يرجع للتطبيق
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && location.hash !== "#owner") { loadMine(); loadAvailable(); }
  });
  loadMine();
})();

// إدارة: خانة "تقارير التوصيل" (أرقام الزباين اللي طلبت توصيل)
(() => {
  const tab = document.createElement("button");
  tab.dataset.tab = "Delivery"; tab.className = "light"; tab.style.flex = "1"; tab.textContent = "🛵 تقارير التوصيل";
  $("tabs").querySelector('[data-tab="Till"]').after(tab);
  const page = document.createElement("div");
  page.id = "tabDelivery"; page.hidden = true;
  $("tabTill").after(page);
  const SORTS = { orders: ["أكتر طلبات", (a, b) => b.count - a.count || b.total - a.total], most: ["أكتر فلوس", (a, b) => b.total - a.total || b.count - a.count], least: ["أقل فلوس", (a, b) => a.total - b.total || a.count - b.count] };
  let days = 1, sortBy = "orders", show = 30, rows = [], waiting = 0, noPhone = 0, turn = 0;
  const since = () => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (days === 30) d.setDate(1);
    return days ? d.toISOString() : "2020-01-01T00:00:00Z";
  };
  const line = (a, b) => `<div class="row" style="padding:6px 0"><span>${a}</span><b>${b}</b></div>`;
  function best(title, value, text) {
    const top = [...rows].sort(SORTS[title[1]][1])[0], same = rows.filter(r => value(r) === value(top)).length - 1;
    return `<div style="padding:10px 0;border-top:1px solid #eee"><div class="muted">${title[0]}</div>
      <div class="row"><span><b dir="ltr">${esc(top.phone)}</b> ${esc(top.name)}</span><b class="price">${text(top)}</b></div>${same ? `<div class="muted">ومعاه ${same} رقم بنفس القيمة</div>` : ""}${gift(top)}</div>`;
  }
  const gift = r => `<button class="light" data-gift="${esc(r.phone)}" data-who="${esc(r.name)}" style="width:100%;margin-top:6px">🎟️ ابعتله كوبون</button>`;
  const times = r => r.count + " طلب";
  function draw(note) {
    const list = [...rows].sort(SORTS[sortBy][1]);
    page.innerHTML = `<h2>🛵 تقارير التوصيل</h2>
      <div style="display:flex;gap:6px;margin-bottom:10px">${[[1, "النهارده"], [30, "الشهر"], [0, "الكل"]].map(([d, t]) => `<button data-days="${d}" class="${d === days ? "" : "light"}" style="flex:1">${t}</button>`).join("")}</div>` + (note || `<div class="card">
      ${line("📱 كام رقم طلب", rows.length)}${line("📦 طلبات اتوصلت", rows.reduce((t, r) => t + r.count, 0))}${line("💵 إجمالي المدفوع", money(rows.reduce((t, r) => t + r.total, 0)))}
      ${rows.length ? best(["🏆 أكتر رقم طلب", "orders"], r => r.count, times) + best(["💰 أكتر رقم دفع فلوس", "most"], r => r.total, r => money(r.total)) + best(["🔻 أقل رقم دفع فلوس", "least"], r => r.total, r => money(r.total)) : ""}
      <p class="muted" style="margin:8px 0 0">الطلبات اللي اتوصلت بس، والمبلغ شامل مصاريف التوصيل.${waiting ? " فيه " + waiting + " طلب لسه ماتوصلش ومش محسوب." : ""}${noPhone ? " و" + noPhone + " طلب من غير رقم صحيح مش محسوب." : ""}</p></div>
      ${rows.length ? `<h2>📱 كل الأرقام</h2><div style="display:flex;gap:6px;margin-bottom:8px">${Object.keys(SORTS).map(k => `<button data-by="${k}" class="${k === sortBy ? "" : "light"}" style="flex:1;padding:10px 4px">${SORTS[k][0]}</button>`).join("")}</div>
      ${list.slice(0, show).map((r, n) => `<div class="card"><div class="row"><span>${n + 1}. <b dir="ltr">${esc(r.phone)}</b> ${esc(r.name)}</span><b>${money(r.total)}</b></div>
        <div class="muted">${times(r)} | آخر طلب: ${new Date(r.last).toLocaleDateString("ar-EG")}</div>${gift(r)}</div>`).join("")}${list.length > show ? `<button class="light" data-rest style="width:100%">عرض المزيد (${list.length - show})</button>` : ""}` : '<p class="muted">مفيش طلبات اتوصلت في المدة دي.</p>'}`);
  }
  async function load() {
    const mine = ++turn;
    draw('<p class="muted">جاري الحساب...</p>');
    const { data, error } = await fetchAll(() => db.from("orders").select("id,customer_name,phone,total,status,delivery,done_at,delivered_at,created_at")
      .eq("delivery", true).neq("status", "ملغي").gte("created_at", since()).order("id", { ascending: false }));
    if (mine !== turn) return; // اختار مدة تانية قبل ما دي تخلص
    if (error) return draw(`<p class="warn">${esc(error.message)}</p>`);
    const by = {};
    waiting = noPhone = 0;
    for (const o of data) {
      if (o.status !== "اتسلم" || onWay(o)) { waiting++; continue; }
      const key = phoneKey(o.phone || "");
      if (key.length < 8) { noPhone++; continue; }
      const r = by[key] ??= { phone: key, name: o.customer_name || "", count: 0, total: 0, last: o.created_at };
      r.count++; r.total = Math.round((r.total + Number(o.total || 0)) * 100) / 100;
    }
    rows = Object.values(by);
    draw();
  }
  page.onclick = e => {
    const { days: d, by, rest } = e.target.dataset;
    if (d !== undefined) { days = Number(d); show = 30; load(); }
    else if (by) { sortBy = by; show = 30; draw(); }
    else if (rest !== undefined) { show += 30; draw(); }
  };
  $("tabs").addEventListener("click", e => { if (e.target.dataset.tab === "Delivery") load(); });
})();

// إدارة: زرار "ابعتله كوبون" في عملاء الكاشير وتقارير التوصيل
(() => {
  // عملاء الكاشير بيترسموا من till.js
  new MutationObserver(() => {
    for (const el of $("tabTill").querySelectorAll('.card span[dir="ltr"]')) {
      const card = el.closest(".card"), b = document.createElement("button");
      if (card.querySelector("[data-gift]")) continue;
      b.type = "button"; b.className = "light"; b.style.cssText = "width:100%;margin-top:6px"; b.textContent = "🎟️ ابعتله كوبون";
      b.dataset.gift = el.textContent.trim(); b.dataset.who = (el.nextSibling?.textContent || "").trim();
      card.append(b);
    }
  }).observe($("tabTill"), { childList: true });

  let sheet = null;
  const close = () => { sheet?.remove(); sheet = null; };
  const cut = c => c.kind === "percent" ? Number(c.value) + "%" : money(c.value);
  const rules = c => [c.max_discount ? "بحد أقصى " + money(c.max_discount) : "", Number(c.min_order) ? "أقل طلب " + money(c.min_order) : "", c.expires ? "صالح لحد " + c.expires : ""].filter(Boolean);
  const message = (c, who) => `أهلاً${who ? " " + who : ""} 🌷\nليك كوبون خصم ${cut(c)} من سوبر ماركت ابوالنجا 🎁\nالكود: ${c.name}\n${rules(c).map(x => "• " + x + "\n").join("")}اطلب من هنا: ${location.origin + location.pathname.replace(/[^/]*$/, "")}\nواكتب الكود في خانة "كود خصم" وانت بتطلب بنفس رقمك ده، أو قوله للكاشير في المحل.\nلو مش عاوز رسايل العروض رد بكلمة: إلغاء`;
  const send = (c, phone, who) => `<a href="${esc(wa(phone, message(c, who)))}" target="_blank" rel="noopener" style="display:block;text-align:center;background:#25d366;color:#fff;border-radius:8px;padding:12px;margin-top:6px;text-decoration:none;font-weight:bold">💬 ابعته على واتساب</a>`;
  // من غير حروف بتتلخبط زي O و0
  const code = () => "ABU" + Array.from(crypto.getRandomValues(new Uint8Array(6)), n => "ACDEFHJKMNPRTWXY34679"[n % 21]).join("");
  const dayAfter = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };

  async function open(raw, who) {
    const phone = goodPhone(raw);
    if (!phone) return alert("الرقم ده مش رقم موبايل مصري صحيح، مش هينفع يستخدم كوبون");
    close();
    const me = sheet = document.createElement("div");
    me.style.cssText = "position:fixed;inset:0;z-index:40;background:#f4f6f4;overflow-y:auto;padding:14px";
    me.innerHTML = `<div style="max-width:600px;margin:auto"><div class="row"><h2>🎟️ كوبون لـ ${esc(who)} <span dir="ltr">${esc(phone)}</span></h2><button type="button" class="light" data-x>✖ إغلاق</button></div>
      <form class="card"><b>كوبون جديد ليه هو</b>
        <select name="kind"><option value="percent">خصم نسبة %</option><option value="amount">خصم مبلغ (ج.م)</option></select>
        <input name="value" inputmode="decimal" placeholder="قيمة الخصم" required>
        <input name="max_discount" inputmode="decimal" placeholder="أقصى خصم بالجنيه (اختياري)">
        <input name="min_order" inputmode="decimal" placeholder="أقل طلب (اختياري)">
        <select name="days">${[[3, "صالح 3 أيام"], [7, "صالح أسبوع"], [14, "صالح أسبوعين"], [30, "صالح شهر"]].map(([d, t]) => `<option value="${d}" ${d === 7 ? "selected" : ""}>${t}</option>`).join("")}</select>
        <button style="width:100%">➕ اعمل الكوبون</button><p class="muted">الكود بيطلع لوحده وبيشتغل مرة واحدة بس.</p></form>
      <h2>أو ابعتله كوبون موجود</h2><div data-have><p class="muted">جاري التحميل...</p></div></div>`;
    document.body.append(me);
    me.querySelector("[data-x]").onclick = close;
    const f = me.querySelector("form");
    f.onsubmit = async e => {
      e.preventDefault();
      const v = k => f.elements[k].value.trim(), b = f.querySelector("button");
      const row = { name: code(), kind: v("kind"), value: num(v("value")), who: "all", max_discount: v("max_discount") ? num(v("max_discount")) : null,
        min_order: v("min_order") ? num(v("min_order")) : 0, max_uses: 1, expires: dayAfter(Number(v("days"))) };
      if (!(row.value > 0) || (row.kind === "percent" && row.value > 100) || (row.max_discount !== null && !(row.max_discount > 0)) || !(row.min_order >= 0)) return alert("راجع الأرقام");
      if (row.kind === "percent" && row.value > 30 && !confirm("خصم " + row.value + "% كبير، ممكن تخسر. متأكد؟")) return;
      b.disabled = true;
      const { error } = await db.from("coupons").insert(row);
      b.disabled = false;
      if (error) return alert((/PGRST20|42P01/.test(error.code) ? "لازم تشغّل ملف grow.sql في Supabase الأول. " : "") + error.message);
      f.innerHTML = `<b class="price">✅ الكوبون جاهز: <span dir="ltr">${esc(row.name)}</span></b><div>خصم ${cut(row)}</div><div class="muted">${rules(row).join(" | ")}</div>${send(row, phone, who)}`;
    };
    const [list, used] = await Promise.all([db.from("coupons").select("*").eq("active", true).order("created_at", { ascending: false }),
      fetchAll(() => db.from("orders").select("id,phone,coupon,status").not("coupon", "is", null).neq("status", "ملغي").order("id"))]);
    if (sheet !== me) return;
    const out = me.querySelector("[data-have]"), bad = list.error || used.error;
    if (bad) { out.innerHTML = `<p class="warn">${esc(bad.message)}</p>`; return; }
    // الكوبونات اللي بتشتغل مرة واحدة معمولة لزبون تاني
    const ready = list.data.filter(c => c.max_uses !== 1 && !(c.expires && c.expires < dayAfter(0)) && !(c.max_uses && used.data.filter(o => o.coupon === c.name).length >= c.max_uses));
    out.innerHTML = ready.map(c => `<div class="card"><div class="row"><b dir="ltr">${esc(c.name)}</b><b class="price">خصم ${cut(c)}</b></div>
      <div class="muted">${[...rules(c), c.who === "new" ? "لأول طلب بس" : c.who === "away" ? "للي ماطلبش من شهر" : ""].filter(Boolean).join(" | ")}</div>
      ${used.data.some(o => o.coupon === c.name && goodPhone(o.phone || "") === phone) ? '<div class="warn">الرقم ده استخدمه قبل كده</div>' : send(c, phone, who)}</div>`).join("") || '<p class="muted">مفيش كوبونات شغالة.</p>';
  }
  document.addEventListener("click", e => { const b = e.target.closest?.("[data-gift]"); if (b) open(b.dataset.gift, b.dataset.who); });
  addEventListener("hashchange", close);
})();

// إدارة: كود الخصم في خانة "كاشير" (محتاج till_coupon.sql)
(() => {
  const box = document.createElement("div");
  box.className = "card";
  box.innerHTML = `<b>🎟️ كود خصم (لو مع الزبون)</b>
    <input data-phone type="tel" maxlength="20" placeholder="موبايل الزبون (01...)" autocomplete="off">
    <div style="display:flex;gap:6px;align-items:center"><input data-code maxlength="30" placeholder="الكود" autocomplete="off" style="flex:1;min-width:0"><button type="button" class="light">طبّق</button></div><div data-msg role="status"></div>`;
  $("sell").before(box);
  const phone = box.querySelector("[data-phone]"), codeBox = box.querySelector("[data-code]"), msg = box.querySelector("[data-msg]");
  const code = () => latin(codeBox.value).toUpperCase().replace(/\s/g, "");
  const items = () => sale.map(i => ({ id: String(i.id), qty: i.qty }));
  const keyNow = () => JSON.stringify([code(), latin(phone.value), items()]);
  const plainSell = $("sell").onclick;
  let deal = null, timer = null, busy = false;
  const now = () => deal && code() && deal.key === keyNow() ? deal : null;
  const cut = () => Number(now()?.discount) || 0;
  function paint() {
    const d = now();
    msg.className = d?.error ? "warn" : "price";
    msg.textContent = !d ? "" : d.error || "✅ خصم " + money(d.discount);
    $("saleTotal").textContent = cut() ? "المطلوب بعد الخصم: " + money(sum(sale) - cut()) + " (بدل " + money(sum(sale)) + ")" : "الإجمالي: " + money(sum(sale));
  }
  async function quote() {
    clearTimeout(timer);
    const key = keyNow();
    let d;
    if (!goodPhone(phone.value)) d = { error: "اكتب موبايل الزبون صح عشان الكوبون" };
    else if (!sale.length || sale.some(i => !(i.qty > 0))) d = { error: "راجع الأصناف الأول" };
    else {
      const { data, error } = await db.rpc("owner_coupon", { p_code: code(), p_phone: goodPhone(phone.value), p_items: items() });
      d = error ? { error: error.code === "PGRST202" ? "لازم تشغّل ملف till_coupon.sql في Supabase الأول" : "مقدرناش نحسب الخصم، جرب تاني" } : data;
    }
    if (key !== keyNow()) return false;
    deal = { ...d, key }; paint();
    return !d.error;
  }
  // أي تغيير في الفاتورة بيعيد حساب الخصم
  showSaleTotal = () => {
    paint(); clearTimeout(timer);
    if (deal && code() && sale.length && !now()) timer = setTimeout(quote, 500);
  };
  phone.oninput = showSaleTotal;
  codeBox.oninput = () => { deal = null; paint(); };
  codeBox.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); if (code()) quote(); } };
  box.querySelector("button").onclick = () => { if (code()) quote(); };
  $("sell").onclick = async () => {
    if (busy) return;
    if (!code()) return plainSell();
    if (!sale.length) return alert("مفيش أصناف");
    const wrong = sale.find(i => !(i.qty > 0));
    if (wrong) return alert("اكتب كمية صحيحة لـ " + wrong.name);
    busy = true; $("sell").disabled = true;
    try {
      if (!now() || now().error) {
        const ok = await quote();
        return alert(ok ? "الكوبون اتطبق، المطلوب دلوقتي " + money(sum(sale) - cut()) + ". دوس بيع تاني" : (msg.textContent || "جرب تاني") + "\nصلّح الكوبون أو امسح الكود وكمّل");
      }
      const { data, error } = await db.rpc("owner_coupon_sell", { p_items: items(), p_phone: goodPhone(phone.value), p_coupon: code() });
      if (error) { deal = null; paint(); return alert(error.code ? error.message : "النت قطع. شوف آخر فاتورة في التقرير قبل ما تبيع تاني، ممكن تكون اتسجلت."); }
      lastOrder = Math.max(lastOrder || 0, Number(data.id));
      lastSale = data; sale = []; deal = null; phone.value = codeBox.value = ""; showSale();
      $("lastBill").textContent = "🖨️ اطبع آخر فاتورة #" + lastSale.id;
      $("lastBill").hidden = false; $("shareBill").hidden = !navigator.share;
      loadStock(); printBill(lastSale);
    } finally { busy = false; $("sell").disabled = false; }
  };
})();

// إدارة: زرار الكمية في كارت كل صنف
(() => {
  const list = $("myProducts");
  const addButtons = () => {
    if (!invReady) return;
    for (const first of list.querySelectorAll("[data-photo]")) {
      const card = first.closest(".card"), p = products.find(x => String(x.id) === first.dataset.photo);
      if (!p || card.querySelector("[data-stockqty]")) continue;
      const b = document.createElement("button"), none = noQty(p);
      b.type = "button"; b.dataset.stockqty = p.id; b.className = none ? "" : "light";
      b.style.cssText = "display:block;width:100%;margin:8px 0";
      b.textContent = none ? "🔢 سجّل الكمية" : "🔢 الكمية: " + qtyText(round3(Number(inventory[p.id].stock)), p.by_weight) + " (دوس للتعديل)";
      first.before(b);
    }
  };
  new MutationObserver(addButtons).observe(list, { childList: true });
  addButtons();
  list.addEventListener("click", async e => {
    const id = e.target.dataset.stockqty, p = id && products.find(x => String(x.id) === id);
    if (!p) return;
    const b = e.target;
    b.disabled = true;
    try {
      // آخر كمية من السيرفر، عشان لو اتباع منه حاجة دلوقتي
      const { data, error } = await db.from("inventory").select("stock").eq("product_id", id).maybeSingle();
      if (fail(error)) return;
      const have = data && data.stock !== null ? round3(Number(data.stock)) : null;
      const typed = prompt(p.name + "\nالكمية الموجودة عندك دلوقتي" + (p.by_weight ? " بالكيلو (مثلاً 2.5)" : " بالقطعة") + "؟", have ?? "");
      if (typed === null || !typed.trim()) return;
      const stock = round3(num(typed.replace(",", ".")));
      if (!(stock >= 0) || (!p.by_weight && !Number.isInteger(stock))) return alert(p.by_weight ? "اكتب رقم صحيح بالكيلو" : "اكتب عدد صحيح من غير كسور");
      const saved = await db.from("inventory").upsert({ product_id: id, stock });
      if (fail(saved.error)) return;
      // الصنف متعلم "نفدت الكمية" بالإيد
      if (stock > 0 && p.available === false && confirm(p.name + " متعلم إنه نفدت الكمية. ترجعه متاح للزباين؟")) {
        if (!fail((await db.from("products").update({ available: true }).eq("id", p.id)).error)) await loadProducts();
      }
      await loadStock(); loadAvailable();
    } finally { b.disabled = false; }
  });
})();

// إدارة: مربع عدد الأصناف فوق البحث
(() => {
  const box = document.createElement("div");
  box.className = "card"; box.id = "itemsCount"; box.style.textAlign = "center";
  $("mySearch").before(box);
  const paint = () => {
    const out = products.filter(isOut).length, none = products.filter(p => !isOut(p) && noQty(p)).length;
    const part = (label, n, cls) => `<div style="flex:1"><b class="${cls}" style="font-size:19px">${n}</b><div class="muted">${label}</div></div>`;
    box.innerHTML = `<div class="muted">📦 عدد جميع الأصناف</div><b style="font-size:34px;color:#14653a">${products.length}</b>` +
      (invReady ? `<div style="display:flex;gap:6px;border-top:1px solid #eee;margin-top:8px;padding-top:8px">${part("متاح", products.length - out - none, "price")}${part("نفدت الكمية", out, "warn")}${part("من غير كمية", none, "warn")}</div>` : "");
  };
  new MutationObserver(paint).observe($("myProducts"), { childList: true });
  paint();
})();

// عدد اللي بيتصفحوا السوبر ماركت (محتاج visits.sql)
(() => {
  // الزبون: إشارة كل دقيقة والصفحة مفتوحة قدامه
  let me = store("abu_visitor"), last = 0;
  if (!me && self.crypto?.randomUUID) { me = crypto.randomUUID(); store("abu_visitor", me); }
  async function ping() {
    if (!me || document.hidden || location.hash === "#owner" || Date.now() - last < 50000) return;
    last = Date.now();
    // موبايل صاحب المحل مش بيتحسب
    const { data } = await db.auth.getSession();
    if (!data.session) await db.rpc("visit_ping", { p_visitor: me, p_app: /; wv\)/.test(navigator.userAgent) });
  }
  setInterval(ping, 60000);
  document.addEventListener("visibilitychange", ping);
  ping();

  // صاحب المحل
  const box = document.createElement("div");
  box.className = "card"; box.id = "visitsBox";
  $("tabOrders").querySelector("h2").before(box);
  let drawn = "", at = 0;
  async function show() {
    if (document.hidden || location.hash !== "#owner" || $("panel").hidden || $("tabOrders").hidden || Date.now() - at < 5000) return;
    at = Date.now();
    const { data: v, error } = await db.rpc("visit_stats");
    if (error && error.code !== "PGRST202") return;
    const part = (label, n) => `<div style="flex:1"><b style="font-size:19px">${n}</b><div class="muted">${label}</div></div>`;
    const html = error ? '<div class="muted">👀 عشان تشوف عدد اللي بيتصفحوا، شغّل ملف visits.sql في Supabase.</div>'
      : `<div style="text-align:center"><div class="muted">👀 بيتصفحوا السوبر ماركت دلوقتي</div><b class="price" style="font-size:34px">${v.now}</b>
        <div style="display:flex;gap:6px;border-top:1px solid #eee;margin-top:8px;padding-top:8px">${part("النهارده", v.today)}${part("امبارح", v.yesterday)}${part("آخر 7 أيام", v.week)}${part("الشهر ده", v.month)}</div></div>
        <details><summary>📅 آخر أسبوعين</summary><div class="muted">النهارده: ${v.app} من التطبيق و${v.today - v.app} من الموقع</div>
        ${v.days.map(d => `<div class="row" style="padding:6px 0;border-top:1px solid #eee"><span>${dayName(d.day)}</span><b>${d.n}</b></div>`).join("")}</details>`;
    if (html === drawn) return;
    const open = box.querySelector("details")?.open;
    box.innerHTML = drawn = html;
    if (open) box.querySelector("details").open = true;
  }
  setInterval(show, 20000);
  new MutationObserver(show).observe($("panel"), { attributes: true, attributeFilter: ["hidden"] });
  $("tabs").addEventListener("click", e => { if (e.target.dataset.tab === "Orders") show(); });
  show();
})();

// الكلام اللي جوه خانة الملاحظات عند الزبون
$("orderForm").elements.note.placeholder = "ملاحظات (اختياري): جيب فكة للباقي، أو هستلم من المحل...";
