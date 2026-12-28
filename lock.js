// رمز دخول لصفحات الإدارة والعاملين (بيتعمل على كل موبايل لوحده)
const LOCK_AFTER = 5 * 60000;
let lockWait = null, lockBox = null, lockWatch = null, lockHidden = 0;

const lockGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lockSet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const lockOpen = (role, v) => { try { v === undefined ? 0 : v ? sessionStorage.setItem("abu_open_" + role, "1") : sessionStorage.removeItem("abu_open_" + role); return sessionStorage.getItem("abu_open_" + role) === "1"; } catch (e) { return false; } };

async function lockHash(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function abuLockClose() { lockBox?.remove(); lockBox = null; lockWait = null; }
// عند الخروج أو نسيان الرمز
function abuLockClear(role) { lockSet("abu_pin_" + role, null); lockSet("abu_fail_" + role, null); lockOpen(role, false); abuLockClose(); lockWatch = null; }
// دخل بالإيميل وكلمة السر: مافيش داعي يكتب الرمز تاني
function abuLockPassed(role) { if (lockGet("abu_pin_" + role)) { lockSet("abu_fail_" + role, null); lockOpen(role, true); } }

// بيرجع لما الصفحة تتفتح بالرمز
function abuLock(role, forget, when = () => true) {
  lockWatch = { role, forget, when };
  if (lockOpen(role)) return Promise.resolve();
  if (lockWait) return lockWait;
  return lockWait = new Promise(done => {
    const saved = lockGet("abu_pin_" + role);
    const field = (name, hint) => `<input name="${name}" type="password" inputmode="numeric" autocomplete="off" placeholder="${hint}" required style="width:100%;box-sizing:border-box;padding:14px;margin:6px 0;border:1px solid #ccd5ce;border-radius:8px;font:inherit;text-align:center;font-size:22px">`;
    lockBox = document.createElement("div");
    lockBox.id = "lockBox";
    lockBox.style.cssText = "position:fixed;inset:0;z-index:50;background:#f4f6f4;color:#1c261f;display:flex;align-items:center;justify-content:center;padding:20px";
    lockBox.innerHTML = `<form style="width:100%;max-width:340px;text-align:center">
      <div style="font-size:44px">🔒</div>
      <p><b>${saved ? "اكتب رمز الدخول" : "اعمل رمز دخول للصفحة (4 أرقام أو أكتر)"}</b></p>
      ${field("pin", "الرمز")}${saved ? "" : field("again", "اكتب الرمز تاني")}
      <p data-msg style="color:#b3261e;min-height:20px;margin:6px 0"></p>
      <button style="width:100%;padding:14px;border:0;border-radius:8px;background:#14653a;color:#fff;font:inherit">${saved ? "دخول" : "حفظ الرمز"}</button>
      ${saved ? '<button type="button" data-forgot style="margin-top:14px;border:0;background:none;color:#14653a;font:inherit;text-decoration:underline">نسيت الرمز</button>' : ""}</form>`;
    document.body.appendChild(lockBox);
    const form = lockBox.querySelector("form"), msg = lockBox.querySelector("[data-msg]");
    const reset = async () => { abuLockClear(role); await forget(); location.reload(); };
    if (saved) lockBox.querySelector("[data-forgot]").onclick = () => {
      if (confirm("هتخرج من الحساب ولازم تدخل بالإيميل وكلمة السر. تمام؟")) reset();
    };
    form.onsubmit = async e => {
      e.preventDefault();
      // أرقام عربي أو إنجليزي
      const clean = v => String(v).trim().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
      const pin = clean(form.elements.pin.value);
      if (!saved) {
        if (!/^\d{4,}$/.test(pin)) return msg.textContent = "الرمز لازم يكون 4 أرقام أو أكتر";
        if (pin !== clean(form.elements.again.value)) return msg.textContent = "الرمزين مش زي بعض";
        lockSet("abu_pin_" + role, await lockHash(role + pin));
      } else if (await lockHash(role + pin) !== saved) {
        const fails = Number(lockGet("abu_fail_" + role) || 0) + 1;
        lockSet("abu_fail_" + role, String(fails));
        if (fails >= 5) { alert("الرمز اتكتب غلط 5 مرات. ادخل بالإيميل وكلمة السر."); return reset(); }
        form.elements.pin.value = "";
        return msg.textContent = "الرمز غلط";
      }
      lockSet("abu_fail_" + role, null); lockOpen(role, true); abuLockClose(); done();
    };
  });
}

// يتقفل تاني لو سبت الصفحة أكتر من 5 دقايق
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { lockHidden = Date.now(); return; }
  if (!lockWatch || !lockHidden || Date.now() - lockHidden < LOCK_AFTER || !lockWatch.when()) return;
  lockOpen(lockWatch.role, false);
  abuLock(lockWatch.role, lockWatch.forget, lockWatch.when);
});
