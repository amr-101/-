// device.js — الربط مع جهاز البصمة (عملية main)
//  1) ربط مباشر بأجهزة ZKTeco عبر الشبكة (zk-client.js، منفذ 4370، يدعم Comm Key):
//     سحب الحضور، سحب الموظفين، إرسال الموظفين، ضبط وقت الجهاز.
//  2) مراقبة مجلد التصدير: أي ملف Excel/CSV جديد أو معدّل يُرسل للواجهة لاستيراده تلقائيًا
// الواجهة هي التي تقارن الموظفين وتحوّل الحركات لسجلات حضور وتدمجها بنفس مسار «رفع ملف حضور».
const { app, ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { withDevice } = require('./zk-client');

let getWin = () => null;
let watcher = null;
const timers = new Map();

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const cfgFile = () => path.join(app.getPath('userData'), 'data', 'device.json');
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return {}; } };
const writeCfg = (c) => { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c)); };

const EXT = /\.(xlsx|xls|csv)$/i;
const sig = (st) => `${st.size}-${Math.round(st.mtimeMs)}`;

// ---------- أخطاء مفهومة بالعربي ----------
function explain(e, ip, port) {
  const code = e && e.code, m = String((e && (e.message || e.code)) || e || '');
  let message = 'تعذر الاتصال بجهاز البصمة.';
  if (code === 'AUTH') message = 'الجهاز رفض كلمة الاتصال (Comm Key). راجعها من قائمة الجهاز: Menu ← Comm ← Comm Key (الافتراضي 0 يعني بدون كلمة).';
  else if (code === 'LOCKED') message = 'الجهاز أقفل محاولات الدخول مؤقتًا بسبب كلمة اتصال (Comm Key) غلط. راجع الكلمة من قائمة الجهاز، أعد تشغيل الجهاز، ثم جرّب مرة أخرى.';
  else if (code === 'NET' || code === 'TIMEOUT' || /ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|ECONNREFUSED|ECONNRESET|ENOTFOUND/i.test(m)) message = `تعذر الوصول إلى جهاز البصمة على ${ip}:${port}. تأكد أن الجهاز شغّال ومتصل بنفس الشبكة، وأن رقم IP والمنفذ (الافتراضي 4370) صحيحين، وأن جدار الحماية لا يمنع الاتصال.`;
  else if (code === 'ENROLL') message = 'الجهاز رفض بدء تسجيل البصمة. ممكن يكون الإصبع ده متسجل للموظف من قبل (اختر إصبعًا آخر)، أو الجهاز مفتوح على القائمة، أو الموديل لا يدعم التسجيل من الكمبيوتر.' + ` [كود التشخيص: ${m.slice(0, 120)}]`;
  else if (code === 'REJECTED') message = 'الجهاز رفض العملية (ممكن تكون سعة الموظفين امتلأت أو الجهاز مشغول). جرّب مرة أخرى.';
  else if (code === 'PROTO' || code === 'UNSUPPORTED') message = 'الجهاز ردّ بشكل غير متوقع (ممكن يكون موديل أو إصدار برنامج مختلف عن المدعوم). استخدم «مراقبة مجلد التصدير» أو «رفع ملف حضور» بدلًا من الربط المباشر.' + ` [كود التشخيص: ${m.replace(/\s+/g, ' ').slice(0, 120)}]`;
  return { ok: false, message, detail: m.replace(/\s+/g, ' ').slice(0, 200) };
}

function cleanTarget(cfg) {
  const ip = String((cfg && cfg.ip) || '').trim();
  const port = Math.round(+((cfg && cfg.port) || 4370));
  const keyS = String((cfg && cfg.key) == null ? '' : cfg.key).trim();
  if (!/^[A-Za-z0-9.\-]{1,100}$/.test(ip)) return { error: 'اكتب عنوان IP صحيح للجهاز (مثال 192.168.1.201)' };
  if (!(port >= 1 && port <= 65535)) return { error: 'رقم المنفذ غير صحيح' };
  if (keyS && !/^\d{1,6}$/.test(keyS)) return { error: 'كلمة الاتصال (Comm Key) أرقام فقط (حتى 6 أرقام)' };
  return { ip, port, commKey: keyS ? +keyS : 0, enc: cfg && cfg.enc === 'cp1256' ? 'cp1256' : 'utf8' };
}

