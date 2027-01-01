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
    <select name="who">${Object.entries(WHO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
    <input name="max_discount" inputmode="decimal" placeholder="أقصى خصم بالجنيه (اختياري)">
    <input name="min_order" inputmode="decimal" placeholder="أقل طلب (اختياري)">
    <input name="max_uses" inputmode="numeric" placeholder="عدد مرات الاستخدام كلها (اختياري)">
    <label class="muted">ينتهي يوم (اختياري)<input type="date" name="expires"></label>
    <button style="width:100%">➕ اعمل الكوبون</button><p class="muted">كل رقم موبايل يستخدم الكوبون مرة واحدة بس. الخصم على الأصناف مش على التوصيل.</p></form><div data-list></div>`);
  page.hidden = true; $("tabDisc").after(page);
  const cf = page.querySelector("form"); let coupons = [];
  async function loadCoupons() {
    const [list, used] = await Promise.all([db.from("coupons").select("*").order("created_at", { ascending: false }),
      fetchAll(() => db.from("orders").select("id,coupon,discount,status").not("coupon", "is", null).order("id"))]);
    const out = page.querySelector("[data-list]");
    if (list.error) { out.innerHTML = `<p class="warn">${HELP}</p>`; return; }
    coupons = list.data;
    const today = new Date().toLocaleDateString("en-CA");
    out.innerHTML = coupons.map(c => {
      const mine = (used.data || []).filter(o => o.coupon === c.name && o.status !== "ملغي"), dead = c.expires && c.expires < today;
      return `<div class="card"><div class="row"><b dir="ltr">${esc(c.name)}</b><b class="${c.active && !dead ? "price" : "warn"}">${dead ? "انتهى" : c.active ? "شغال" : "موقوف"}</b></div>
        <div>خصم ${c.kind === "percent" ? Number(c.value) + "%" : money(c.value)}${c.max_discount ? " بحد أقصى " + money(c.max_discount) : ""} | ${WHO[c.who]}</div>
        <div class="muted">${[Number(c.min_order) ? "أقل طلب " + money(c.min_order) : "", c.expires ? "ينتهي " + c.expires : "", "استخدموه " + mine.length + (c.max_uses ? " من " + c.max_uses : "") + " مرة"].filter(Boolean).join(" | ")}</div>
        <button class="light" data-flip="${esc(c.name)}">${c.active ? "وقّفه" : "شغّله"}</button> <button class="red" data-kill="${esc(c.name)}">🗑️ امسح</button></div>`;
    }).join("") || '<p class="muted">لسه مفيش كوبونات.</p>';
  }
  cf.onsubmit = async e => {
    e.preventDefault();
    const v = k => cf.elements[k].value.trim(), opt = k => v(k) ? num(v(k)) : null;
    const row = { name: latin(v("code")).toUpperCase().replace(/\s/g, ""), kind: v("kind"), value: num(v("value")), who: v("who"),
      max_discount: opt("max_discount"), min_order: opt("min_order") ?? 0, max_uses: opt("max_uses"), expires: v("expires") || null };
    if (!row.name || !(row.value > 0) || (row.kind === "percent" && row.value > 100) || (row.max_discount !== null && !(row.max_discount > 0)) || !(row.min_order >= 0) ||
      (row.max_uses !== null && !(Number.isInteger(row.max_uses) && row.max_uses > 0))) return alert("راجع الأرقام");
    if (row.kind === "percent" && row.value > 30 && !confirm("خصم " + row.value + "% كبير، ممكن تخسر. متأكد؟")) return;
    const { error } = await db.from("coupons").insert(row);
    if (!bad(error)) { cf.reset(); loadCoupons(); alert("✅ الكوبون " + row.name + " جاهز، ابعته للزباين"); }
  };
  page.addEventListener("click", async e => {
    const { flip, kill } = e.target.dataset, c = coupons.find(x => x.name === (flip || kill));
    if (!c || (kill && !confirm("تمسح كوبون " + c.name + "؟"))) return;
    const q = kill ? db.from("coupons").delete() : db.from("coupons").update({ active: !c.active });
    const { error } = await q.eq("name", c.name);
    if (!bad(error)) loadCoupons();
  });

  // ---- الأصناف الراكدة ----
  const slow = box("slowBox", `<h2>🐌 الأصناف الراكدة</h2><div class="card"><p class="muted">بضاعة عندك منها كمية ومااتباعش منها حاجة ولا دخل منها جديد في المدة دي.</p>
    <div style="display:flex;gap:6px">${[14, 30, 60, 90].map(d => `<button class="light" data-slow="${d}" style="flex:1;padding:10px 4px">${d} يوم</button>`).join("")}</div><div data-list></div></div>`);
  $("report").after(slow);
  slow.onclick = async e => {
    const days = Number(e.target.dataset.slow); if (!days) return;
    slow.querySelectorAll("[data-slow]").forEach(b => b.classList.toggle("light", b !== e.target));
    const out = slow.querySelector("[data-list]"); out.innerHTML = '<p class="muted">جاري الحساب...</p>';
    const { data, error } = await db.rpc("slow_items", { p_days: days });
    if (error) { out.innerHTML = `<p class="warn">${error.code === "PGRST202" ? HELP : esc(error.message)}</p>`; return; }
    const total = data.reduce((t, x) => t + Number(x.value || 0), 0);
    out.innerHTML = data.length ? `<p><b>${data.length} صنف، فلوسك اللي نايمة فيهم: <span class="warn">${money(total)}</span></b></p>` + data.slice(0, 200).map(x => `<div style="padding:8px 0;border-top:1px solid #eee"><b>${esc(x.name)}</b>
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
      <div class="row"><span><b dir="ltr">${esc(top.phone)}</b> ${esc(top.name)}</span><b class="price">${text(top)}</b></div>${same ? `<div class="muted">ومعاه ${same} رقم بنفس القيمة</div>` : ""}</div>`;
  }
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
        <div class="muted">${times(r)} | آخر طلب: ${new Date(r.last).toLocaleDateString("ar-EG")}</div></div>`).join("")}${list.length > show ? `<button class="light" data-rest style="width:100%">عرض المزيد (${list.length - show})</button>` : ""}` : '<p class="muted">مفيش طلبات اتوصلت في المدة دي.</p>'}`);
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
