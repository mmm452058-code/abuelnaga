// شات المحل: الإدارة والتجهيز والتوصيل
const CHAT_NAMES = { owner: "👤 الإدارة", prep: "📋 التجهيز", contact: "🛵 التوصيل" };

function makeChat(db, box, { active, isOpen, badge, ring }) {
  box.innerHTML = `<div class="card"><b>💬 شات المحل</b><div data-list style="max-height:55vh;overflow-y:auto;margin:8px 0"></div>
    <form style="display:flex;gap:6px;align-items:center"><input maxlength="500" placeholder="اكتب رسالة..." autocomplete="off" required style="flex:1;min-width:0"><button>إرسال</button></form>
    <p data-msg style="color:#b3261e;margin:4px 0 0"></p></div>`;
  const list = box.querySelector("[data-list]"), form = box.querySelector("form"), msg = box.querySelector("[data-msg]");
  const esc = v => String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let last = null, shown = "";
  async function load() {
    if (!active()) return;
    const { data, error } = await db.rpc("chat_list");
    msg.textContent = error ? "الشات مش شغال: " + error.message : "";
    if (error || !data) return;
    const rows = data.list, key = "abu_chat_seen_" + data.me;
    const newest = rows.length ? Number(rows[rows.length - 1].id) : 0;
    const others = rows.filter(m => m.role !== data.me);
    let seen = 0;
    try { seen = Number(localStorage.getItem(key)) || 0; } catch (e) {}
    const open = isOpen() && !document.hidden;
    if (open) { seen = newest; try { localStorage.setItem(key, newest); } catch (e) {} }
    badge(others.filter(m => Number(m.id) > seen).length);
    if (last !== null && others.some(m => Number(m.id) > last)) ring();
    last = newest;
    const snap = JSON.stringify(rows);
    if (snap === shown) return;
    shown = snap;
    list.innerHTML = rows.map(m => {
      const mine = m.role === data.me;
      return `<div style="display:flex;justify-content:${mine ? "flex-start" : "flex-end"};margin:6px 0">
        <div style="max-width:85%;padding:8px 12px;border-radius:12px;background:${mine ? "#dcf3e4" : "#eef0f2"};overflow-wrap:anywhere">
        <b style="font-size:13px">${CHAT_NAMES[m.role] || ""}</b><div>${esc(m.body)}</div>
        <div style="font-size:11px;color:#66707a">${new Date(m.created_at).toLocaleString("ar-EG", { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" })}</div></div></div>`;
    }).join("") || '<p style="color:#66707a">لسه مفيش رسايل.</p>';
    list.scrollTop = list.scrollHeight;
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const input = form.querySelector("input"), text = input.value.trim();
    if (!text) return;
    form.querySelector("button").disabled = true;
    const { error } = await db.rpc("chat_send", { p_body: text });
    form.querySelector("button").disabled = false;
    if (error) return alert("الرسالة ماتبعتتش: " + error.message);
    input.value = "";
    await load();
    list.scrollTop = list.scrollHeight;
  };
  setInterval(load, 7000);
  return { load, reset() { last = null; shown = ""; list.innerHTML = ""; badge(0); }, bottom() { list.scrollTop = list.scrollHeight; } };
}