// يشغّل عملية على الجهاز ويحوّل أي خطأ لرسالة عربي مفهومة
async function run(cfg, fn) {
  const t = cleanTarget(cfg); if (t.error) return { ok: false, message: t.error };
  try { return await withDevice({ ip: t.ip, port: t.port, commKey: t.commKey, enc: t.enc }, fn); }
  catch (e) { return explain(e, t.ip, t.port); }
}

const test = (cfg) => run(cfg, async (z) => {
  const sz = await z.sizes();
  let time = null; try { time = await z.getTime(); } catch { /* بعض الموديلات */ }
  const diff = time ? Math.round((Date.parse(fmt(new Date()).replace(' ', 'T')) - Date.parse(time.replace(' ', 'T'))) / 60000) : null;
  return { ok: true, message: z.secure ? 'تم الاتصال بالجهاز بنجاح (اتصال مشفّر).' : 'تم الاتصال بالجهاز بنجاح.', users: sz.users, logs: sz.records, usersCap: sz.usersCap, recCap: sz.recCap, time, diffMin: diff };
});

const pull = (cfg) => run(cfg, async (z) => {
  const days = Math.min(400, Math.max(1, Math.round(+(cfg && cfg.days) || 35)));
  const since = Date.now() - days * 864e5;
  const { users } = await z.getUsers();
  const { logs } = await z.getAttendance(users);
  const punches = [];
  for (const l of logs) {
    const d = new Date(l.ts.replace(' ', 'T'));
    if (isNaN(d) || d.getTime() < since) continue;
    punches.push({ id: String(l.userId), ts: l.ts });
    if (punches.length >= 300000) break;
  }
  const names = {};
  for (const u of users) if (u.userId && u.name && !/^NN-/.test(u.name)) names[String(u.userId)] = u.name;
  return { ok: true, punches, names, total: logs.length, count: punches.length };
});

const getUsers = (cfg) => run(cfg, async (z) => {
  const { users, sizes } = await z.getUsers();
  return { ok: true, users: users.map((u) => ({ uid: u.uid, userId: String(u.userId), name: u.name })), usersCap: sizes.usersCap };
});

// إرسال موظفين للجهاز: الجدد يُضافون، والموجودون يُحدَّث اسمهم لو اختلف. لا يحذف أي موظف.
const pushUsers = (cfg, list) => run(cfg, async (z) => {
  const { users, sizes } = await z.getUsers();
  const byId = new Map(users.map((u) => [String(u.userId), u]));
  let nextUid = users.reduce((m, u) => Math.max(m, u.uid), 0) + 1, count = users.length;
  const r = { ok: true, pushed: 0, added: 0, updated: 0, unchanged: 0, failed: [] };
  for (const it of (Array.isArray(list) ? list : []).slice(0, 5000)) {
    const userId = String((it && it.userId) || '').trim(), name = String((it && it.name) || '').trim() || userId;
    if (!/^\d{1,9}$/.test(userId)) { r.failed.push({ userId, message: 'الكود لازم يكون أرقام فقط (حتى 9 أرقام)' }); continue; }
    try {
      const ex = byId.get(userId);
      if (ex) {
        if (ex.name !== name) { await z.setUser({ uid: ex.uid, userId, name, existing: ex }); r.updated++; r.pushed++; } else r.unchanged++;
      } else {
        if (sizes.usersCap && count >= sizes.usersCap) { r.failed.push({ userId, message: 'سعة الموظفين في الجهاز ممتلئة' }); continue; }
        if (nextUid > 65535) { r.failed.push({ userId, message: 'تجاوز أقصى رقم داخلي للجهاز' }); continue; }
        await z.setUser({ uid: nextUid, userId, name, existing: null });
        byId.set(userId, { uid: nextUid, userId, name }); nextUid++; count++; r.added++; r.pushed++;
      }
    } catch (e) {
      if (e && (e.code === 'NET' || e.code === 'TIMEOUT')) throw e;               // انقطع الاتصال: نوقف كله
      r.failed.push({ userId, message: explain(e, '', '').message });
      if (r.failed.length >= 20) break;
    }
  }
  return r;
});

