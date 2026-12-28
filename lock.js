// رمز دخول لصفحات الإدارة والعاملين (بيتعمل على كل موبايل لوحده)
const LOCK_HOURS = [1, 2, 4, 8, 12, 24];
let lockWait = null, lockBox = null, lockWatch = null;

const lockGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lockSet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const lockHours = role => Number(lockGet("abu_hours_" + role)) || 8;
// مفتوحة لحد ما تعدي المدة من آخر مرة اتكتب فيها الرمز
function lockOpen(role) {
  const passed = Date.now() - Number(lockGet("abu_at_" + role) || 0);
  return passed >= 0 && passed < lockHours(role) * 3600000;
}
const lockOff = role => lockGet("abu_hours_" + role) === "off";
const lockStamp = role => lockSet("abu_at_" + role, String(Date.now()));
// أرقام عربي أو إنجليزي
const lockClean = v => String(v).trim().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

async function lockHash(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function abuLockClose() { lockBox?.remove(); lockBox = null; lockWait = null; }
// عند الخروج أو نسيان الرمز
function abuLockClear(role) {
  for (const k of ["abu_pin_", "abu_fail_", "abu_at_", "abu_hours_"]) lockSet(k + role, null);
  abuLockClose(); lockWatch = null;
  document.getElementById("lockNow")?.remove();
}
// دخل بالإيميل وكلمة السر: مافيش داعي يكتب الرمز تاني
function abuLockPassed(role) { if (lockGet("abu_pin_" + role)) { lockSet("abu_fail_" + role, null); lockStamp(role); } }

// زرار "اقفل" (أو "رمز" لو مفيش رمز) جنب "خروج"
function lockButton() {
  const out = document.getElementById("logout");
  if (!out) return;
  let b = document.getElementById("lockNow");
  if (!b) {
    b = document.createElement("button");
    b.id = "lockNow"; b.type = "button"; b.className = "light";
    b.style.marginInlineStart = "4px";
    out.after(b);
  }
  const { role, forget, when } = lockWatch;
  b.textContent = lockOff(role) ? "⚙️ رمز" : "🔒 اقفل";
  b.onclick = () => {
    if (lockOff(role)) return lockShow(role, forget, () => {}, false, true);
    lockSet("abu_at_" + role, null); abuLock(role, forget, when);
  };
}

// بيرجع لما الصفحة تتفتح بالرمز
function abuLock(role, forget, when = () => true) {
  lockWatch = { role, forget, when };
  lockButton();
  if (lockOff(role) || (lockGet("abu_pin_" + role) && lockOpen(role))) return Promise.resolve();
  if (lockWait) return lockWait;
  return lockWait = new Promise(done => lockShow(role, forget, done, false));
}

function lockShow(role, forget, done, changing, canClose = false) {
  lockBox?.remove();
  const saved = lockGet("abu_pin_" + role);
  const style = "width:100%;box-sizing:border-box;padding:14px;margin:6px 0;border:1px solid #ccd5ce;border-radius:8px;font:inherit;text-align:center;background:#fff;color:#1c261f";
  const link = "border:0;background:none;color:#14653a;font:inherit;text-decoration:underline";
  const field = (name, hint, required = true) => `<input name="${name}" type="password" inputmode="numeric" autocomplete="off" placeholder="${hint}" ${required ? "required" : ""} style="${style};font-size:20px">`;
  const hours = `<label style="display:block;margin-top:8px">اطلب الرمز كل<select name="hours" style="${style}">${LOCK_HOURS.map(h =>
    `<option value="${h}" ${h === lockHours(role) ? "selected" : ""}>${h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h + (h <= 10 ? " ساعات" : " ساعة")}</option>`).join("")}<option value="off">من غير رمز</option></select></label>`;
  lockBox = document.createElement("div");
  lockBox.id = "lockBox";
  lockBox.style.cssText = "position:fixed;inset:0;z-index:50;background:#f4f6f4;color:#1c261f;overflow-y:auto;display:flex;padding:20px";
  lockBox.innerHTML = `<form style="width:100%;max-width:340px;margin:auto;text-align:center">
    ${saved && !changing ? `<button type="button" data-change style="${link};margin-bottom:24px">⚙️ تغيير الرمز أو مدة القفل</button>` : ""}
    <div style="font-size:44px">🔒</div>
    <p><b>${!saved ? "اعمل رمز دخول للصفحة (4 أرقام أو أكتر)" : changing ? "تغيير الرمز أو مدة القفل" : "اكتب رمز الدخول"}</b></p>
    ${!saved ? field("pin", "الرمز") + field("again", "اكتب الرمز تاني") + hours
      : changing ? field("pin", "الرمز الحالي") + field("next", "الرمز الجديد (سيبه فاضي لو مش هتغيره)", false) + field("again", "اكتب الرمز الجديد تاني", false) + hours
      : field("pin", "الرمز")}
    <p data-msg style="color:#b3261e;min-height:20px;margin:6px 0"></p>
    <button style="width:100%;padding:14px;border:0;border-radius:8px;background:#14653a;color:#fff;font:inherit">${!saved || changing ? "حفظ" : "دخول"}</button>
    ${changing || canClose ? `<button type="button" data-back style="${link};margin-top:14px">رجوع</button>` : saved ? `<button type="button" data-forgot style="${link};margin-top:14px">نسيت الرمز</button>` : ""}</form>`;
  document.body.appendChild(lockBox);
  const form = lockBox.querySelector("form"), msg = lockBox.querySelector("[data-msg]");
  const reset = async () => { abuLockClear(role); await forget(); location.reload(); };
  const on = (name, run) => { const b = lockBox.querySelector("[data-" + name + "]"); if (b) b.onclick = run; };
  on("change", () => lockShow(role, forget, done, true));
  on("back", () => canClose ? abuLockClose() : lockShow(role, forget, done, false));
  // "من غير رمز": خانات الرمز الجديد مش مطلوبة
  if (!saved) form.elements.hours.onchange = () => {
    for (const name of ["pin", "again"]) { form.elements[name].hidden = form.elements.hours.value === "off"; form.elements[name].required = !form.elements[name].hidden; }
  };
  on("forgot", () => { if (confirm("هتخرج من الحساب ولازم تدخل بالإيميل وكلمة السر. تمام؟")) reset(); });
  form.onsubmit = async e => {
    e.preventDefault();
    const value = name => lockClean(form.elements[name]?.value || "");
    const pin = value("pin");
    // الرمز الجديد: أول مرة أو عند التغيير
    const next = saved ? value("next") : pin;
    if (saved && await lockHash(role + pin) !== saved) {
      const fails = Number(lockGet("abu_fail_" + role) || 0) + 1;
      lockSet("abu_fail_" + role, String(fails));
      if (fails >= 5) { alert("الرمز اتكتب غلط 5 مرات. ادخل بالإيميل وكلمة السر."); return reset(); }
      form.elements.pin.value = "";
      return msg.textContent = "الرمز غلط";
    }
    const off = form.elements.hours?.value === "off";
    if (off) lockSet("abu_pin_" + role, null);
    else if (next || !saved || value("again")) {
      if (!/^\d{4,}$/.test(next)) return msg.textContent = "الرمز لازم يكون 4 أرقام أو أكتر";
      if (next !== value("again")) return msg.textContent = "الرمزين مش زي بعض";
      lockSet("abu_pin_" + role, await lockHash(role + next));
    }
    if (form.elements.hours) lockSet("abu_hours_" + role, form.elements.hours.value);
    lockSet("abu_fail_" + role, null); lockStamp(role); abuLockClose(); lockButton(); done();
  };
}

// لو المدة خلصت والصفحة مفتوحة تتقفل
function lockCheck() {
  if (document.hidden || !lockWatch || !lockWatch.when() || lockOpen(lockWatch.role)) return;
  abuLock(lockWatch.role, lockWatch.forget, lockWatch.when);
}
document.addEventListener("visibilitychange", lockCheck);
setInterval(lockCheck, 60000);
