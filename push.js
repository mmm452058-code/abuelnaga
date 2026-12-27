const PUSH_KEY = "BOu8frZoiREBWq7stzXNdMoGu7raFOPw-Bq4HOpyrUHCZyvnoeh1rZqPyXcrkraVVuNPLgTZQLRDzKRuKCa3Ixc";

async function pushRegister(db, ask) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !window.Notification)
    throw new Error("المتصفح ده مش بيدعم الإشعارات، افتح الصفحة من جوجل كروم");
  if (Notification.permission !== "granted") {
    if (!ask) return false;
    if (await Notification.requestPermission() !== "granted") throw new Error("الإشعارات مقفولة، اسمح بيها من إعدادات المتصفح");
  }
  await navigator.serviceWorker.register("sw.js");
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(PUSH_KEY.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const sub = await reg.pushManager.getSubscription()
    || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  const { error } = await db.rpc("save_push", { p_endpoint: j.endpoint, p_key: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw error;
  return true;
}

// عند الخروج: الموبايل ده مايوصلوش إشعارات الحساب ده تاني
async function pushRemove(db) {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await db.rpc("remove_push", { p_endpoint: sub.endpoint });
  } catch (e) {}
}