// تسجيل بصمة موظف: يضيفه للجهاز لو مش موجود، ثم يضع الجهاز في وضع التسجيل
let enrolling = null;
const plain = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\s_\-.]+/g, '');
const ENROLL_MSG = {
  cancelled: 'تم إلغاء تسجيل البصمة.',
  timeout: 'انتهى الوقت ولم يتم تسجيل البصمة. تأكد أن الموظف واقف أمام الجهاز ثم أعد المحاولة.',
  duplicate: 'البصمة دي متسجلة على الجهاز قبل كده. جرّب إصبعًا آخر.',
  failed: 'الجهاز لم يقبل البصمة. امسح الإصبع والحساس وأعد المحاولة، أو جرّب إصبعًا آخر.'
};
async function enroll(cfg, u, onProgress) {
  const userId = String((u && u.userId) || '').trim(), name = String((u && u.name) || '').trim() || userId, finger = Math.round(+(u && u.finger));
  if (!/^\d{1,9}$/.test(userId)) return { ok: false, message: 'الكود لازم يكون أرقام فقط (حتى 9 أرقام) حتى يقبله الجهاز.' };
  if (!(finger >= 0 && finger <= 9)) return { ok: false, message: 'اختر الإصبع أولًا.' };
  if (enrolling) return { ok: false, message: 'يوجد تسجيل بصمة شغّال الآن. انتظر حتى ينتهي أو ألغِه.' };
  const job = enrolling = { cancelled: false };
  const say = (p) => { try { if (onProgress) onProgress(p); } catch { /* ignore */ } };
  try {
    return await run(cfg, async (z) => {
      say({ step: 'connect', samples: 0 });
      const { users, sizes } = await z.getUsers();
      const same = (a) => String(a).replace(/^0+(?=\d)/, '') === userId.replace(/^0+(?=\d)/, '');
      const ex = users.find((x) => same(x.userId));
      if (ex) {
        const a = plain(ex.name), b = plain(name);
        if (!u.force && a && !/^nn/.test(a) && !b.startsWith(a) && !a.startsWith(b)) return { ok: false, conflict: true, deviceName: ex.name, message: `الكود ${userId} مسجّل على الجهاز باسم «${ex.name}».` };
      } else {
        if (sizes.usersCap && users.length >= sizes.usersCap) return { ok: false, message: 'سعة الموظفين في الجهاز ممتلئة.' };
        const uid = users.reduce((m, x) => Math.max(m, x.uid), 0) + 1;
        if (uid > 65535) return { ok: false, message: 'تجاوز أقصى رقم داخلي للجهاز.' };
        await z.setUser({ uid, userId, name, existing: null });
      }
      if (job.cancelled) return { ok: false, reason: 'cancelled', added: !ex, message: ENROLL_MSG.cancelled };
      const r = await z.enroll({ userId: ex ? String(ex.userId) : userId, finger, onProgress: say, isCancelled: () => job.cancelled });
      return { ...r, added: !ex, message: r.ok ? 'تم تسجيل البصمة على الجهاز.' : (ENROLL_MSG[r.reason] || ENROLL_MSG.failed) + (r.code != null && r.reason === 'failed' ? ` [كود ${r.code}]` : '') };
    });
  } finally { enrolling = null; }
}
const enrollCancel = () => { if (enrolling) enrolling.cancelled = true; return { ok: true }; };

const syncTime = (cfg) => run(cfg, async (z) => {
  const before = await z.getTime().catch(() => null);
  await z.setTime(new Date());
  const after = await z.getTime().catch(() => null);
  return { ok: true, before, after };
});

// ---------- مراقبة المجلد ----------
function sendFile(file, buf) {
  const w = getWin();
  if (w && !w.isDestroyed()) w.webContents.send('import-file', { name: path.basename(file), data: buf });
}
function baseline(dir) {          // الملفات الموجودة وقت التفعيل لا تُستورد، فقط الجديد/المعدّل بعدها
  const c = readCfg(); c.processed = {};
  try { for (const n of fs.readdirSync(dir)) if (EXT.test(n) && !n.startsWith('~$')) { try { c.processed[n] = sig(fs.statSync(path.join(dir, n))); } catch { /* ignore */ } } } catch { /* ignore */ }
  writeCfg(c);
}
function handleChange(dir, name) {
  if (!name || !EXT.test(name) || name.startsWith('~$')) return;
  clearTimeout(timers.get(name));
  timers.set(name, setTimeout(() => {
    timers.delete(name);
    const f = path.join(dir, name);
    try {
      const st = fs.statSync(f); if (!st.isFile()) return;
      const c = readCfg(); c.processed = c.processed || {};
      if (c.processed[name] === sig(st)) return;                 // تم استيراده من قبل
      const buf = fs.readFileSync(f);
      c.processed[name] = sig(st); writeCfg(c);
      sendFile(f, buf);
    } catch { /* الملف مقفول أو اتحذف: ينتظر التغيير التالي */ }
  }, 1500));
}
function stopWatch() { if (watcher) { try { watcher.close(); } catch { /* ignore */ } watcher = null; } }
function startWatch(dir) {
  stopWatch();
  try { watcher = fs.watch(dir, { persistent: false }, (_ev, name) => handleChange(dir, name && String(name))); return true; }
  catch { return false; }
}
const watchState = () => { const c = readCfg(); return { dir: c.watchDir || '', on: !!c.watchOn && !!watcher }; };

function init(winGetter) {
  if (typeof winGetter === 'function') getWin = winGetter;
  ipcMain.handle('device-test', (_e, cfg) => test(cfg));
  ipcMain.handle('device-pull', (_e, cfg) => pull(cfg));
  ipcMain.handle('device-users', (_e, cfg) => getUsers(cfg));
  ipcMain.handle('device-push', (_e, cfg, list) => pushUsers(cfg, list));
  ipcMain.handle('device-enroll', (e, cfg, u) => enroll(cfg, u, (p) => { if (!e.sender.isDestroyed()) e.sender.send('enroll-progress', p); }));
  ipcMain.handle('device-enroll-cancel', () => enrollCancel());
  ipcMain.handle('device-sync-time', (_e, cfg) => syncTime(cfg));
  ipcMain.handle('watch-get', () => watchState());
  ipcMain.handle('watch-choose', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'اختر المجلد الذي يُصدَّر إليه ملف الحضور', properties: ['openDirectory'] });
    if (!r.canceled && r.filePaths[0]) {
      const c = readCfg(); c.watchDir = r.filePaths[0]; c.watchOn = false; writeCfg(c); stopWatch();
    }
    return watchState();
  });
  ipcMain.handle('watch-set', (_e, on) => {
    const c = readCfg();
    if (on) {
      if (!c.watchDir || !fs.existsSync(c.watchDir)) return { ...watchState(), ok: false, message: 'اختر مجلدًا موجودًا أولًا.' };
      baseline(c.watchDir);
      const ok = startWatch(c.watchDir);
      const c2 = readCfg(); c2.watchOn = ok; writeCfg(c2);
      return { ...watchState(), ok, message: ok ? '' : 'تعذر مراقبة هذا المجلد.' };
    }
    stopWatch(); c.watchOn = false; writeCfg(c);
    return { ...watchState(), ok: true };
  });
  const c = readCfg();
  if (c.watchOn && c.watchDir && fs.existsSync(c.watchDir)) {   // استئناف المراقبة بعد إعادة التشغيل (الملفات الجديدة أثناء الإغلاق تُستورد)
    if (startWatch(c.watchDir)) {
      try { for (const n of fs.readdirSync(c.watchDir)) handleChange(c.watchDir, n); } catch { /* ignore */ }
    }
  }
}

module.exports = { init, _test: { explain, cleanTarget, pull, test, getUsers, pushUsers, syncTime, enroll, enrollCancel, stopWatch } };
